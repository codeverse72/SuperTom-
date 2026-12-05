import { Request, Response, NextFunction } from 'express';
import { verifyAdminToken, AdminTokenPayload } from '../utils/crypto.js';
import { sendError } from '../utils/apiResponse.js';
import { prisma } from '../config/database.js';
import { AdminRole } from '@prisma/client';

export interface AuthenticatedAdminRequest extends Request {
  admin?: AdminTokenPayload;
}

interface CachedAdminStatus {
  id: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'SUPPORT';
  isActive: boolean;
  expiresAt: number;
}

const ADMIN_STATUS_CACHE_TTL_MS = 15_000;
const adminStatusCache = new Map<string, CachedAdminStatus>();

/**
 * Clears cached admin active/role lookup after credential or account status changes.
 */
export function invalidateAdminAuthCache(adminId?: string): void {
  if (adminId) {
    adminStatusCache.delete(adminId);
  } else {
    adminStatusCache.clear();
  }
}

const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 12;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const loginAttemptBuckets = new Map<string, RateLimitBucket>();

function normalizeRateKey(ip: string, email?: string): string {
  const cleanIp = (ip || '0.0.0.0').trim();
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return `${cleanIp}:${cleanEmail}`;
}

function pruneExpiredBuckets(now: number): void {
  if (loginAttemptBuckets.size < 500) return;
  for (const [key, bucket] of loginAttemptBuckets.entries()) {
    if (bucket.resetAt <= now) {
      loginAttemptBuckets.delete(key);
    }
  }
}

/**
 * Checks if a login request exceeds the brute-force rate limit threshold.
 */
export function checkAdminLoginRateLimit(
  ip: string,
  email?: string,
  now: number = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  pruneExpiredBuckets(now);
  const key = normalizeRateKey(ip, email);
  const bucket = loginAttemptBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= LOGIN_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedAdminLogin(ip: string, email?: string, now: number = Date.now()): void {
  const key = normalizeRateKey(ip, email);
  const existing = loginAttemptBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    loginAttemptBuckets.set(key, { count: 1, resetAt: now + LOGIN_RATE_WINDOW_MS });
    return;
  }
  existing.count += 1;
}

export function clearAdminLoginRateLimit(ip: string, email?: string): void {
  loginAttemptBuckets.delete(normalizeRateKey(ip, email));
}

export function adminLoginRateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
  const email = typeof req.body?.email === 'string' ? req.body.email : '';
  const status = checkAdminLoginRateLimit(req.ip || '0.0.0.0', email);
  if (!status.allowed) {
    res.setHeader('Retry-After', String(status.retryAfterSec));
    sendError(
      res,
      `Too many failed login attempts. Try again in ${status.retryAfterSec} seconds.`,
      429,
      'ADMIN_RATE_LIMITED'
    );
    return;
  }
  next();
}

/**
 * Validates Admin JWT token and checks if the admin account is active in the database
 * (with a short 15s in-memory cache to eliminate redundant WAN DB round-trips per tab load).
 */
export async function requireAdminAuth(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendError(res, 'Admin authentication required', 401, 'ADMIN_UNAUTHORIZED');
    return;
  }

  const token = authHeader.substring(7).trim();
  const payload = verifyAdminToken(token);

  if (!payload) {
    sendError(res, 'Admin session invalid or expired', 401, 'ADMIN_TOKEN_EXPIRED');
    return;
  }

  const now = Date.now();
  let admin = adminStatusCache.get(payload.adminId);
  if (!admin || admin.expiresAt <= now) {
    const dbAdmin = await prisma.adminUser.findUnique({
      where: { id: payload.adminId },
      select: { id: true, email: true, role: true, isActive: true },
    });

    if (!dbAdmin) {
      adminStatusCache.delete(payload.adminId);
      sendError(res, 'Admin account suspended or does not exist', 403, 'ADMIN_FORBIDDEN');
      return;
    }

    admin = {
      id: dbAdmin.id,
      email: dbAdmin.email,
      role: dbAdmin.role,
      isActive: dbAdmin.isActive,
      expiresAt: now + ADMIN_STATUS_CACHE_TTL_MS,
    };
    adminStatusCache.set(payload.adminId, admin);
  }

  if (!admin.isActive) {
    sendError(res, 'Admin account suspended or does not exist', 403, 'ADMIN_FORBIDDEN');
    return;
  }

  req.admin = {
    adminId: admin.id,
    email: admin.email,
    role: admin.role,
  };

  next();
}

/**
 * Role-based access control guard.
 */
export function requireAdminRole(allowedRoles: AdminRole[]) {
  return (req: AuthenticatedAdminRequest, res: Response, next: NextFunction): void => {
    if (!req.admin) {
      sendError(res, 'Admin authentication required', 401, 'ADMIN_UNAUTHORIZED');
      return;
    }

    if (!allowedRoles.includes(req.admin.role as AdminRole)) {
      sendError(
        res,
        `Permission denied. Required role(s): ${allowedRoles.join(', ')}. Your role: ${req.admin.role}`,
        403,
        'INSUFFICIENT_PERMISSIONS'
      );
      return;
    }

    next();
  };
}

/**
 * Helper to record an immutable administrative audit log.
 */
export async function recordAuditLog(params: {
  adminId: string;
  action: string;
  targetEntity: string;
  targetId?: string;
  previousValue?: unknown;
  newValue?: unknown;
  req?: Request;
}): Promise<void> {
  try {
    await prisma.adminAuditLog.create({
      data: {
        adminId: params.adminId,
        action: params.action,
        targetEntity: params.targetEntity,
        targetId: params.targetId,
        previousValue: params.previousValue ? JSON.stringify(params.previousValue) : null,
        newValue: params.newValue ? JSON.stringify(params.newValue) : null,
        ipAddress: params.req ? (params.req.ip || '0.0.0.0').toString() : null,
        userAgent: params.req ? params.req.headers['user-agent'] : null,
      },
    });
  } catch {
    // Avoid blocking operations if audit trail logging has transient issue
  }
}

