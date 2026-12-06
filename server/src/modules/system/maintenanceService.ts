import { prisma } from '../../config/database.js';

export const MAINTENANCE_SETTING_KEY = 'maintenance_mode_config';
export const DEFAULT_MAINTENANCE_MESSAGE =
  'SuperTom is currently undergoing a major update to bring you new features and improvements. Please check back shortly!';

export interface MaintenanceConfig {
  enabled: boolean;
  message: string;
  estimatedResumeAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

const CACHE_TTL_MS = 5_000;
let cachedConfig: MaintenanceConfig | null = null;
let cacheExpiresAt = 0;

export function buildDefaultMaintenanceConfig(now: Date = new Date()): MaintenanceConfig {
  return {
    enabled: false,
    message: DEFAULT_MAINTENANCE_MESSAGE,
    estimatedResumeAt: null,
    updatedAt: now.toISOString(),
    updatedBy: null,
  };
}

export function parseMaintenanceConfig(rawValue?: string | null): MaintenanceConfig {
  const fallback = buildDefaultMaintenanceConfig();
  if (!rawValue) return fallback;
  try {
    const parsed = JSON.parse(rawValue) as Partial<MaintenanceConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      message:
        typeof parsed.message === 'string' && parsed.message.trim().length > 0
          ? parsed.message.trim()
          : fallback.message,
      estimatedResumeAt:
        typeof parsed.estimatedResumeAt === 'string' && parsed.estimatedResumeAt.trim().length > 0
          ? parsed.estimatedResumeAt.trim()
          : null,
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim().length > 0
          ? parsed.updatedAt
          : fallback.updatedAt,
      updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : null,
    };
  } catch {
    return fallback;
  }
}

export class MaintenanceService {
  /**
   * Returns current maintenance configuration with a 5s in-memory cache.
   */
  public static async getConfig(bypassCache: boolean = false): Promise<MaintenanceConfig> {
    const now = Date.now();
    if (!bypassCache && cachedConfig && cacheExpiresAt > now) {
      return cachedConfig;
    }

    try {
      const row = await prisma.systemSetting.findUnique({
        where: { key: MAINTENANCE_SETTING_KEY },
      });
      cachedConfig = parseMaintenanceConfig(row?.value);
      cacheExpiresAt = now + CACHE_TTL_MS;
      return cachedConfig;
    } catch {
      return cachedConfig || buildDefaultMaintenanceConfig();
    }
  }

  /**
   * Updates maintenance mode settings in PostgreSQL and refreshes the cache immediately.
   */
  public static async setConfig(params: {
    enabled: boolean;
    message?: string;
    estimatedResumeAt?: string | null;
    updatedBy?: string | null;
  }): Promise<MaintenanceConfig> {
    const current = await MaintenanceService.getConfig(true);
    const next: MaintenanceConfig = {
      enabled: Boolean(params.enabled),
      message:
        params.message !== undefined && params.message.trim().length > 0
          ? params.message.trim()
          : current.message || DEFAULT_MAINTENANCE_MESSAGE,
      estimatedResumeAt:
        params.estimatedResumeAt !== undefined
          ? params.estimatedResumeAt
          : Boolean(params.enabled)
          ? current.estimatedResumeAt
          : null,
      updatedAt: new Date().toISOString(),
      updatedBy: params.updatedBy ?? current.updatedBy ?? null,
    };

    if (!next.enabled) {
      next.estimatedResumeAt = null;
    }

    await prisma.systemSetting.upsert({
      where: { key: MAINTENANCE_SETTING_KEY },
      create: {
        key: MAINTENANCE_SETTING_KEY,
        value: JSON.stringify(next),
        description: 'Global Maintenance Break configuration toggled from Admin Panel',
      },
      update: {
        value: JSON.stringify(next),
        updatedAt: new Date(),
      },
    });

    cachedConfig = next;
    cacheExpiresAt = Date.now() + CACHE_TTL_MS;
    return next;
  }

  public static invalidateCache(): void {
    cachedConfig = null;
    cacheExpiresAt = 0;
  }
}
