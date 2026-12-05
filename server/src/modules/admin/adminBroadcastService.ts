import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { TelegramBotController } from '../telegramBot/telegramBotController.js';

export type BroadcastAudienceSegment =
  | 'all_active'
  | 'inactive_8h'
  | 'inactive_24h'
  | 'inactive_72h'
  | 'inactive_7d'
  | 'low_balance';

export const AUTO_WAKEUP_SETTING_KEY = 'auto_wakeup_broadcast_config';
export const AUTO_WAKEUP_DEFAULT_INTERVAL_HOURS = 8;

export const DEFAULT_AUTO_WAKEUP_MESSAGE = [
  '🐱 <b>Hey {firstName}, time to wake up King Tom!</b>',
  '',
  '⏰ Your 8-hour mining cycle rewards are ready — come collect your 👑 TomCoins and keep your hourly rate flowing!',
  '',
  '💎 Current Balance: <b>{balance} TomCoins</b>',
  '🍪 Feed Tom a biscuit, spin the Lucky Wheel, and complete daily ad quests for bonus rewards!',
  '',
  '👇 <b>Tap below to wake up &amp; mine now!</b>',
].join('\n');

export interface AutoWakeupRunSummary {
  sentCount: number;
  failedCount: number;
  blockedCount: number;
  totalTargets: number;
  status: string;
  finishedAt?: string;
}

export interface AutoWakeupBroadcastConfig {
  enabled: boolean;
  intervalHours: number;
  audience: BroadcastAudienceSegment;
  message: string;
  includeMiniAppButton: boolean;
  ctaText: string;
  includeSecondaryButtons: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastJobId: string | null;
  lastRunSummary: AutoWakeupRunSummary | null;
}

export function buildDefaultAutoWakeupConfig(now: Date = new Date()): AutoWakeupBroadcastConfig {
  return {
    enabled: true,
    intervalHours: AUTO_WAKEUP_DEFAULT_INTERVAL_HOURS,
    audience: 'all_active',
    message: DEFAULT_AUTO_WAKEUP_MESSAGE,
    includeMiniAppButton: true,
    ctaText: '🚀 Wake Up & Mine',
    includeSecondaryButtons: false,
    lastRunAt: null,
    nextRunAt: new Date(now.getTime() + AUTO_WAKEUP_DEFAULT_INTERVAL_HOURS * 3600 * 1000).toISOString(),
    lastJobId: null,
    lastRunSummary: null,
  };
}

export function evaluateAutoWakeupDue(
  config: AutoWakeupBroadcastConfig,
  now: Date = new Date()
): { due: boolean; reason: 'DUE' | 'DISABLED' | 'NOT_YET_DUE' } {
  if (!config.enabled) {
    return { due: false, reason: 'DISABLED' };
  }

  const intervalMs = Math.max(1, config.intervalHours) * 3600 * 1000;
  if (config.nextRunAt) {
    const nextMs = new Date(config.nextRunAt).getTime();
    if (!Number.isNaN(nextMs)) {
      return now.getTime() >= nextMs ? { due: true, reason: 'DUE' } : { due: false, reason: 'NOT_YET_DUE' };
    }
  }

  if (config.lastRunAt) {
    const lastMs = new Date(config.lastRunAt).getTime();
    if (!Number.isNaN(lastMs)) {
      return now.getTime() - lastMs >= intervalMs ? { due: true, reason: 'DUE' } : { due: false, reason: 'NOT_YET_DUE' };
    }
  }

  return { due: false, reason: 'NOT_YET_DUE' };
}

export interface BroadcastTemplate {
  id: string;
  name: string;
  category: 'wake-up' | 'engagement' | 'quests' | 'growth' | 'announcement';
  badge: string;
  defaultAudience: BroadcastAudienceSegment;
  ctaText: string;
  includeSecondaryButtons: boolean;
  message: string;
}

export const BROADCAST_TEMPLATES: BroadcastTemplate[] = [
  {
    id: 'wakeup_mining_vault',
    name: 'Mining Vault Wake-Up (24h+)',
    category: 'wake-up',
    badge: 'Wake-Up',
    defaultAudience: 'inactive_24h',
    ctaText: '🚀 Wake Up & Mine',
    includeSecondaryButtons: false,
    message: [
      '🐱 <b>Hey {firstName}, King Tom misses you!</b>',
      '',
      '⏰ Your mining vault has been waiting — jump back in to claim your 👑 TomCoins and keep your hourly rate flowing!',
      '',
      '🍪 Feed Tom a biscuit, collect your earnings, and claim your daily streak before the day resets.',
      '',
      '👇 <b>Tap below to resume mining now!</b>',
    ].join('\n'),
  },
  {
    id: 'wakeup_lucky_spin',
    name: 'Free Lucky Wheel Reminder',
    category: 'engagement',
    badge: 'Spin Ready',
    defaultAudience: 'inactive_72h',
    ctaText: '🎡 Spin Lucky Wheel',
    includeSecondaryButtons: false,
    message: [
      '🎡 <b>Your Lucky Wheel Awaits, {firstName}!</b>',
      '',
      '💎 Players are winning bonus TomCoins and biscuits across the 2h / 4h / 8h milestone cycles.',
      '',
      '🔥 Your current balance is <b>{balance} TomCoins</b> — come spin the wheel and climb toward your next payout!',
    ].join('\n'),
  },
  {
    id: 'wakeup_daily_quests',
    name: 'Daily Quests & Watch Ads (+500 TomCoins)',
    category: 'quests',
    badge: 'Daily Bounty',
    defaultAudience: 'all_active',
    ctaText: '🎯 Open Daily Quests',
    includeSecondaryButtons: false,
    message: [
      '🏆 <b>Daily Missions Reset at 00:00 UTC, {firstName}!</b>',
      '',
      '📺 Watch sponsored ads and complete daily quests to grab extra <b>TomCoins</b> today.',
      '',
      '💰 Every TomCoin brings you closer to USDT &amp; TON withdrawals!',
    ].join('\n'),
  },
  {
    id: 'wakeup_referral_push',
    name: 'Invite Friends (+450 TomCoins / Invite)',
    category: 'growth',
    badge: 'Referrals',
    defaultAudience: 'all_active',
    ctaText: '👥 Invite & Earn +450',
    includeSecondaryButtons: false,
    message: [
      '👑 <b>Earn +450 TomCoins Per Friend, {firstName}!</b>',
      '',
      '🔗 Share your personal invite code <code>{referralCode}</code> with friends on Telegram.',
      '',
      '🎁 Every friend who opens SuperTom unlocks <b>+450 TomCoins</b> for you plus ongoing biscuit commissions!',
    ].join('\n'),
  },
  {
    id: 'wakeup_sleepers_7d',
    name: '7-Day Sleeper Comeback Alert',
    category: 'wake-up',
    badge: 'Win-Back',
    defaultAudience: 'inactive_7d',
    ctaText: '👑 Return to Kingdom',
    includeSecondaryButtons: true,
    message: [
      '🐾 <b>We Saved Your Royal Throne, {firstName}!</b>',
      '',
      '✨ SuperTom has fresh daily missions, Lucky Wheel prizes, and live USDT / TON payout options waiting for you.',
      '',
      '🍪 Pop in for 10 seconds to wake up King Tom and stack more TomCoins today!',
    ].join('\n'),
  },
  {
    id: 'announcement_payouts_live',
    name: 'Live Payouts & Activity Boost',
    category: 'announcement',
    badge: 'Announcement',
    defaultAudience: 'all_active',
    ctaText: '💰 Open SuperTom',
    includeSecondaryButtons: true,
    message: [
      '💎 <b>SuperTom Updates Are Live!</b>',
      '',
      '🚀 Miners across the kingdom are feeding Tom, clearing quests, and cashing out TomCoins into USDT / TON rewards.',
      '',
      '🐱 Jump back in now and grow your stack beyond <b>{balance} TomCoins</b>!',
    ].join('\n'),
  },
];

export interface BroadcastUserContext {
  firstName?: string | null;
  username?: string | null;
  poopsBalance?: bigint | number | null;
  referralCode?: string | null;
}

export function renderBroadcastMessage(template: string, user: BroadcastUserContext): string {
  const safeName = TelegramBotController.escapeHtml(
    user.firstName?.trim() || (user.username ? `@${user.username}` : 'Miner')
  );
  const safeUsername = TelegramBotController.escapeHtml(
    user.username ? `@${user.username.replace(/^@/, '')}` : 'SuperTomPlayer'
  );
  const safeBalance = TelegramBotController.escapeHtml(
    Number(user.poopsBalance ?? 0).toLocaleString('en-US')
  );
  const safeRefCode = TelegramBotController.escapeHtml(user.referralCode || 'TOMVIP');

  return template
    .replace(/\{firstName\}/g, safeName)
    .replace(/\{username\}/g, safeUsername)
    .replace(/\{balance\}/g, safeBalance)
    .replace(/\{referralCode\}/g, safeRefCode);
}

export function stripTelegramHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

export function buildAudienceWhereClause(segment: BroadcastAudienceSegment, now: Date = new Date()) {
  const baseWhere = { accountStatus: 'ACTIVE' as const };
  switch (segment) {
    case 'inactive_8h':
      return {
        ...baseWhere,
        sessions: {
          none: {
            createdAt: { gte: new Date(now.getTime() - 8 * 3600 * 1000) },
          },
        },
      };
    case 'inactive_24h':
      return { ...baseWhere, updatedAt: { lt: new Date(now.getTime() - 24 * 3600 * 1000) } };
    case 'inactive_72h':
      return { ...baseWhere, updatedAt: { lt: new Date(now.getTime() - 72 * 3600 * 1000) } };
    case 'inactive_7d':
      return { ...baseWhere, updatedAt: { lt: new Date(now.getTime() - 7 * 24 * 3600 * 1000) } };
    case 'low_balance':
      return { ...baseWhere, poopsBalance: { lt: 1000n } };
    case 'all_active':
    default:
      return baseWhere;
  }
}

export interface BroadcastJobState {
  id: string;
  status: 'RUNNING' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
  audience: BroadcastAudienceSegment;
  templateId?: string | null;
  totalTargets: number;
  processed: number;
  sentCount: number;
  failedCount: number;
  blockedCount: number;
  startedAt: string;
  finishedAt?: string;
  adminId: string;
  adminEmail?: string;
  cancelRequested: boolean;
  lastError?: string;
}

const activeJobs = new Map<string, BroadcastJobState>();
const MAX_STORED_JOBS = 25;

function pruneOldJobs() {
  if (activeJobs.size <= MAX_STORED_JOBS) return;
  const entries = Array.from(activeJobs.entries()).filter(([, j]) => j.status !== 'RUNNING');
  for (const [key] of entries.slice(0, activeJobs.size - MAX_STORED_JOBS)) {
    activeJobs.delete(key);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class AdminBroadcastService {
  public static getTemplates(): BroadcastTemplate[] {
    return BROADCAST_TEMPLATES;
  }

  public static async getAudienceCounts(now: Date = new Date()) {
    const cutoff8h = new Date(now.getTime() - 8 * 3600 * 1000);
    const cutoff24h = new Date(now.getTime() - 24 * 3600 * 1000);
    const cutoff72h = new Date(now.getTime() - 72 * 3600 * 1000);
    const cutoff7d = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    const rows = await prisma.$queryRaw<
      Array<{
        all_active: number;
        inactive_8h: number;
        inactive_24h: number;
        inactive_72h: number;
        inactive_7d: number;
        low_balance: number;
      }>
    >`
      SELECT
        COUNT(*)::int AS all_active,
        COUNT(*) FILTER (
          WHERE NOT EXISTS (
            SELECT 1 FROM "Session" s
            WHERE s."userId" = u."id" AND s."createdAt" >= ${cutoff8h}
          )
        )::int AS inactive_8h,
        COUNT(*) FILTER (WHERE u."updatedAt" < ${cutoff24h})::int AS inactive_24h,
        COUNT(*) FILTER (WHERE u."updatedAt" < ${cutoff72h})::int AS inactive_72h,
        COUNT(*) FILTER (WHERE u."updatedAt" < ${cutoff7d})::int AS inactive_7d,
        COUNT(*) FILTER (WHERE u."poopsBalance" < 1000)::int AS low_balance
      FROM "User" u
      WHERE u."accountStatus" = 'ACTIVE'
    `;

    const row = rows[0];
    return {
      all_active: Number(row?.all_active ?? 0),
      inactive_8h: Number(row?.inactive_8h ?? 0),
      inactive_24h: Number(row?.inactive_24h ?? 0),
      inactive_72h: Number(row?.inactive_72h ?? 0),
      inactive_7d: Number(row?.inactive_7d ?? 0),
      low_balance: Number(row?.low_balance ?? 0),
    };
  }

  public static async buildReplyMarkup(options: {
    includeMiniAppButton: boolean;
    ctaText?: string;
    includeSecondaryButtons?: boolean;
  }) {
    const keyboard: Array<Array<{ text: string; web_app?: { url: string }; url?: string }>> = [];

    if (options.includeMiniAppButton) {
      keyboard.push([
        {
          text: options.ctaText?.trim() || '🚀 Open SuperTom',
          web_app: { url: TelegramBotController.resolveMiniAppUrl() },
        },
      ]);
    }

    if (options.includeSecondaryButtons) {
      const [payoutUrl, supportUrl] = await Promise.all([
        TelegramBotController.resolvePayoutChannelUrl(),
        Promise.resolve(TelegramBotController.resolveSupportUrl()),
      ]);
      keyboard.push([
        { text: '💰 Payout Channel', url: payoutUrl },
        { text: '🆘 Support', url: supportUrl },
      ]);
    }

    return keyboard.length > 0 ? { inline_keyboard: keyboard } : undefined;
  }

  public static async sendTelegramMessage(params: {
    chatId: string;
    htmlText: string;
    replyMarkup?: unknown;
  }): Promise<{ ok: boolean; blocked?: boolean; error?: string }> {
    const token = env.TELEGRAM_BOT_TOKEN;
    if (!token || token === 'TEST_BOT_TOKEN_PLACEHOLDER') {
      return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured' };
    }

    const sendPayload = async (body: Record<string, unknown>) => {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return (await res.json()) as {
        ok?: boolean;
        error_code?: number;
        description?: string;
        parameters?: { retry_after?: number };
      };
    };

    try {
      let data = await sendPayload({
        chat_id: params.chatId,
        text: params.htmlText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
      });

      // Handle Telegram rate limit (429 retry_after)
      if (!data.ok && data.error_code === 429) {
        const retrySec = Math.min(30, Math.max(1, data.parameters?.retry_after ?? 2));
        await sleep(retrySec * 1000);
        data = await sendPayload({
          chat_id: params.chatId,
          text: params.htmlText,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
        });
      }

      // Retry without HTML formatting if admin used unsupported HTML tags
      if (!data.ok && data.error_code === 400 && data.description?.toLowerCase().includes('parse entities')) {
        data = await sendPayload({
          chat_id: params.chatId,
          text: stripTelegramHtml(params.htmlText),
          disable_web_page_preview: true,
          ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
        });
      }

      if (data.ok) {
        return { ok: true };
      }

      const desc = data.description || 'Unknown Telegram error';
      const isBlocked =
        data.error_code === 403 ||
        desc.toLowerCase().includes('blocked') ||
        desc.toLowerCase().includes('deactivated') ||
        desc.toLowerCase().includes('chat not found');

      return { ok: false, blocked: isBlocked, error: desc };
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error sending Telegram message',
      };
    }
  }

  public static getRunningJob(): BroadcastJobState | null {
    for (const job of activeJobs.values()) {
      if (job.status === 'RUNNING') return job;
    }
    return null;
  }

  public static getJob(jobId: string): BroadcastJobState | null {
    return activeJobs.get(jobId) ?? null;
  }

  public static listRecentJobs(): BroadcastJobState[] {
    return Array.from(activeJobs.values())
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .slice(0, 10);
  }

  public static cancelJob(jobId: string): BroadcastJobState | null {
    const job = activeJobs.get(jobId);
    if (!job || job.status !== 'RUNNING') return null;
    job.cancelRequested = true;
    return job;
  }

  private static autoWakeupInFlight = false;

  public static async getOrInitAutoWakeupConfig(now: Date = new Date()): Promise<AutoWakeupBroadcastConfig> {
    const defaults = buildDefaultAutoWakeupConfig(now);
    const existing = await prisma.systemSetting.findUnique({
      where: { key: AUTO_WAKEUP_SETTING_KEY },
    });

    if (!existing) {
      await prisma.systemSetting.create({
        data: {
          key: AUTO_WAKEUP_SETTING_KEY,
          value: JSON.stringify(defaults),
          description: 'Automatic recurring wake-up Telegram broadcast configuration (every 8 hours)',
        },
      });
      return defaults;
    }

    try {
      const parsed = JSON.parse(existing.value) as Partial<AutoWakeupBroadcastConfig>;
      const merged: AutoWakeupBroadcastConfig = {
        ...defaults,
        ...parsed,
        intervalHours:
          typeof parsed.intervalHours === 'number' && parsed.intervalHours >= 1
            ? parsed.intervalHours
            : defaults.intervalHours,
        message: parsed.message?.trim() ? parsed.message : defaults.message,
        ctaText: parsed.ctaText?.trim() ? parsed.ctaText : defaults.ctaText,
      };
      if (merged.enabled && !merged.nextRunAt && !merged.lastRunAt) {
        merged.nextRunAt = new Date(now.getTime() + merged.intervalHours * 3600 * 1000).toISOString();
      }
      return merged;
    } catch {
      return defaults;
    }
  }

  public static async saveAutoWakeupConfig(config: AutoWakeupBroadcastConfig): Promise<void> {
    await prisma.systemSetting.upsert({
      where: { key: AUTO_WAKEUP_SETTING_KEY },
      update: {
        value: JSON.stringify(config),
        description: 'Automatic recurring wake-up Telegram broadcast configuration (every 8 hours)',
      },
      create: {
        key: AUTO_WAKEUP_SETTING_KEY,
        value: JSON.stringify(config),
        description: 'Automatic recurring wake-up Telegram broadcast configuration (every 8 hours)',
      },
    });
  }

  public static async updateAutoWakeupConfig(
    patch: {
      enabled?: boolean;
      intervalHours?: number;
      audience?: BroadcastAudienceSegment;
      message?: string;
      includeMiniAppButton?: boolean;
      ctaText?: string;
      includeSecondaryButtons?: boolean;
    },
    adminMeta?: { adminId: string; ipAddress?: string | null; userAgent?: string | null }
  ): Promise<AutoWakeupBroadcastConfig> {
    const now = new Date();
    const current = await this.getOrInitAutoWakeupConfig(now);
    const nextIntervalHours =
      patch.intervalHours !== undefined ? Math.max(1, Math.min(168, Math.round(patch.intervalHours))) : current.intervalHours;
    const nextEnabled = patch.enabled !== undefined ? patch.enabled : current.enabled;

    let nextRunAt = current.nextRunAt;
    if (
      nextEnabled &&
      (!current.enabled || nextIntervalHours !== current.intervalHours || !nextRunAt)
    ) {
      nextRunAt = new Date(now.getTime() + nextIntervalHours * 3600 * 1000).toISOString();
    } else if (!nextEnabled) {
      nextRunAt = null;
    }

    const updated: AutoWakeupBroadcastConfig = {
      ...current,
      enabled: nextEnabled,
      intervalHours: nextIntervalHours,
      audience: patch.audience ?? current.audience,
      message: patch.message !== undefined ? patch.message : current.message,
      includeMiniAppButton: patch.includeMiniAppButton ?? current.includeMiniAppButton,
      ctaText: patch.ctaText !== undefined ? patch.ctaText : current.ctaText,
      includeSecondaryButtons: patch.includeSecondaryButtons ?? current.includeSecondaryButtons,
      nextRunAt,
    };

    await this.saveAutoWakeupConfig(updated);

    if (adminMeta?.adminId) {
      await prisma.adminAuditLog.create({
        data: {
          adminId: adminMeta.adminId,
          action: 'AUTO_WAKEUP_CONFIG_UPDATED',
          targetEntity: 'SystemSetting',
          targetId: AUTO_WAKEUP_SETTING_KEY,
          previousValue: JSON.stringify(current),
          newValue: JSON.stringify(updated),
          ipAddress: adminMeta.ipAddress ?? null,
          userAgent: adminMeta.userAgent ?? null,
        },
      }).catch((err) => logger.warn('[AutoWakeupBroadcast] Audit log failed:', err));
    }

    return updated;
  }

  public static async processScheduledWakeupBroadcast(options?: {
    force?: boolean;
    triggeredByAdmin?: { adminId: string; email?: string; ipAddress?: string | null; userAgent?: string | null };
  }): Promise<{
    triggered: boolean;
    reason?: string;
    intervalHours?: number;
    job?: BroadcastJobState;
  }> {
    if (this.autoWakeupInFlight) {
      return { triggered: false, reason: 'TICK_IN_FLIGHT' };
    }

    const token = env.TELEGRAM_BOT_TOKEN;
    if (!token || token === 'TEST_BOT_TOKEN_PLACEHOLDER') {
      return { triggered: false, reason: 'BOT_TOKEN_NOT_CONFIGURED' };
    }

    if (this.getRunningJob()) {
      return { triggered: false, reason: 'ANOTHER_BROADCAST_RUNNING' };
    }

    this.autoWakeupInFlight = true;
    try {
      const now = new Date();
      const config = await this.getOrInitAutoWakeupConfig(now);

      if (!options?.force) {
        const check = evaluateAutoWakeupDue(config, now);
        if (!check.due) {
          return { triggered: false, reason: check.reason };
        }
      }

      const nextRunAt = config.enabled
        ? new Date(now.getTime() + config.intervalHours * 3600 * 1000).toISOString()
        : null;

      // Persist schedule anchor immediately before launching job to guard against restarts/re-entry
      const lockedConfig: AutoWakeupBroadcastConfig = {
        ...config,
        lastRunAt: now.toISOString(),
        nextRunAt,
      };
      await this.saveAutoWakeupConfig(lockedConfig);

      const triggeredBy =
        options?.force && options?.triggeredByAdmin ? 'ADMIN_MANUAL_TRIGGER' : 'AUTO_SCHEDULER_8H';

      const job = await this.startBroadcastJob({
        audience: config.audience,
        message: config.message,
        templateId: 'auto_wakeup_8h',
        includeMiniAppButton: config.includeMiniAppButton,
        ctaText: config.ctaText,
        includeSecondaryButtons: config.includeSecondaryButtons,
        adminId: options?.triggeredByAdmin?.adminId ?? 'SYSTEM_AUTO',
        adminEmail: options?.triggeredByAdmin?.email ?? 'auto-scheduler@supertom.system',
        ipAddress: options?.triggeredByAdmin?.ipAddress ?? null,
        userAgent: options?.triggeredByAdmin?.userAgent ?? null,
        auditActionOverride: 'AUTO_WAKEUP_BROADCAST_SENT',
        triggeredBy,
        onFinished: async (finishedJob) => {
          try {
            const latest = await this.getOrInitAutoWakeupConfig();
            latest.lastJobId = finishedJob.id;
            latest.lastRunSummary = {
              sentCount: finishedJob.sentCount,
              failedCount: finishedJob.failedCount,
              blockedCount: finishedJob.blockedCount,
              totalTargets: finishedJob.totalTargets,
              status: finishedJob.status,
              finishedAt: finishedJob.finishedAt,
            };
            await this.saveAutoWakeupConfig(latest);
          } catch (saveErr) {
            logger.warn('[AutoWakeupBroadcast] Failed to save job summary:', saveErr);
          }
        },
      });

      lockedConfig.lastJobId = job.id;
      await this.saveAutoWakeupConfig(lockedConfig);

      return {
        triggered: true,
        intervalHours: config.intervalHours,
        job,
      };
    } finally {
      this.autoWakeupInFlight = false;
    }
  }

  public static async startBroadcastJob(params: {
    audience: BroadcastAudienceSegment;
    message: string;
    templateId?: string | null;
    includeMiniAppButton: boolean;
    ctaText?: string;
    includeSecondaryButtons?: boolean;
    adminId: string;
    adminEmail?: string;
    ipAddress?: string | null;
    userAgent?: string | null;
    auditActionOverride?: string;
    triggeredBy?: string;
    onFinished?: (job: BroadcastJobState) => Promise<void> | void;
  }): Promise<BroadcastJobState> {
    const where = buildAudienceWhereClause(params.audience);
    const recipients = await prisma.user.findMany({
      where,
      select: {
        id: true,
        telegramId: true,
        firstName: true,
        username: true,
        poopsBalance: true,
        referralCode: true,
      },
      orderBy: { updatedAt: 'asc' },
    });

    const jobId = `bc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const job: BroadcastJobState = {
      id: jobId,
      status: 'RUNNING',
      audience: params.audience,
      templateId: params.templateId ?? null,
      totalTargets: recipients.length,
      processed: 0,
      sentCount: 0,
      failedCount: 0,
      blockedCount: 0,
      startedAt: new Date().toISOString(),
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      cancelRequested: false,
    };

    activeJobs.set(jobId, job);
    pruneOldJobs();

    // Execute dispatch asynchronously so HTTP request returns immediately
    void (async () => {
      try {
        const replyMarkup = await this.buildReplyMarkup({
          includeMiniAppButton: params.includeMiniAppButton,
          ctaText: params.ctaText,
          includeSecondaryButtons: params.includeSecondaryButtons,
        });

        const BATCH_SIZE = 20; // ~20 msg/sec, safely within Telegram 30 msg/sec limit
        for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
          if (job.cancelRequested) {
            job.status = 'CANCELLED';
            break;
          }

          const batch = recipients.slice(i, i + BATCH_SIZE);
          await Promise.all(
            batch.map(async (user) => {
              if (job.cancelRequested) return;
              const rendered = renderBroadcastMessage(params.message, user);
              const result = await this.sendTelegramMessage({
                chatId: user.telegramId.toString(),
                htmlText: rendered,
                replyMarkup,
              });

              job.processed += 1;
              if (result.ok) {
                job.sentCount += 1;
              } else {
                job.failedCount += 1;
                if (result.blocked) job.blockedCount += 1;
                if (result.error) job.lastError = result.error;
              }
            })
          );

          if (i + BATCH_SIZE < recipients.length && !job.cancelRequested) {
            await sleep(1050);
          }
        }

        if (job.status === 'RUNNING') {
          job.status = job.cancelRequested ? 'CANCELLED' : 'COMPLETED';
        }
      } catch (err: unknown) {
        job.status = 'FAILED';
        job.lastError = err instanceof Error ? err.message : 'Broadcast job crashed';
        logger.error(`[Broadcast] Job ${job.id} failed:`, err);
      } finally {
        job.finishedAt = new Date().toISOString();

        if (params.onFinished) {
          try {
            await params.onFinished(job);
          } catch (cbErr) {
            logger.warn('[Broadcast] onFinished callback error:', cbErr);
          }
        }

        try {
          const resolvedAdminId =
            params.adminId === 'SYSTEM_AUTO'
              ? (
                  await prisma.adminUser.findFirst({
                    where: { isActive: true },
                    orderBy: { createdAt: 'asc' },
                    select: { id: true },
                  })
                )?.id ?? null
              : params.adminId;

          if (resolvedAdminId) {
            const action =
              job.status === 'CANCELLED'
                ? 'BROADCAST_CANCELLED'
                : params.auditActionOverride || 'BROADCAST_SENT';

            await prisma.adminAuditLog.create({
              data: {
                adminId: resolvedAdminId,
                action,
                targetEntity: 'TELEGRAM_BROADCAST',
                targetId: job.id,
                newValue: JSON.stringify({
                  audience: params.audience,
                  templateId: params.templateId || 'custom',
                  triggeredBy: params.triggeredBy || 'ADMIN_MANUAL',
                  totalTargets: job.totalTargets,
                  sentCount: job.sentCount,
                  failedCount: job.failedCount,
                  blockedCount: job.blockedCount,
                  status: job.status,
                  messagePreview: params.message.slice(0, 180),
                }),
                ipAddress: params.ipAddress ?? null,
                userAgent: params.userAgent ?? null,
              },
            });
          }
        } catch (auditErr) {
          logger.warn('[Broadcast] Failed to write AdminAuditLog:', auditErr);
        }
      }
    })();

    return job;
  }
}

