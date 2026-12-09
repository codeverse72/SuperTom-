import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { AuthenticatedAdminRequest, recordAuditLog } from '../../middleware/adminAuth.js';
import { verifyAccessToken } from '../../utils/crypto.js';
import { verifyTelegramInitData } from '../../utils/telegramAuth.js';
import { env } from '../../config/env.js';
import { prisma } from '../../config/database.js';
import {
  MaintenanceService,
  MaintenanceConfig,
  isUsernameWhitelisted,
} from './maintenanceService.js';

const updateMaintenanceSchema = z.object({
  enabled: z.boolean(),
  message: z.string().trim().min(5, 'Maintenance message must be at least 5 characters').max(500).optional(),
  estimatedResumeAt: z.string().datetime().nullable().optional(),
  allowedUsernames: z.union([z.array(z.string()), z.string()]).optional(),
});

const MAINTENANCE_EXEMPT_PREFIXES = ['/admin', '/health', '/system/maintenance', '/bot'];

/**
 * Cryptographically resolves the requesting Telegram username from JWT Bearer token,
 * signed X-Telegram-Init-Data header, or signed /auth/telegram body initData.
 */
export async function resolveRequestTelegramUsername(req: Request): Promise<string | null> {
  try {
    const authHeader = req.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const decoded = verifyAccessToken(token);
      if (decoded?.username) {
        return decoded.username;
      }
      if (decoded?.userId) {
        const dbUser = await prisma.user
          .findUnique({
            where: { id: decoded.userId },
            select: { username: true },
          })
          .catch(() => null);
        if (dbUser?.username) return dbUser.username;
      }
    }

    const headerInitData = (req.headers?.['x-telegram-init-data'] as string | undefined)?.trim();
    if (headerInitData) {
      const verified = verifyTelegramInitData(headerInitData, env.TELEGRAM_BOT_TOKEN, 86400);
      if (verified.isValid && verified.data?.user?.username) {
        return verified.data.user.username;
      }
    }

    const bodyInitData =
      req.body && typeof (req.body as { initData?: unknown }).initData === 'string'
        ? (req.body as { initData: string }).initData.trim()
        : '';
    if (bodyInitData) {
      const verified = verifyTelegramInitData(bodyInitData, env.TELEGRAM_BOT_TOKEN, 86400);
      if (verified.isValid && verified.data?.user?.username) {
        return verified.data.user.username;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Factory for maintenance guard middleware (accepts optional resolvers for fast deterministic unit testing).
 */
export function createMaintenanceGuard(
  getConfig: () => Promise<MaintenanceConfig> = () => MaintenanceService.getConfig(),
  resolveUsername: (req: Request) => Promise<string | null> = resolveRequestTelegramUsername
) {
  return async function maintenanceGuardMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const path = req.path || '';
    if (MAINTENANCE_EXEMPT_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
      next();
      return;
    }

    try {
      const config = await getConfig();
      if (config.enabled) {
        const username = await resolveUsername(req);
        if (isUsernameWhitelisted(username, config.allowedUsernames)) {
          res.setHeader('X-Maintenance-Bypass', '1');
          next();
          return;
        }

        res.setHeader('X-Maintenance-Mode', '1');
        res.setHeader('Retry-After', '300');
        sendError(
          res,
          config.message,
          503,
          'MAINTENANCE_MODE',
          {
            enabled: true,
            estimatedResumeAt: config.estimatedResumeAt,
            updatedAt: config.updatedAt,
          }
        );
        return;
      }
    } catch {
      // Never block traffic on transient settings lookup failures
    }

    next();
  };
}

export const maintenanceGuardMiddleware = createMaintenanceGuard();

export class MaintenanceController {
  /**
   * GET /api/v1/system/maintenance
   * Public endpoint checked by the Telegram Mini App to display maintenance status.
   * Returns bypass status when the caller matches a whitelisted test @username.
   */
  public static async getPublicStatus(req: Request, res: Response): Promise<void> {
    try {
      const config = await MaintenanceService.getConfig();
      if (config.enabled) {
        const username = await resolveRequestTelegramUsername(req);
        if (isUsernameWhitelisted(username, config.allowedUsernames)) {
          sendSuccess(res, {
            enabled: false,
            maintenanceActive: true,
            bypassActive: true,
            message: '',
            estimatedResumeAt: null,
            updatedAt: config.updatedAt,
          });
          return;
        }
      }

      sendSuccess(res, {
        enabled: config.enabled,
        message: config.message,
        estimatedResumeAt: config.estimatedResumeAt,
        updatedAt: config.updatedAt,
      });
    } catch {
      sendSuccess(res, {
        enabled: false,
        message: '',
        estimatedResumeAt: null,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  /**
   * GET /api/v1/admin/maintenance
   */
  public static async getAdminStatus(_req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const config = await MaintenanceService.getConfig(true);
      sendSuccess(res, config);
    } catch {
      sendError(res, 'Failed to load maintenance configuration', 500, 'SERVER_ERROR');
    }
  }

  /**
   * PUT /api/v1/admin/maintenance
   */
  public static async updateAdminStatus(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = updateMaintenanceSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid maintenance configuration', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const previous = await MaintenanceService.getConfig(true);
      const updated = await MaintenanceService.setConfig({
        enabled: parsed.data.enabled,
        message: parsed.data.message,
        estimatedResumeAt: parsed.data.estimatedResumeAt,
        allowedUsernames: parsed.data.allowedUsernames,
        updatedBy: req.admin?.email || adminId,
      });

      await recordAuditLog({
        adminId,
        action: updated.enabled ? 'ENABLE_MAINTENANCE_MODE' : 'DISABLE_MAINTENANCE_MODE',
        targetEntity: 'SystemSetting',
        targetId: 'maintenance_mode_config',
        previousValue: previous,
        newValue: updated,
        req,
      });

      sendSuccess(res, updated);
    } catch {
      sendError(res, 'Failed to update maintenance configuration', 500, 'SERVER_ERROR');
    }
  }
}
