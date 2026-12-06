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
export const ANIMATED_EMOJI_CONFIG_KEY = 'broadcast_animated_emoji_config';
export const AUTO_WAKEUP_DEFAULT_INTERVAL_HOURS = 8;

export const ANIMATED_OPENER_EMOJIS = ['🚀', '🎉', '🔥', '💎', '👑', '🎁', '🏆', '⚡', '👍', '🥳'] as const;

export interface AnimatedEmojiEntry {
  emoji: string;
  emojiId: string;
  packName: string;
  isAnimated?: boolean;
  isVideo?: boolean;
}

export interface BroadcastAnimatedEmojiConfig {
  autoApplyMap: boolean;
  defaultOpenerEmoji: string | null;
  ctaIconCustomEmojiId: string | null;
  importedPacks: string[];
  entries: AnimatedEmojiEntry[];
}

export function buildDefaultAnimatedEmojiConfig(): BroadcastAnimatedEmojiConfig {
  return {
    autoApplyMap: true,
    defaultOpenerEmoji: '🚀',
    ctaIconCustomEmojiId: null,
    importedPacks: [],
    entries: [
      { emoji: '👍', emojiId: '5368324170671202286', packName: 'TelegramDefault', isAnimated: true },
      { emoji: '✅', emojiId: '5325536405093384220', packName: 'Checkified', isAnimated: true },
    ],
  };
}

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
  useAnimatedEmojis?: boolean;
  animatedOpenerEmoji?: string | null;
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
    useAnimatedEmojis: true,
    animatedOpenerEmoji: '🚀',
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
  openerEmoji: string;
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
    openerEmoji: '🚀',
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
    openerEmoji: '🎉',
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
    openerEmoji: '🏆',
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
    openerEmoji: '🎁',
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
    openerEmoji: '🔥',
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
    openerEmoji: '💎',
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

export function stripTgEmojiTags(html: string): string {
  return html.replace(/<tg-emoji\b[^>]*>([\s\S]*?)<\/tg-emoji>/gi, '$1');
}

export function stripTelegramHtml(html: string): string {
  return stripTgEmojiTags(html)
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

export function extractTgEmojiPackName(input: string): string {
  let clean = (input || '').trim();
  if (!clean) return '';
  clean = clean
    .replace(/^https?:\/\/t\.me\/addemoji\//i, '')
    .replace(/^t\.me\/addemoji\//i, '')
    .replace(/^https?:\/\/t\.me\/addstickers\//i, '')
    .replace(/^t\.me\/addstickers\//i, '')
    .replace(/^tg:\/\/addemoji\?set=/i, '')
    .replace(/^tg:\/\/addstickers\?set=/i, '')
    .split(/[?#&/]/)[0]
    .replace(/^@/, '')
    .trim();
  return clean;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildEmojiIdMap(config: BroadcastAnimatedEmojiConfig): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of config.entries) {
    if (entry.emoji && entry.emojiId && !map[entry.emoji]) {
      map[entry.emoji] = entry.emojiId;
    }
  }
  return map;
}

/**
 * Replaces mapped plain Unicode emojis outside existing HTML / <tg-emoji> tags
 * with Telegram Bot API `<tg-emoji emoji-id="...">EMOJI</tg-emoji>` tags.
 * Guarantees total length stays <= 4096 chars by preserving fallback emojis if needed.
 */
export function applyAnimatedEmojiMap(html: string, emojiMap: Record<string, string>): string {
  const keys = Object.keys(emojiMap)
    .filter((k) => k.trim().length > 0 && /^\d+$/.test(emojiMap[k] || ''))
    .sort((a, b) => b.length - a.length);

  if (keys.length === 0) return html;

  const emojiPattern = new RegExp(`(${keys.map(escapeRegex).join('|')})`, 'gu');
  const tagSplitRegex = /(<tg-emoji\b[^>]*>[\s\S]*?<\/tg-emoji>|<[^>]+>)/gi;

  const parts = html.split(tagSplitRegex);
  const transformed = parts
    .map((segment, index) => {
      // Odd indices are matched tags/tg-emoji blocks — never rewrite inside them
      if (index % 2 === 1) return segment;
      return segment.replace(emojiPattern, (matched) => {
        const id = emojiMap[matched];
        return id ? `<tg-emoji emoji-id="${id}">${matched}</tg-emoji>` : matched;
      });
    })
    .join('');

  if (transformed.length <= 4096) {
    return transformed;
  }

  return html.length <= 4096 ? html : stripTgEmojiTags(html);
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
    const [allActive, inactive8h, inactive24h, inactive72h, inactive7d, lowBalance] = await Promise.all([
      prisma.user.count({ where: buildAudienceWhereClause('all_active', now) }),
      prisma.user.count({ where: buildAudienceWhereClause('inactive_8h', now) }),
      prisma.user.count({ where: buildAudienceWhereClause('inactive_24h', now) }),
      prisma.user.count({ where: buildAudienceWhereClause('inactive_72h', now) }),
      prisma.user.count({ where: buildAudienceWhereClause('inactive_7d', now) }),
      prisma.user.count({ where: buildAudienceWhereClause('low_balance', now) }),
    ]);

    return {
      all_active: allActive,
      inactive_8h: inactive8h,
      inactive_24h: inactive24h,
      inactive_72h: inactive72h,
      inactive_7d: inactive7d,
      low_balance: lowBalance,
    };
  }

  public static async buildReplyMarkup(options: {
    includeMiniAppButton: boolean;
    ctaText?: string;
    includeSecondaryButtons?: boolean;
    ctaIconCustomEmojiId?: string | null;
  }) {
    const keyboard: Array<
      Array<{
        text: string;
        web_app?: { url: string };
        url?: string;
        icon_custom_emoji_id?: string;
      }>
    > = [];

    if (options.includeMiniAppButton) {
      const iconId = options.ctaIconCustomEmojiId?.trim();
      keyboard.push([
        {
          text: options.ctaText?.trim() || '🚀 Open SuperTom',
          web_app: { url: TelegramBotController.resolveMiniAppUrl() },
          ...(iconId && /^\d+$/.test(iconId) ? { icon_custom_emoji_id: iconId } : {}),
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

  public static stripCustomEmojiFromReplyMarkup(replyMarkup?: unknown): unknown {
    if (!replyMarkup || typeof replyMarkup !== 'object') return replyMarkup;
    const raw = replyMarkup as { inline_keyboard?: Array<Array<Record<string, unknown>>> };
    if (!Array.isArray(raw.inline_keyboard)) return replyMarkup;
    return {
      ...raw,
      inline_keyboard: raw.inline_keyboard.map((row) =>
        row.map((btn) => {
          if (!('icon_custom_emoji_id' in btn)) return btn;
          const { icon_custom_emoji_id: _removed, ...rest } = btn;
          return rest;
        })
      ),
    };
  }

  public static async sendTelegramMessage(params: {
    chatId: string;
    htmlText: string;
    replyMarkup?: unknown;
    animatedOpenerEmoji?: string | null;
  }): Promise<{
    ok: boolean;
    blocked?: boolean;
    error?: string;
    usedAnimatedFallback?: boolean;
    openerSent?: boolean;
  }> {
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

    const isBlockedDescription = (errorCode?: number, description?: string) => {
      const desc = (description || '').toLowerCase();
      return (
        errorCode === 403 ||
        desc.includes('blocked') ||
        desc.includes('deactivated') ||
        desc.includes('chat not found')
      );
    };

    try {
      let openerSent = false;
      const opener = params.animatedOpenerEmoji?.trim();
      if (opener) {
        let openerRes = await sendPayload({
          chat_id: params.chatId,
          text: opener,
          disable_notification: true,
        });

        if (!openerRes.ok && openerRes.error_code === 429) {
          const retrySec = Math.min(30, Math.max(1, openerRes.parameters?.retry_after ?? 2));
          await sleep(retrySec * 1000);
          openerRes = await sendPayload({
            chat_id: params.chatId,
            text: opener,
            disable_notification: true,
          });
        }

        if (!openerRes.ok && isBlockedDescription(openerRes.error_code, openerRes.description)) {
          return {
            ok: false,
            blocked: true,
            error: openerRes.description || 'User blocked bot',
          };
        }

        if (openerRes.ok) {
          openerSent = true;
          await sleep(60);
        }
      }

      const initialText = params.htmlText.length <= 4096 ? params.htmlText : stripTgEmojiTags(params.htmlText);
      let usedAnimatedFallback = initialText !== params.htmlText;

      let data = await sendPayload({
        chat_id: params.chatId,
        text: initialText,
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
          text: initialText,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
        });
      }

      // Graceful custom emoji fallback: preserve HTML formatting (<b>, <i>, <code>)
      // while unwrapping <tg-emoji> tags to fallback Unicode emojis and omitting icon_custom_emoji_id
      const descLower = (data.description || '').toLowerCase();
      if (
        !data.ok &&
        data.error_code === 400 &&
        (descLower.includes('document_invalid') ||
          descLower.includes('custom_emoji') ||
          descLower.includes('icon_custom_emoji') ||
          descLower.includes('tg-emoji') ||
          descLower.includes('premium') ||
          descLower.includes('sticker'))
      ) {
        usedAnimatedFallback = true;
        const safeHtml = stripTgEmojiTags(params.htmlText);
        const safeMarkup = this.stripCustomEmojiFromReplyMarkup(params.replyMarkup);
        data = await sendPayload({
          chat_id: params.chatId,
          text: safeHtml,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          ...(safeMarkup ? { reply_markup: safeMarkup } : {}),
        });
      }

      // Retry without HTML formatting if admin used unsupported HTML tags
      if (!data.ok && data.error_code === 400 && data.description?.toLowerCase().includes('parse entities')) {
        const safeMarkup = this.stripCustomEmojiFromReplyMarkup(params.replyMarkup);
        data = await sendPayload({
          chat_id: params.chatId,
          text: stripTelegramHtml(params.htmlText),
          disable_web_page_preview: true,
          ...(safeMarkup ? { reply_markup: safeMarkup } : {}),
        });
      }

      if (data.ok) {
        return { ok: true, usedAnimatedFallback, openerSent };
      }

      const desc = data.description || 'Unknown Telegram error';
      return {
        ok: false,
        blocked: isBlockedDescription(data.error_code, desc),
        error: desc,
      };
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

  public static async getOrInitAnimatedEmojiConfig(): Promise<BroadcastAnimatedEmojiConfig> {
    const defaults = buildDefaultAnimatedEmojiConfig();
    const existing = await prisma.systemSetting.findUnique({
      where: { key: ANIMATED_EMOJI_CONFIG_KEY },
    });

    if (!existing) {
      await prisma.systemSetting.create({
        data: {
          key: ANIMATED_EMOJI_CONFIG_KEY,
          value: JSON.stringify(defaults),
          description: 'Telegram animated emojis (<tg-emoji> & hero opener) configuration for broadcasts',
        },
      });
      return defaults;
    }

    try {
      const parsed = JSON.parse(existing.value) as Partial<BroadcastAnimatedEmojiConfig>;
      return {
        autoApplyMap: typeof parsed.autoApplyMap === 'boolean' ? parsed.autoApplyMap : defaults.autoApplyMap,
        defaultOpenerEmoji:
          parsed.defaultOpenerEmoji !== undefined ? parsed.defaultOpenerEmoji : defaults.defaultOpenerEmoji,
        ctaIconCustomEmojiId: parsed.ctaIconCustomEmojiId ?? null,
        importedPacks: Array.isArray(parsed.importedPacks) ? parsed.importedPacks : defaults.importedPacks,
        entries: Array.isArray(parsed.entries) && parsed.entries.length > 0 ? parsed.entries : defaults.entries,
      };
    } catch {
      return defaults;
    }
  }

  public static async saveAnimatedEmojiConfig(config: BroadcastAnimatedEmojiConfig): Promise<void> {
    await prisma.systemSetting.upsert({
      where: { key: ANIMATED_EMOJI_CONFIG_KEY },
      update: {
        value: JSON.stringify(config),
        description: 'Telegram animated emojis (<tg-emoji> & hero opener) configuration for broadcasts',
      },
      create: {
        key: ANIMATED_EMOJI_CONFIG_KEY,
        value: JSON.stringify(config),
        description: 'Telegram animated emojis (<tg-emoji> & hero opener) configuration for broadcasts',
      },
    });
  }

  public static async updateAnimatedEmojiSettings(patch: {
    autoApplyMap?: boolean;
    defaultOpenerEmoji?: string | null;
    ctaIconCustomEmojiId?: string | null;
  }): Promise<BroadcastAnimatedEmojiConfig> {
    const current = await this.getOrInitAnimatedEmojiConfig();
    const updated: BroadcastAnimatedEmojiConfig = {
      ...current,
      autoApplyMap: patch.autoApplyMap ?? current.autoApplyMap,
      defaultOpenerEmoji:
        patch.defaultOpenerEmoji !== undefined
          ? patch.defaultOpenerEmoji?.trim() || null
          : current.defaultOpenerEmoji,
      ctaIconCustomEmojiId:
        patch.ctaIconCustomEmojiId !== undefined
          ? patch.ctaIconCustomEmojiId?.trim() || null
          : current.ctaIconCustomEmojiId,
    };
    await this.saveAnimatedEmojiConfig(updated);
    return updated;
  }

  public static async importCustomEmojiPack(packInput: string): Promise<{
    config: BroadcastAnimatedEmojiConfig;
    packName: string;
    importedCount: number;
  }> {
    const token = env.TELEGRAM_BOT_TOKEN;
    if (!token || token === 'TEST_BOT_TOKEN_PLACEHOLDER') {
      throw new Error('TELEGRAM_BOT_TOKEN is not configured on the server');
    }

    const packName = extractTgEmojiPackName(packInput);
    if (!packName) {
      throw new Error('Enter a Telegram custom emoji pack link (t.me/addemoji/...) or short name');
    }

    const res = await fetch(
      `https://api.telegram.org/bot${token}/getStickerSet?name=${encodeURIComponent(packName)}`
    );
    const data = (await res.json()) as {
      ok?: boolean;
      description?: string;
      result?: {
        name?: string;
        sticker_type?: string;
        stickers?: Array<{
          emoji?: string;
          custom_emoji_id?: string;
          is_animated?: boolean;
          is_video?: boolean;
        }>;
      };
    };

    if (!data.ok || !data.result) {
      throw new Error(data.description || `Could not find Telegram emoji pack "${packName}"`);
    }

    const customStickers = (data.result.stickers || []).filter((s) => Boolean(s.custom_emoji_id));
    if (customStickers.length === 0) {
      throw new Error(
        `"${packName}" does not contain custom_emoji_id items (type: ${data.result.sticker_type || 'unknown'}). Use a t.me/addemoji/... pack link.`
      );
    }

    const resolvedPack = data.result.name || packName;
    const current = await this.getOrInitAnimatedEmojiConfig();
    const byId = new Map<string, AnimatedEmojiEntry>();
    for (const item of current.entries) {
      byId.set(item.emojiId, item);
    }

    let importedCount = 0;
    for (const s of customStickers) {
      if (!s.custom_emoji_id) continue;
      if (!byId.has(s.custom_emoji_id)) importedCount += 1;
      byId.set(s.custom_emoji_id, {
        emoji: s.emoji || '✨',
        emojiId: s.custom_emoji_id,
        packName: resolvedPack,
        isAnimated: Boolean(s.is_animated),
        isVideo: Boolean(s.is_video),
      });
    }

    const updated: BroadcastAnimatedEmojiConfig = {
      ...current,
      importedPacks: Array.from(new Set([...current.importedPacks, resolvedPack])),
      entries: Array.from(byId.values()).slice(-120),
    };

    await this.saveAnimatedEmojiConfig(updated);
    return { config: updated, packName: resolvedPack, importedCount };
  }

  public static async upsertCustomEmojiEntry(input: {
    emoji: string;
    emojiId: string;
    packName?: string;
  }): Promise<BroadcastAnimatedEmojiConfig> {
    const cleanEmoji = input.emoji.trim();
    const cleanId = input.emojiId.trim();
    if (!cleanEmoji || !/^\d{6,25}$/.test(cleanId)) {
      throw new Error('Provide a valid fallback emoji and numeric Telegram custom_emoji_id');
    }

    const current = await this.getOrInitAnimatedEmojiConfig();
    // Place newly added custom entry first so buildEmojiIdMap prioritizes explicit admin mapping
    const filtered = current.entries.filter((e) => e.emojiId !== cleanId);
    const updated: BroadcastAnimatedEmojiConfig = {
      ...current,
      entries: [
        {
          emoji: cleanEmoji,
          emojiId: cleanId,
          packName: input.packName?.trim() || 'Custom',
          isAnimated: true,
        },
        ...filtered,
      ].slice(0, 120),
    };
    await this.saveAnimatedEmojiConfig(updated);
    return updated;
  }

  public static async removeCustomEmojiEntry(emojiId: string): Promise<BroadcastAnimatedEmojiConfig> {
    const current = await this.getOrInitAnimatedEmojiConfig();
    const updated: BroadcastAnimatedEmojiConfig = {
      ...current,
      ctaIconCustomEmojiId: current.ctaIconCustomEmojiId === emojiId ? null : current.ctaIconCustomEmojiId,
      entries: current.entries.filter((e) => e.emojiId !== emojiId),
    };
    await this.saveAnimatedEmojiConfig(updated);
    return updated;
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
      useAnimatedEmojis?: boolean;
      animatedOpenerEmoji?: string | null;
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
      useAnimatedEmojis: patch.useAnimatedEmojis ?? current.useAnimatedEmojis ?? true,
      animatedOpenerEmoji:
        patch.animatedOpenerEmoji !== undefined
          ? patch.animatedOpenerEmoji?.trim() || null
          : current.animatedOpenerEmoji,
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
        useAnimatedEmojis: config.useAnimatedEmojis ?? true,
        animatedOpenerEmoji: config.animatedOpenerEmoji ?? null,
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
    useAnimatedEmojis?: boolean;
    animatedOpenerEmoji?: string | null;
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
        const useAnimated = params.useAnimatedEmojis !== false;
        const animatedConfig = useAnimated ? await this.getOrInitAnimatedEmojiConfig() : null;
        const emojiMap =
          animatedConfig && animatedConfig.autoApplyMap ? buildEmojiIdMap(animatedConfig) : {};
        const resolvedOpener = useAnimated
          ? params.animatedOpenerEmoji !== undefined
            ? params.animatedOpenerEmoji?.trim() || null
            : animatedConfig?.defaultOpenerEmoji || null
          : null;

        const replyMarkup = await this.buildReplyMarkup({
          includeMiniAppButton: params.includeMiniAppButton,
          ctaText: params.ctaText,
          includeSecondaryButtons: params.includeSecondaryButtons,
          ctaIconCustomEmojiId: useAnimated ? animatedConfig?.ctaIconCustomEmojiId : null,
        });

        const BATCH_SIZE = resolvedOpener ? 12 : 20; // Stay safely under Telegram 30 msg/sec global cap
        for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
          if (job.cancelRequested) {
            job.status = 'CANCELLED';
            break;
          }

          const batch = recipients.slice(i, i + BATCH_SIZE);
          await Promise.all(
            batch.map(async (user) => {
              if (job.cancelRequested) return;
              let rendered = renderBroadcastMessage(params.message, user);
              if (!useAnimated) {
                rendered = stripTgEmojiTags(rendered);
              } else if (Object.keys(emojiMap).length > 0) {
                rendered = applyAnimatedEmojiMap(rendered, emojiMap);
              }
              const result = await this.sendTelegramMessage({
                chatId: user.telegramId.toString(),
                htmlText: rendered,
                replyMarkup,
                animatedOpenerEmoji: resolvedOpener,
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

