import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { AuthenticatedAdminRequest, recordAuditLog } from '../../middleware/adminAuth.js';
import { MaintenanceService, MaintenanceConfig } from './maintenanceService.js';

const updateMaintenanceSchema = z.object({
  enabled: z.boolean(),
  message: z.string().trim().min(5, 'Maintenance message must be at least 5 characters').max(500).optional(),
  estimatedResumeAt: z.string().datetime().nullable().optional(),
});

const MAINTENANCE_EXEMPT_PREFIXES = ['/admin', '/health', '/system/maintenance', '/bot'];

/**
 * Factory for maintenance guard middleware (accepts optional resolver for fast deterministic unit testing).
 */
export function createMaintenanceGuard(
  getConfig: () => Promise<MaintenanceConfig> = () => MaintenanceService.getConfig()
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
   */
  public static async getPublicStatus(_req: Request, res: Response): Promise<void> {
    try {
      const config = await MaintenanceService.getConfig();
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
