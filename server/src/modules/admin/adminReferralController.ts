import { Response } from 'express';
import { prisma } from '../../config/database.js';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { AuthenticatedAdminRequest } from '../../middleware/adminAuth.js';
import { adminCache } from './adminCache.js';

export class AdminReferralController {
  /**
   * GET /api/v1/admin/referrals
   */
  public static async getReferralStats(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const bypassCache = req.query.refresh === 'true' || req.query.refresh === '1';
      const payload = await adminCache.getOrSet(
        'referrals:stats',
        15_000,
        async () => {
          const [referralAgg, topGroups, suspiciousAccounts] = await Promise.all([
            prisma.referral.aggregate({
              _count: { id: true },
              _sum: { rewardPoops: true, totalCommissionPoops: true },
            }),
            // Use indexed Referral(referrerId) groupBy instead of full User table subquery sort
            prisma.referral.groupBy({
              by: ['referrerId'],
              _count: { id: true },
              orderBy: { _count: { id: 'desc' } },
              take: 10,
            }),
            prisma.user.findMany({
              where: {
                accountStatus: { in: ['SUSPENDED', 'BANNED'] },
                referees: { some: {} },
              },
              take: 10,
              select: {
                id: true,
                telegramId: true,
                username: true,
                accountStatus: true,
                _count: { select: { referees: true } },
              },
            }),
          ]);

          const topIds = topGroups.map((g) => g.referrerId);
          const topUsers =
            topIds.length > 0
              ? await prisma.user.findMany({
                  where: { id: { in: topIds } },
                  select: {
                    id: true,
                    telegramId: true,
                    username: true,
                    firstName: true,
                    referralCode: true,
                    accountStatus: true,
                    poopsBalance: true,
                  },
                })
              : [];
          const userById = new Map(topUsers.map((u) => [u.id, u]));

          return {
            overview: {
              totalReferrals: referralAgg._count.id,
              totalRewardsDistributed: Number(referralAgg._sum.rewardPoops ?? 0n),
              totalCommissionsPaid: Number(referralAgg._sum.totalCommissionPoops ?? 0n),
            },
            topReferrers: topGroups
              .map((g) => {
                const u = userById.get(g.referrerId);
                if (!u) return null;
                return {
                  userId: u.id,
                  telegramId: u.telegramId.toString(),
                  username: u.username || u.firstName || 'Player',
                  referralCode: u.referralCode,
                  refereesCount: g._count.id,
                  balance: Number(u.poopsBalance),
                  status: u.accountStatus,
                };
              })
              .filter((row): row is NonNullable<typeof row> => row !== null),
            suspicious: suspiciousAccounts.map((s) => ({
              userId: s.id,
              telegramId: s.telegramId.toString(),
              username: s.username,
              status: s.accountStatus,
              refereesCount: s._count.referees,
            })),
          };
        },
        bypassCache
      );

      sendSuccess(res, payload);
    } catch {
      sendError(res, 'Failed to fetch referral statistics', 500, 'SERVER_ERROR');
    }
  }
}

