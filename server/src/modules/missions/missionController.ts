import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { AuthenticatedRequest } from '../../middleware/auth.js';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { LedgerService } from '../ledger/ledgerService.js';
import { env } from '../../config/env.js';
import { MissionCategory } from '@prisma/client';
import { PromotionService } from './promotionService.js';

export const WATCH_ADS_MISSION_ID = 'm7_watch_30_ads';
export const WATCH_ADS_DAILY_TARGET = 12;
export const WATCH_ADS_REWARD_POOPS = 500n;
export const WATCH_ADS_COOLDOWN_MS = 7_500;

export const CONNECT_WALLET_MISSION_ID = 'm8_connect_wallet';
export const CONNECT_WALLET_REWARD_POOPS = 500n;

export function getUtcDayStart(date: Date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

// Default standard missions matching frontend initial catalog
export const SEED_MISSIONS = [
  // 1. TOP MISSION: WATCH 12 ADS DAILY
  {
    id: WATCH_ADS_MISSION_ID,
    title: 'Watch 12 Ads Daily',
    description: 'Watch 12 sponsored ads per day to earn 500 TomCoins (resets daily at 00:00 UTC)',
    rewardPoops: WATCH_ADS_REWARD_POOPS,
    category: MissionCategory.DAILY,
    verificationType: 'GAME_ACTION' as const,
    icon: 'Tv',
    badge: 'Daily Ads',
  },
  // 2. VIRAL / GROWTH: INVITE FRIENDS (Resets daily at 00:00 UTC)
  {
    id: 'm4_invite_3',
    title: 'Invite 3 Friends',
    description: 'Invite 3 friends today to King Tom’s royal kingdom (resets daily at 00:00 UTC)',
    rewardPoops: 2500n,
    category: MissionCategory.DAILY,
    verificationType: 'GAME_ACTION' as const,
    icon: 'Users',
    badge: 'Daily',
  },
  // 3. SOCIAL MISSIONS
  {
    id: 'm1_join_channel',
    title: 'Join Telegram Channel',
    description: 'Subscribe to official SuperTom announcements',
    rewardPoops: 500n,
    category: MissionCategory.SOCIAL,
    verificationType: 'TELEGRAM_CHANNEL' as const,
    channelId: '@SuperTomAnnouncements',
    icon: 'Send',
    badge: 'Telegram',
    actionUrl: 'https://t.me/SuperTomAnnouncements',
  },
  {
    id: 'm2_join_group',
    title: 'Join Telegram Group',
    description: 'Chat with felines across the globe',
    rewardPoops: 500n,
    category: MissionCategory.SOCIAL,
    verificationType: 'TELEGRAM_GROUP' as const,
    channelId: '@SuperTomCommunity',
    icon: 'MessageCircle',
    badge: 'Community',
    actionUrl: 'https://t.me/SuperTomCommunity',
  },
  {
    id: 'm3_follow_x',
    title: 'Follow SuperTom on X',
    description: 'Follow our official X handle for updates',
    rewardPoops: 1000n,
    category: MissionCategory.SOCIAL,
    verificationType: 'EXTERNAL_LINK' as const,
    icon: 'Share2',
    badge: 'Twitter / X',
    actionUrl: 'https://x.com/SuperTomGame',
  },
  // 4. DAILY & IN-GAME MISSIONS
  {
    id: 'm5_feed_5_biscuits',
    title: 'Feed Tom 5 Biscuits',
    description: 'Satisfy King Tom’s royal feline cravings',
    rewardPoops: 800n,
    category: MissionCategory.DAILY,
    verificationType: 'GAME_ACTION' as const,
    icon: 'Cookie',
    badge: 'Daily',
  },
  {
    id: 'm6_reach_level_5',
    title: 'Reach Player Level 5',
    description: 'Prove your feline royal loyalty to level 5',
    rewardPoops: 5000n,
    category: MissionCategory.SPECIAL,
    verificationType: 'GAME_ACTION' as const,
    icon: 'Crown',
    badge: 'Milestone',
  },
  // 5. WALLET QUEST (Special category, 500 TomCoins)
  {
    id: CONNECT_WALLET_MISSION_ID,
    title: 'Connect Crypto Wallet',
    description: 'Connect your TON or crypto wallet to receive instant payouts & rewards',
    rewardPoops: CONNECT_WALLET_REWARD_POOPS,
    category: MissionCategory.SPECIAL,
    verificationType: 'GAME_ACTION' as const,
    icon: 'Wallet',
    badge: 'Wallet',
  },
];

let coreMissionsEnsured = false;

/**
 * Ensures all core SEED_MISSIONS exist in DB (safe for already-seeded production DBs).
 */
export async function ensureCoreMissionsSeeded(): Promise<void> {
  if (coreMissionsEnsured) return;

  const existingIds = await prisma.mission.findMany({
    select: { id: true },
  });
  const present = new Set(existingIds.map((m) => m.id));

  for (const m of SEED_MISSIONS) {
    await prisma.mission.upsert({
      where: { id: m.id },
      create: m,
      update: {
        title: m.title,
        description: m.description,
        category: m.category,
        badge: m.badge ?? null,
      },
    });
  }

  coreMissionsEnsured = true;
}

export interface MissionProgressSource {
  status: string;
  progress: number;
  total: number;
  claimedAt?: Date | string | null;
  updatedAt?: Date | string | null;
}

export interface MissionMappingUserStats {
  level?: number | null;
  refereesCount?: number;
  refereesCountToday?: number;
  adsCompletedToday?: number;
  feedingEventsCount?: number;
  walletsCount?: number;
}

export function mapMissionToDto(
  m: {
    id: string;
    title: string;
    description: string;
    rewardPoops: bigint;
    category: MissionCategory;
    icon: string;
    badge: string | null;
    actionUrl: string | null;
    userMissions?: MissionProgressSource[];
  },
  userStats: MissionMappingUserStats,
  now: Date = new Date()
) {
  const userProgress = m.userMissions?.[0];
  const isDaily = m.category === MissionCategory.DAILY;
  const isWatchAds = m.id === WATCH_ADS_MISSION_ID;
  const isInviteDaily = m.id === 'm4_invite_3';
  const startOfToday = getUtcDayStart(now);

  let status = userProgress?.status ? userProgress.status.toLowerCase() : 'start';
  let progress = userProgress?.progress ?? 0;
  let total = isWatchAds ? WATCH_ADS_DAILY_TARGET : isInviteDaily ? 3 : (userProgress?.total ?? 1);

  const claimedBeforeToday = Boolean(userProgress?.claimedAt && new Date(userProgress.claimedAt) < startOfToday);
  const updatedBeforeToday = Boolean(userProgress?.updatedAt && new Date(userProgress.updatedAt) < startOfToday);

  if (isDaily && (claimedBeforeToday || ((isWatchAds || isInviteDaily) && updatedBeforeToday))) {
    status = 'start';
    progress = 0;
  }

  if (status === 'start' || status === 'in_progress') {
    if (isInviteDaily) {
      total = 3;
      const dailyCount = userStats.refereesCountToday ?? 0;
      progress = Math.min(3, dailyCount);
      if (progress >= total) status = 'completed';
    } else if (m.id === 'm5_feed_5_biscuits') {
      total = 5;
      progress = Math.min(5, userStats.feedingEventsCount ?? 0);
      if (progress >= total) status = 'completed';
    } else if (m.id === 'm6_reach_level_5') {
      total = 5;
      progress = Math.min(5, userStats.level ?? 1);
      if (progress >= total) status = 'completed';
    } else if (m.id === CONNECT_WALLET_MISSION_ID) {
      total = 1;
      progress = (userStats.walletsCount ?? 0) >= 1 ? 1 : 0;
      if (progress >= total) status = 'completed';
    } else if (isWatchAds) {
      total = WATCH_ADS_DAILY_TARGET;
      const adsToday = userStats.adsCompletedToday ?? 0;
      progress = Math.min(WATCH_ADS_DAILY_TARGET, Math.max(progress, adsToday));
      if (progress >= total) status = 'completed';
    }
  }

  const isPromotion = m.id.startsWith('promo_') || (m.badge || '').startsWith('Promoted');

  return {
    id: m.id,
    title: m.title,
    description: m.description,
    rewardPoops: Number(m.rewardPoops),
    category: (isPromotion ? 'promotions' : m.category.toLowerCase()) as 'daily' | 'social' | 'special' | 'promotions',
    icon: m.icon,
    badge: m.badge || undefined,
    actionUrl: m.actionUrl || undefined,
    status: status as 'start' | 'in_progress' | 'verify' | 'completed' | 'claimed',
    progress,
    total,
  };
}

export class MissionController {
  /**
   * Helper to check Telegram membership using Telegram Bot API.
   */
  private static async verifyTelegramChatMember(chatId: string, telegramId: string): Promise<boolean> {
    if (env.TELEGRAM_BOT_TOKEN === 'TEST_BOT_TOKEN_PLACEHOLDER') {
      return true; // Auto-pass in test/staging mode
    }

    try {
      const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${encodeURIComponent(telegramId)}`;
      const res = await fetch(url);
      const data = (await res.json()) as { ok?: boolean; result?: { status?: string } };
      if (data?.ok && data?.result?.status) {
        const status = data.result.status;
        return ['creator', 'administrator', 'member', 'restricted'].includes(status);
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * GET /api/v1/missions
   */
  public static async getMissions(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      await ensureCoreMissionsSeeded();

      const missions = await prisma.mission.findMany({
        where: { isActive: true },
        include: {
          userMissions: {
            where: { userId },
          },
        },
      });

      const now = new Date();
      const startOfToday = getUtcDayStart(now);

      const [user, refereesCountToday, adsCompletedToday] = await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          include: {
            _count: {
              select: { referees: true, feedingEvents: true, wallets: true },
            },
          },
        }),
        prisma.referral.count({
          where: {
            referrerId: userId,
            status: { in: ['QUALIFIED', 'REWARDED'] },
            createdAt: { gte: startOfToday },
            referee: { accountStatus: 'ACTIVE', id: { not: userId } },
          },
        }),
        prisma.adSession.count({
          where: {
            userId,
            status: 'COMPLETED',
            isCompleted: true,
            completedAt: { gte: startOfToday },
          },
        }),
      ]);

      const getPriority = (id: string, title?: string): number => {
        if (id === WATCH_ADS_MISSION_ID || id.includes('watch') || (title && title.toLowerCase().includes('watch'))) return 1;
        if (id === 'm4_invite_3' || id.includes('invite') || (title && title.toLowerCase().includes('invite')) || (title && title.toLowerCase().includes('friend'))) return 2;
        if (id === CONNECT_WALLET_MISSION_ID || id.includes('wallet') || (title && title.toLowerCase().includes('wallet'))) return 3;
        if (id === 'm1_join_channel' || id.includes('channel') || (title && title.toLowerCase().includes('channel'))) return 4;
        if (id === 'm2_join_group' || id.includes('group') || (title && title.toLowerCase().includes('group')) || (title && title.toLowerCase().includes('community'))) return 5;
        if (id === 'm3_follow_x' || id.includes('follow') || id.includes('x') || (title && title.toLowerCase().includes('x')) || (title && title.toLowerCase().includes('twitter'))) return 6;
        if (id === 'm5_feed_5_biscuits' || id.includes('feed') || (title && title.toLowerCase().includes('feed'))) return 7;
        if (id === 'm6_reach_level_5' || id.includes('level') || (title && title.toLowerCase().includes('level'))) return 8;
        return 9;
      };

      const sortedMissions = missions.sort((a, b) => getPriority(a.id, a.title) - getPriority(b.id, b.title));

      const response = sortedMissions.map((m) =>
        mapMissionToDto(
          m,
          {
            level: user?.level,
            refereesCount: user?._count.referees,
            refereesCountToday,
            adsCompletedToday,
            feedingEventsCount: user?._count.feedingEvents,
            walletsCount: user?._count.wallets,
          },
          now
        )
      );

      sendSuccess(res, response);
    } catch {
      sendError(res, 'Failed to retrieve missions', 500, 'MISSIONS_FETCH_ERROR');
    }
  }

  /**
   * POST /api/v1/missions/:id/verify
   */
  public static async verifyMission(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    const telegramId = req.user?.telegramId;
    const missionId = req.params.id;

    if (!userId || !telegramId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      await ensureCoreMissionsSeeded();

      const mission = await prisma.mission.findUnique({
        where: { id: missionId },
      });

      if (!mission) {
        sendError(res, 'Mission not found', 404, 'MISSION_NOT_FOUND');
        return;
      }

      if (mission.id === WATCH_ADS_MISSION_ID) {
        const now = new Date();
        const startOfToday = getUtcDayStart(now);

        const adResult = await prisma.$transaction(async (tx) => {
          const existing = await tx.userMission.findUnique({
            where: { userId_missionId: { userId, missionId } },
          });

          if (
            existing &&
            existing.status === 'CLAIMED' &&
            existing.claimedAt &&
            new Date(existing.claimedAt) >= startOfToday
          ) {
            return { errorStatus: 400, errorCode: 'MISSION_ALREADY_CLAIMED', errorMsg: 'Daily ad quest already claimed today. Come back after 00:00 UTC!' } as const;
          }

          const isFromPreviousDay =
            Boolean(existing?.claimedAt && new Date(existing.claimedAt) < startOfToday) ||
            Boolean(existing?.updatedAt && new Date(existing.updatedAt) < startOfToday);

          const currentProgress = !existing || isFromPreviousDay ? 0 : existing.progress;
          const isVerified = currentProgress >= WATCH_ADS_DAILY_TARGET;
          const status = isVerified ? 'COMPLETED' : currentProgress > 0 ? 'IN_PROGRESS' : 'START';

          if (isVerified && existing?.status !== 'COMPLETED') {
            await tx.userMission.upsert({
              where: { userId_missionId: { userId, missionId } },
              create: {
                userId,
                missionId,
                status: 'COMPLETED',
                progress: WATCH_ADS_DAILY_TARGET,
                total: WATCH_ADS_DAILY_TARGET,
              },
              update: {
                status: 'COMPLETED',
                progress: WATCH_ADS_DAILY_TARGET,
                total: WATCH_ADS_DAILY_TARGET,
                ...(isFromPreviousDay ? { claimedAt: null } : {}),
              },
            });
          }

          return { verified: isVerified, missionProgress: currentProgress, newStatus: status } as const;
        });

        if ('errorMsg' in adResult && adResult.errorMsg) {
          sendError(res, adResult.errorMsg, adResult.errorStatus, adResult.errorCode);
          return;
        }

        sendSuccess(res, {
          verified: adResult.verified,
          mission: {
            id: mission.id,
            title: mission.title,
            description: mission.description,
            rewardPoops: Number(mission.rewardPoops),
            category: mission.category.toLowerCase(),
            icon: mission.icon,
            badge: mission.badge || undefined,
            status: adResult.newStatus.toLowerCase(),
            progress: adResult.missionProgress,
            total: WATCH_ADS_DAILY_TARGET,
          },
        });
        return;
      }

      let verified = false;
      let missionProgress = 0;
      let missionTotal = 1;

      let clearStaleClaimedAt = false;
      if (mission.verificationType === 'TELEGRAM_CHANNEL' || mission.verificationType === 'TELEGRAM_GROUP') {
        const targetChat = mission.channelId || '@SuperTomAnnouncements';
        verified = await MissionController.verifyTelegramChatMember(targetChat, telegramId);
        missionProgress = verified ? 1 : 0;
        missionTotal = 1;
      } else if (mission.verificationType === 'EXTERNAL_LINK') {
        // Link clicking verified upon callback
        verified = true;
        missionProgress = 1;
        missionTotal = 1;
      } else if (mission.verificationType === 'GAME_ACTION') {
        if (mission.id === 'm4_invite_3') {
          const startOfToday = getUtcDayStart(new Date());
          const existingInvite = await prisma.userMission.findUnique({
            where: { userId_missionId: { userId, missionId } },
          });
          if (
            existingInvite?.status === 'CLAIMED' &&
            existingInvite.claimedAt &&
            new Date(existingInvite.claimedAt) >= startOfToday
          ) {
            sendError(
              res,
              'Daily invite quest already claimed today. Come back after 00:00 UTC!',
              400,
              'MISSION_ALREADY_CLAIMED'
            );
            return;
          }
          clearStaleClaimedAt = Boolean(
            existingInvite?.claimedAt && new Date(existingInvite.claimedAt) < startOfToday
          );
          // Count ONLY legitimate active referrals who joined TODAY (resets daily at 00:00 UTC)
          const refereeCount = await prisma.referral.count({
            where: {
              referrerId: userId,
              status: { in: ['QUALIFIED', 'REWARDED'] },
              createdAt: { gte: startOfToday },
              referee: { accountStatus: 'ACTIVE', id: { not: userId } },
            },
          });
          missionProgress = Math.min(3, refereeCount);
          missionTotal = 3;
          verified = refereeCount >= 3;
        } else if (mission.id === 'm5_feed_5_biscuits') {
          const feedCount = await prisma.feedingEvent.count({
            where: { userId },
          });
          missionProgress = Math.min(5, feedCount);
          missionTotal = 5;
          verified = feedCount >= 5;
        } else if (mission.id === 'm6_reach_level_5') {
          const player = await prisma.user.findUnique({
            where: { id: userId },
            select: { level: true },
          });
          const lvl = player?.level ?? 1;
          missionProgress = Math.min(5, lvl);
          missionTotal = 5;
          verified = lvl >= 5;
        } else if (mission.id === CONNECT_WALLET_MISSION_ID) {
          const walletCount = await prisma.userWallet.count({
            where: { userId },
          });
          missionProgress = walletCount >= 1 ? 1 : 0;
          missionTotal = 1;
          verified = walletCount >= 1;
        }
      }

      const newStatus = verified ? 'COMPLETED' : missionProgress > 0 ? 'IN_PROGRESS' : 'START';

      await prisma.userMission.upsert({
        where: { userId_missionId: { userId, missionId } },
        create: {
          userId,
          missionId,
          status: newStatus,
          progress: missionProgress,
          total: missionTotal,
        },
        update: {
          status: newStatus,
          progress: missionProgress,
          total: missionTotal,
          ...(clearStaleClaimedAt ? { claimedAt: null } : {}),
        },
      });

      sendSuccess(res, {
        verified,
        mission: {
          id: mission.id,
          title: mission.title,
          description: mission.description,
          rewardPoops: Number(mission.rewardPoops),
          category: mission.category.toLowerCase(),
          icon: mission.icon,
          status: newStatus.toLowerCase(),
          progress: missionProgress,
          total: missionTotal,
        },
      });
    } catch {
      sendError(res, 'Verification failed', 500, 'VERIFICATION_ERROR');
    }
  }

  /**
   * POST /api/v1/missions/:id/claim
   * Credits quest bounty atomically and prevents duplicate claims.
   */
  public static async claimReward(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    const missionId = req.params.id;

    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const userMission = await tx.userMission.findUnique({
          where: { userId_missionId: { userId, missionId } },
          include: { mission: true },
        });

        if (!userMission) {
          throw new Error('Mission not started or not completed yet');
        }

        const now = new Date();
        const startOfToday = getUtcDayStart(now);
        const isDaily = userMission.mission.category === MissionCategory.DAILY;
        const isWatchAds = userMission.mission.id === WATCH_ADS_MISSION_ID;
        const isInviteDaily = userMission.mission.id === 'm4_invite_3';
        const claimedToday = userMission.claimedAt && new Date(userMission.claimedAt) >= startOfToday;
        const updatedBeforeToday = new Date(userMission.updatedAt) < startOfToday;

        if (userMission.status === 'CLAIMED' && (!isDaily || claimedToday)) {
          throw new Error('Mission reward has already been claimed');
        }

        if (isDaily && ((userMission.claimedAt && !claimedToday) || ((isWatchAds || isInviteDaily) && updatedBeforeToday))) {
          throw new Error('Daily mission reset at 00:00 UTC. Complete it today to claim.');
        }

        if (userMission.status !== 'COMPLETED') {
          throw new Error('Mission conditions not yet fulfilled');
        }

        if (isWatchAds && userMission.progress < WATCH_ADS_DAILY_TARGET) {
          throw new Error(`Watch all ${WATCH_ADS_DAILY_TARGET} ads today before claiming this reward`);
        }

        if (isInviteDaily && userMission.progress < 3) {
          throw new Error('Invite 3 friends today before claiming this daily reward');
        }

        // 1. Mark mission claimed
        await tx.userMission.update({
          where: { userId_missionId: { userId, missionId } },
          data: {
            status: 'CLAIMED',
            claimedAt: new Date(),
          },
        });

        // 2. Credit Poops via Ledger
        const reward = userMission.mission.rewardPoops;
        const dateSuffix = isDaily ? `_${startOfToday.toISOString().slice(0, 10)}` : '';
        const { balanceAfter } = await LedgerService.executeBalanceTransaction(tx, {
          userId,
          type: 'MISSION_REWARD',
          amount: reward,
          description: `Reward for completing quest: ${userMission.mission.title}`,
          idempotencyKey: `mission_${userId}_${missionId}${dateSuffix}`,
        });

        return {
          rewardPoops: Number(reward),
          newBalance: Number(balanceAfter),
        };
      });

      sendSuccess(res, result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Claim failed';
      sendError(res, msg, 400, 'MISSION_CLAIM_FAILED');
    }
  }

  /**
   * GET /api/v1/missions/promotions/status
   */
  public static async getPromotionStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      const eligibility = await PromotionService.getEligibility(userId);
      sendSuccess(res, eligibility);
    } catch {
      sendError(res, 'Failed to check promotion status', 500, 'PROMOTION_STATUS_ERROR');
    }
  }

  /**
   * POST /api/v1/missions/promotions/payment-intent
   */
  public static async createPromotionPaymentIntent(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const schema = z.object({
      currency: z.string().min(2).max(20).default('TON'),
      network: z.string().min(2).max(20).default('TON'),
    });
    const parse = schema.safeParse(req.body || {});
    if (!parse.success) {
      sendError(res, 'Invalid payment currency/network', 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    try {
      const intent = await PromotionService.createPaymentIntent(userId, parse.data.currency, parse.data.network);
      sendSuccess(res, intent);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create $1 promotion payment intent';
      sendError(res, msg, 400, 'PROMOTION_PAYMENT_ERROR');
    }
  }

  /**
   * POST /api/v1/missions/promotions
   * Publishes user's bot/channel promotion ONLY after verified $1.00 on-chain payment.
   */
  public static async publishPromotion(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const schema = z.object({
      title: z.string().trim().min(3, 'Title must be at least 3 characters').max(50, 'Title must be 50 characters or less'),
      description: z.string().trim().max(140, 'Description must be 140 characters or less').optional(),
      targetType: z.enum(['BOT', 'CHANNEL', 'GROUP', 'LINK']).default('CHANNEL'),
      url: z.string().trim().min(3, 'Please provide a valid bot or channel link'),
      depositId: z.string().optional(),
    });

    const parse = schema.safeParse(req.body);
    if (!parse.success) {
      const firstIssue = parse.error.issues[0]?.message || 'Invalid promotion details';
      sendError(res, firstIssue, 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    try {
      const created = await PromotionService.publishPromotion(userId, parse.data);
      sendSuccess(res, created, 201);
    } catch (err: unknown) {
      const statusCode = (err as any)?.statusCode || 400;
      const code = (err as any)?.code || 'PROMOTION_PUBLISH_FAILED';
      const msg = err instanceof Error ? err.message : 'Failed to publish promotion';
      sendError(res, msg, statusCode, code);
    }
  }
}

