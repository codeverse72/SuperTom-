import { Response } from 'express';
import { prisma } from '../../config/database.js';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { AuthenticatedAdminRequest } from '../../middleware/adminAuth.js';
import { adminCache } from './adminCache.js';

interface UserSummaryRow {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  bannedUsers: number;
  newUsersLast24h: number;
  poopsInCirculation: string | number | bigint;
}

interface DailySignupRow {
  day: string;
  count: number;
}

export class AdminDashboardController {
  /**
   * GET /api/v1/admin/dashboard/stats
   */
  public static async getStats(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const bypassCache = req.query.refresh === 'true' || req.query.refresh === '1';
      const payload = await adminCache.getOrSet(
        'dashboard:stats',
        15_000,
        async () => {
          const now = new Date();
          const twentyFourHoursAgo = new Date(now.getTime() - 24 * 3600 * 1000);
          const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

          const [
            userSummaryRows,
            dailySignupRows,
            totalMinedAgg,
            withdrawalGroups,
            confirmedDepositsAgg,
            totalMissions,
            completedMissions,
            referralAgg,
            recentWithdrawals,
            recentAuditLogs,
          ] = await Promise.all([
            prisma.$queryRaw<UserSummaryRow[]>`
              SELECT
                COUNT(*)::int AS "totalUsers",
                COUNT(*) FILTER (WHERE "accountStatus" = 'ACTIVE')::int AS "activeUsers",
                COUNT(*) FILTER (WHERE "accountStatus" = 'SUSPENDED')::int AS "suspendedUsers",
                COUNT(*) FILTER (WHERE "accountStatus" = 'BANNED')::int AS "bannedUsers",
                COUNT(*) FILTER (WHERE "createdAt" >= ${twentyFourHoursAgo})::int AS "newUsersLast24h",
                COALESCE(SUM("poopsBalance"), 0)::text AS "poopsInCirculation"
              FROM "User"
            `,
            prisma.$queryRaw<DailySignupRow[]>`
              SELECT
                TO_CHAR(DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
                COUNT(*)::int AS count
              FROM "User"
              WHERE "createdAt" >= ${sevenDaysAgo}
              GROUP BY 1
              ORDER BY 1 ASC
            `,
            prisma.ledgerEntry.aggregate({
              where: { type: 'MINING_SETTLEMENT' },
              _sum: { amount: true },
            }),
            prisma.withdrawal.groupBy({
              by: ['status'],
              where: { status: { in: ['PENDING', 'COMPLETED'] } },
              _count: { id: true },
              _sum: { amountUsdt: true, amountPoops: true },
            }),
            prisma.deposit.aggregate({
              where: { status: 'CONFIRMED' },
              _count: { id: true },
              _sum: { amountUsdt: true, amountPoops: true },
            }),
            prisma.mission.count(),
            prisma.userMission.count({ where: { status: 'CLAIMED' } }),
            prisma.referral.aggregate({
              _count: { id: true },
              _sum: { rewardPoops: true },
            }),
            prisma.withdrawal.findMany({
              take: 5,
              orderBy: { createdAt: 'desc' },
              include: {
                user: {
                  select: { telegramId: true, username: true, firstName: true },
                },
              },
            }),
            prisma.adminAuditLog.findMany({
              take: 5,
              orderBy: { createdAt: 'desc' },
              include: { admin: { select: { name: true, role: true } } },
            }),
          ]);

          const userSummary = userSummaryRows[0] || {
            totalUsers: 0,
            activeUsers: 0,
            suspendedUsers: 0,
            bannedUsers: 0,
            newUsersLast24h: 0,
            poopsInCirculation: '0',
          };

          const growthMap: Record<string, number> = {};
          for (let i = 6; i >= 0; i--) {
            const d = new Date(now.getTime() - i * 24 * 3600 * 1000);
            growthMap[d.toISOString().split('T')[0]] = 0;
          }
          for (const row of dailySignupRows) {
            if (growthMap[row.day] !== undefined) {
              growthMap[row.day] = Number(row.count) || 0;
            }
          }

          const pendingWithdrawalsAgg = withdrawalGroups.find((g) => g.status === 'PENDING');
          const completedWithdrawalsAgg = withdrawalGroups.find((g) => g.status === 'COMPLETED');

          return {
            users: {
              total: Number(userSummary.totalUsers) || 0,
              active: Number(userSummary.activeUsers) || 0,
              suspended: Number(userSummary.suspendedUsers) || 0,
              banned: Number(userSummary.bannedUsers) || 0,
              newLast24h: Number(userSummary.newUsersLast24h) || 0,
              growthChart: Object.entries(growthMap).map(([date, count]) => ({ date, count })),
            },
            economy: {
              poopsInCirculation: Number(userSummary.poopsInCirculation ?? 0),
              totalPoopsMined: Number(totalMinedAgg._sum.amount ?? 0n),
              usdtExchangeRate: 2000,
            },
            withdrawals: {
              pendingCount: pendingWithdrawalsAgg?._count.id ?? 0,
              pendingUsdt: Number(pendingWithdrawalsAgg?._sum.amountUsdt ?? 0),
              completedCount: completedWithdrawalsAgg?._count.id ?? 0,
              completedUsdt: Number(completedWithdrawalsAgg?._sum.amountUsdt ?? 0),
            },
            deposits: {
              confirmedCount: confirmedDepositsAgg._count.id,
              confirmedUsdt: Number(confirmedDepositsAgg._sum.amountUsdt ?? 0),
            },
            missions: {
              totalCatalog: totalMissions,
              totalCompleted: completedMissions,
            },
            referrals: {
              totalReferrals: referralAgg._count.id,
              totalBonusesDistributed: Number(referralAgg._sum.rewardPoops ?? 0n),
            },
            recentActivity: {
              withdrawals: recentWithdrawals.map((w) => ({
                id: w.id,
                username: w.user.username || w.user.firstName || w.user.telegramId.toString(),
                amountUsdt: Number(w.amountUsdt),
                status: w.status,
                createdAt: w.createdAt,
              })),
              auditLogs: recentAuditLogs.map((l) => ({
                id: l.id,
                adminName: l.admin.name,
                role: l.admin.role,
                action: l.action,
                targetEntity: l.targetEntity,
                createdAt: l.createdAt,
              })),
            },
          };
        },
        bypassCache
      );

      sendSuccess(res, payload);
    } catch {
      sendError(res, 'Failed to fetch dashboard statistics', 500, 'SERVER_ERROR');
    }
  }
}

