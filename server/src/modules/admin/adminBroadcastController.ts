import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { AuthenticatedAdminRequest, recordAuditLog } from '../../middleware/adminAuth.js';
import {
  ANIMATED_OPENER_EMOJIS,
  AdminBroadcastService,
  BroadcastAudienceSegment,
  applyAnimatedEmojiMap,
  buildEmojiIdMap,
  renderBroadcastMessage,
  stripTgEmojiTags,
} from './adminBroadcastService.js';

const AUDIENCE_SEGMENTS = [
  'all_active',
  'inactive_8h',
  'inactive_24h',
  'inactive_72h',
  'inactive_7d',
  'low_balance',
] as const satisfies readonly BroadcastAudienceSegment[];

const updateAutoWakeupSchema = z.object({
  enabled: z.boolean().optional(),
  intervalHours: z.number().int().min(1).max(168).optional(),
  audience: z.enum(AUDIENCE_SEGMENTS).optional(),
  message: z.string().trim().min(1, 'Broadcast message cannot be empty').max(4000).optional(),
  includeMiniAppButton: z.boolean().optional(),
  ctaText: z.string().trim().max(64).optional(),
  includeSecondaryButtons: z.boolean().optional(),
  useAnimatedEmojis: z.boolean().optional(),
  animatedOpenerEmoji: z.string().trim().max(16).nullable().optional(),
});

const sendBroadcastSchema = z.object({
  audience: z.enum(AUDIENCE_SEGMENTS),
  message: z.string().trim().min(1, 'Broadcast message cannot be empty').max(4000, 'Telegram messages max out at 4096 characters'),
  templateId: z.string().optional().nullable(),
  includeMiniAppButton: z.boolean().default(true),
  ctaText: z.string().trim().max(64).optional(),
  includeSecondaryButtons: z.boolean().default(false),
  useAnimatedEmojis: z.boolean().default(true),
  animatedOpenerEmoji: z.string().trim().max(16).nullable().optional(),
});

const testBroadcastSchema = z.object({
  targetIdentifier: z.string().trim().min(1, 'Enter a Telegram ID or @username'),
  message: z.string().trim().min(1, 'Message cannot be empty').max(4000),
  includeMiniAppButton: z.boolean().default(true),
  ctaText: z.string().trim().max(64).optional(),
  includeSecondaryButtons: z.boolean().default(false),
  useAnimatedEmojis: z.boolean().default(true),
  animatedOpenerEmoji: z.string().trim().max(16).nullable().optional(),
});

const updateAnimatedEmojiSettingsSchema = z.object({
  autoApplyMap: z.boolean().optional(),
  defaultOpenerEmoji: z.string().trim().max(16).nullable().optional(),
  ctaIconCustomEmojiId: z.string().trim().regex(/^\d{6,25}$/).nullable().optional(),
});

const importEmojiPackSchema = z.object({
  packInput: z.string().trim().min(2, 'Enter a t.me/addemoji/... pack link or pack short name').max(200),
});

const addCustomEmojiSchema = z.object({
  emoji: z.string().trim().min(1, 'Enter the matching fallback emoji').max(16),
  emojiId: z.string().trim().regex(/^\d{6,25}$/, 'Enter a valid numeric Telegram custom_emoji_id'),
  packName: z.string().trim().max(64).optional(),
});

function isBotTokenConfigured(): boolean {
  return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_TOKEN !== 'TEST_BOT_TOKEN_PLACEHOLDER');
}

export class AdminBroadcastController {
  /**
   * GET /api/v1/admin/broadcast/overview
   */
  public static async getOverview(_req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const [audienceCounts, historyRows, autoWakeupConfig, animatedEmojiConfig] = await Promise.all([
        AdminBroadcastService.getAudienceCounts(),
        prisma.adminAuditLog.findMany({
          where: { targetEntity: 'TELEGRAM_BROADCAST' },
          take: 20,
          orderBy: { createdAt: 'desc' },
          include: {
            admin: {
              select: { name: true, email: true, role: true },
            },
          },
        }),
        AdminBroadcastService.getOrInitAutoWakeupConfig(),
        AdminBroadcastService.getOrInitAnimatedEmojiConfig(),
      ]);

      const history = historyRows.map((row) => {
        let parsed: Record<string, unknown> = {};
        if (row.newValue) {
          try {
            parsed = JSON.parse(row.newValue) as Record<string, unknown>;
          } catch {
            parsed = {};
          }
        }
        return {
          id: row.id,
          jobId: row.targetId,
          action: row.action,
          adminName: row.admin.name,
          adminEmail: row.admin.email,
          createdAt: row.createdAt,
          ...parsed,
        };
      });

      sendSuccess(res, {
        botConfigured: isBotTokenConfigured(),
        templates: AdminBroadcastService.getTemplates(),
        audienceCounts,
        activeJob: AdminBroadcastService.getRunningJob(),
        recentJobs: AdminBroadcastService.listRecentJobs(),
        history,
        autoWakeupConfig,
        animatedEmojiConfig,
        animatedOpenerPresets: [...ANIMATED_OPENER_EMOJIS],
      });
    } catch {
      sendError(res, 'Failed to load broadcast overview', 500, 'SERVER_ERROR');
    }
  }

  /**
   * POST /api/v1/admin/broadcast/test
   */
  public static async sendTestMessage(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    if (!isBotTokenConfigured()) {
      sendError(res, 'TELEGRAM_BOT_TOKEN is not configured on the server', 400, 'BOT_TOKEN_MISSING');
      return;
    }

    const parse = testBroadcastSchema.safeParse(req.body);
    if (!parse.success) {
      sendError(res, 'Invalid test broadcast parameters', 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    const {
      targetIdentifier,
      message,
      includeMiniAppButton,
      ctaText,
      includeSecondaryButtons,
      useAnimatedEmojis,
      animatedOpenerEmoji,
    } = parse.data;

    try {
      let targetUser: {
        telegramId: bigint;
        firstName: string | null;
        username: string | null;
        poopsBalance: bigint;
        referralCode: string;
      } | null = null;

      if (/^-?\d+$/.test(targetIdentifier)) {
        targetUser = await prisma.user.findUnique({
          where: { telegramId: BigInt(targetIdentifier) },
          select: { telegramId: true, firstName: true, username: true, poopsBalance: true, referralCode: true },
        });
      } else {
        const cleanUsername = targetIdentifier.replace(/^@/, '');
        targetUser = await prisma.user.findFirst({
          where: { username: { equals: cleanUsername, mode: 'insensitive' } },
          select: { telegramId: true, firstName: true, username: true, poopsBalance: true, referralCode: true },
        });
      }

      const chatId = targetUser?.telegramId.toString() ?? (/^-?\d+$/.test(targetIdentifier) ? targetIdentifier : null);
      if (!chatId) {
        sendError(
          res,
          `No player found matching "${targetIdentifier}". Enter a numeric Telegram ID or registered @username.`,
          404,
          'TARGET_NOT_FOUND'
        );
        return;
      }

      const animatedConfig = useAnimatedEmojis
        ? await AdminBroadcastService.getOrInitAnimatedEmojiConfig()
        : null;

      let rendered = renderBroadcastMessage(
        message,
        targetUser ?? {
          firstName: 'Admin',
          username: targetIdentifier,
          poopsBalance: 2500n,
          referralCode: 'TOMVIP',
        }
      );

      if (!useAnimatedEmojis) {
        rendered = stripTgEmojiTags(rendered);
      } else if (animatedConfig?.autoApplyMap) {
        rendered = applyAnimatedEmojiMap(rendered, buildEmojiIdMap(animatedConfig));
      }

      const resolvedOpener = useAnimatedEmojis
        ? animatedOpenerEmoji !== undefined
          ? animatedOpenerEmoji?.trim() || null
          : animatedConfig?.defaultOpenerEmoji || null
        : null;

      const replyMarkup = await AdminBroadcastService.buildReplyMarkup({
        includeMiniAppButton,
        ctaText,
        includeSecondaryButtons,
        ctaIconCustomEmojiId: useAnimatedEmojis ? animatedConfig?.ctaIconCustomEmojiId : null,
      });

      const tgResult = await AdminBroadcastService.sendTelegramMessage({
        chatId,
        htmlText: rendered,
        replyMarkup,
        animatedOpenerEmoji: resolvedOpener,
      });

      if (!tgResult.ok) {
        sendError(res, `Telegram delivery failed: ${tgResult.error || 'Unknown error'}`, 400, 'TELEGRAM_SEND_FAILED');
        return;
      }

      await recordAuditLog({
        adminId,
        action: 'BROADCAST_TEST',
        targetEntity: 'TELEGRAM_BROADCAST',
        targetId: chatId,
        newValue: {
          targetIdentifier,
          chatId,
          useAnimatedEmojis,
          animatedOpenerEmoji: resolvedOpener,
          messagePreview: message.slice(0, 140),
        },
        req,
      });

      const fallbackNote = tgResult.usedAnimatedFallback
        ? ' (Note: inline <tg-emoji> tags fell back to standard Unicode emojis because the bot lacks custom emoji authorization or an emoji ID was invalid.)'
        : '';

      sendSuccess(res, {
        message: `Test broadcast delivered to Telegram chat ${chatId}${tgResult.openerSent ? ' with animated opener emoji' : ''}${fallbackNote}`,
        chatId,
        usedAnimatedFallback: Boolean(tgResult.usedAnimatedFallback),
      });
    } catch {
      sendError(res, 'Failed to send test broadcast', 500, 'SERVER_ERROR');
    }
  }

  /**
   * POST /api/v1/admin/broadcast/send
   */
  public static async sendBroadcast(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    if (!isBotTokenConfigured()) {
      sendError(res, 'TELEGRAM_BOT_TOKEN is not configured on the server', 400, 'BOT_TOKEN_MISSING');
      return;
    }

    const parse = sendBroadcastSchema.safeParse(req.body);
    if (!parse.success) {
      sendError(res, 'Invalid broadcast payload', 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    const runningJob = AdminBroadcastService.getRunningJob();
    if (runningJob) {
      sendError(
        res,
        `Another broadcast job (${runningJob.id}) is currently running (${runningJob.processed}/${runningJob.totalTargets}). Please wait or cancel it first.`,
        409,
        'BROADCAST_ALREADY_RUNNING'
      );
      return;
    }

    try {
      const counts = await AdminBroadcastService.getAudienceCounts();
      const targetCount = counts[parse.data.audience];
      if (targetCount === 0) {
        sendError(res, 'No active users match the selected audience segment.', 400, 'EMPTY_AUDIENCE');
        return;
      }

      const job = await AdminBroadcastService.startBroadcastJob({
        ...parse.data,
        adminId,
        adminEmail: req.admin?.email,
        ipAddress: (req.ip || '0.0.0.0').toString(),
        userAgent: req.headers['user-agent']?.toString() ?? null,
      });

      sendSuccess(res, { job }, 202);
    } catch {
      sendError(res, 'Failed to start broadcast job', 500, 'SERVER_ERROR');
    }
  }

  /**
   * GET /api/v1/admin/broadcast/jobs/:id
   */
  public static async getJobStatus(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const job = AdminBroadcastService.getJob(req.params.id);
    if (!job) {
      sendError(res, 'Broadcast job not found', 404, 'JOB_NOT_FOUND');
      return;
    }
    sendSuccess(res, { job });
  }

  /**
   * POST /api/v1/admin/broadcast/jobs/:id/cancel
   */
  public static async cancelJob(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const job = AdminBroadcastService.cancelJob(req.params.id);
    if (!job) {
      sendError(res, 'Running broadcast job not found', 404, 'JOB_NOT_FOUND');
      return;
    }
    sendSuccess(res, { job, message: 'Cancellation requested' });
  }

  /**
   * PUT /api/v1/admin/broadcast/auto-wakeup
   */
  public static async updateAutoWakeupConfig(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parse = updateAutoWakeupSchema.safeParse(req.body);
    if (!parse.success) {
      sendError(res, 'Invalid auto wake-up configuration', 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    try {
      const config = await AdminBroadcastService.updateAutoWakeupConfig(parse.data, {
        adminId,
        ipAddress: (req.ip || '0.0.0.0').toString(),
        userAgent: req.headers['user-agent']?.toString() ?? null,
      });

      sendSuccess(res, {
        config,
        message: config.enabled
          ? `Automatic wake-up broadcast enabled (every ${config.intervalHours}h).`
          : 'Automatic wake-up broadcast paused.',
      });
    } catch {
      sendError(res, 'Failed to save automatic wake-up settings', 500, 'SERVER_ERROR');
    }
  }

  /**
   * POST /api/v1/admin/broadcast/auto-wakeup/trigger
   */
  public static async triggerAutoWakeupNow(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    if (!isBotTokenConfigured()) {
      sendError(res, 'TELEGRAM_BOT_TOKEN is not configured on the server', 400, 'BOT_TOKEN_MISSING');
      return;
    }

    const runningJob = AdminBroadcastService.getRunningJob();
    if (runningJob) {
      sendError(
        res,
        `Another broadcast job (${runningJob.id}) is currently running. Please wait or cancel it first.`,
        409,
        'BROADCAST_ALREADY_RUNNING'
      );
      return;
    }

    try {
      const result = await AdminBroadcastService.processScheduledWakeupBroadcast({
        force: true,
        triggeredByAdmin: {
          adminId,
          email: req.admin?.email,
          ipAddress: (req.ip || '0.0.0.0').toString(),
          userAgent: req.headers['user-agent']?.toString() ?? null,
        },
      });

      if (!result.triggered || !result.job) {
        sendError(res, `Could not start wake-up broadcast (${result.reason || 'UNKNOWN'})`, 400, 'TRIGGER_FAILED');
        return;
      }

      const config = await AdminBroadcastService.getOrInitAutoWakeupConfig();
      sendSuccess(res, { job: result.job, config }, 202);
    } catch {
      sendError(res, 'Failed to trigger wake-up broadcast', 500, 'SERVER_ERROR');
    }
  }

  /**
   * PUT /api/v1/admin/broadcast/animated-emojis
   */
  public static async updateAnimatedEmojiSettings(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const parse = updateAnimatedEmojiSettingsSchema.safeParse(req.body);
    if (!parse.success) {
      sendError(res, 'Invalid animated emoji settings', 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    try {
      const config = await AdminBroadcastService.updateAnimatedEmojiSettings(parse.data);
      sendSuccess(res, { config, message: 'Animated emoji settings updated.' });
    } catch {
      sendError(res, 'Failed to update animated emoji settings', 500, 'SERVER_ERROR');
    }
  }

  /**
   * POST /api/v1/admin/broadcast/animated-emojis/import-pack
   */
  public static async importEmojiPack(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const parse = importEmojiPackSchema.safeParse(req.body);
    if (!parse.success) {
      sendError(res, 'Invalid pack link or short name', 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    try {
      const result = await AdminBroadcastService.importCustomEmojiPack(parse.data.packInput);
      sendSuccess(res, {
        ...result,
        message: `Imported ${result.importedCount} animated emojis from "${result.packName}".`,
      });
    } catch (err: unknown) {
      sendError(
        res,
        err instanceof Error ? err.message : 'Failed to import Telegram custom emoji pack',
        400,
        'EMOJI_PACK_IMPORT_FAILED'
      );
    }
  }

  /**
   * POST /api/v1/admin/broadcast/animated-emojis/custom
   */
  public static async addCustomEmojiEntry(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const parse = addCustomEmojiSchema.safeParse(req.body);
    if (!parse.success) {
      sendError(res, 'Provide a valid fallback emoji and numeric custom_emoji_id', 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    try {
      const config = await AdminBroadcastService.upsertCustomEmojiEntry(parse.data);
      sendSuccess(res, { config, message: `Saved animated emoji ${parse.data.emoji} (${parse.data.emojiId}).` });
    } catch (err: unknown) {
      sendError(
        res,
        err instanceof Error ? err.message : 'Failed to save custom emoji mapping',
        400,
        'CUSTOM_EMOJI_SAVE_FAILED'
      );
    }
  }

  /**
   * DELETE /api/v1/admin/broadcast/animated-emojis/:emojiId
   */
  public static async removeCustomEmojiEntry(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const config = await AdminBroadcastService.removeCustomEmojiEntry(req.params.emojiId);
      sendSuccess(res, { config, message: 'Removed custom emoji mapping.' });
    } catch {
      sendError(res, 'Failed to remove custom emoji mapping', 500, 'SERVER_ERROR');
    }
  }
}

