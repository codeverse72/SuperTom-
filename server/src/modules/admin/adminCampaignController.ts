import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { AuthenticatedAdminRequest, recordAuditLog } from '../../middleware/adminAuth.js';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { CampaignService } from '../campaign/campaignService.js';
import { WorkshopAccountingService } from '../workshop/accountingService.js';

const updateCampaignSchema = z.object({
  isActive: z.boolean().optional(),
  title: z.string().min(3).optional(),
  description: z.string().optional(),
  minDepositUsdt: z.number().min(1).max(100).optional(),
  maxDepositUsdt: z.number().min(1).max(500).optional(),
  cashbackPercent: z.number().min(1).max(100).optional(),
  dailyRewardPoops: z.number().int().min(100).max(100000).optional(),
  minRewardDays: z.number().int().min(1).max(30).optional(),
  maxRewardDays: z.number().int().min(1).max(60).optional(),
  allowMultipleCashbacks: z.boolean().optional(),
  budgetUsd: z.number().min(0).max(1_000_000).nullable().optional(),
  targetAudience: z.enum(['ALL', 'FIRST_TIME', 'REPEAT', 'LEVEL_3_PLUS']).optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  campaignId: z.string().optional(),
});

export class AdminCampaignController {
  /**
   * GET /api/v1/admin/campaign
   * Full campaign configuration, stats, and participant list for the Admin Panel
   */
  public static async getCampaignConfig(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const stats = await CampaignService.getAdminCampaignStats();
      sendSuccess(res, stats);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch admin campaign configuration';
      sendError(res, msg, 500, 'ADMIN_CAMPAIGN_ERROR');
    }
  }

  /**
   * PUT /api/v1/admin/campaign
   * Updates campaign rules with audit logging.
   * Per specification: Changing settings does not modify previously confirmed reward schedules!
   */
  public static async updateCampaignConfig(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parse = updateCampaignSchema.safeParse(req.body);
    if (!parse.success) {
      sendError(res, 'Validation error', 422, 'VALIDATION_ERROR', parse.error.format());
      return;
    }

    const campaign = parse.data.campaignId
      ? (await prisma.campaign.findUnique({ where: { id: parse.data.campaignId } })) ||
        (await CampaignService.getOrCreateDefaultCampaign())
      : await CampaignService.getOrCreateDefaultCampaign();

    // Financial liability & sustainability guard before activating a promotional reward campaign
    if (parse.data.isActive === true) {
      const dailyPoops = parse.data.dailyRewardPoops ?? Number(campaign.dailyRewardPoops);
      const maxDays = parse.data.maxRewardDays ?? campaign.maxRewardDays;
      const estimatedAddedPoops = BigInt(Math.max(0, dailyPoops * maxDays));
      const liabilityCheck = await WorkshopAccountingService.evaluateCampaignLiabilitySafety(estimatedAddedPoops);
      if (!liabilityCheck.safeToActivate) {
        sendError(
          res,
          `Campaign activation blocked by financial liability safeguard: pending withdrawals ($${liabilityCheck.pendingWithdrawalsUsd}) + additional campaign liability ($${liabilityCheck.additionalCampaignLiabilityUsd}) exceed verified reserve threshold ($${liabilityCheck.verifiedCryptoDepositsUsd} + $1,000 operational buffer).`,
          409,
          'LIABILITY_CAP_EXCEEDED',
          liabilityCheck
        );
        return;
      }
    }

    try {
      const updateData: any = {};
      if (parse.data.isActive !== undefined) updateData.isActive = parse.data.isActive;
      if (parse.data.title !== undefined) updateData.title = parse.data.title;
      if (parse.data.description !== undefined) updateData.description = parse.data.description;
      if (parse.data.minDepositUsdt !== undefined) updateData.minDepositUsdt = parse.data.minDepositUsdt;
      if (parse.data.maxDepositUsdt !== undefined) updateData.maxDepositUsdt = parse.data.maxDepositUsdt;
      if (parse.data.cashbackPercent !== undefined) updateData.cashbackPercent = parse.data.cashbackPercent;
      if (parse.data.dailyRewardPoops !== undefined) updateData.dailyRewardPoops = BigInt(parse.data.dailyRewardPoops);
      if (parse.data.minRewardDays !== undefined) updateData.minRewardDays = parse.data.minRewardDays;
      if (parse.data.maxRewardDays !== undefined) updateData.maxRewardDays = parse.data.maxRewardDays;
      if (parse.data.allowMultipleCashbacks !== undefined) updateData.allowMultipleCashbacks = parse.data.allowMultipleCashbacks;
      if (parse.data.budgetUsd !== undefined) updateData.budgetUsd = parse.data.budgetUsd;
      if (parse.data.targetAudience !== undefined) updateData.targetAudience = parse.data.targetAudience;
      if (parse.data.startDate) updateData.startDate = new Date(parse.data.startDate);
      if (parse.data.endDate !== undefined) {
        updateData.endDate = parse.data.endDate ? new Date(parse.data.endDate) : null;
      }

      const updated = await prisma.campaign.update({
        where: { id: campaign.id },
        data: updateData,
      });

      CampaignService.invalidateCache();

      await recordAuditLog({
        adminId,
        action: 'UPDATE_CAMPAIGN_CONFIG',
        targetEntity: 'Campaign',
        targetId: campaign.id,
        previousValue: campaign,
        newValue: updated,
        req,
      });

      sendSuccess(res, {
        message: 'Campaign configuration updated successfully',
        campaign: {
          id: updated.id,
          slug: updated.slug,
          title: updated.title,
          isActive: updated.isActive,
          minDepositUsdt: Number(updated.minDepositUsdt),
          maxDepositUsdt: Number(updated.maxDepositUsdt),
          cashbackPercent: Number(updated.cashbackPercent),
          dailyRewardPoops: Number(updated.dailyRewardPoops),
          minRewardDays: updated.minRewardDays,
          maxRewardDays: updated.maxRewardDays,
          allowMultipleCashbacks: updated.allowMultipleCashbacks,
          budgetUsd: (updated as any).budgetUsd ? Number((updated as any).budgetUsd) : null,
          targetAudience: (updated as any).targetAudience || 'ALL',
          startDate: updated.startDate.toISOString(),
          endDate: updated.endDate ? updated.endDate.toISOString() : null,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update campaign configuration';
      sendError(res, msg, 500, 'CAMPAIGN_UPDATE_ERROR');
    }
  }

  /**
   * POST /api/v1/admin/campaign
   * Create a new budgeted promotional campaign with explicit dates and eligibility.
   */
  public static async createCampaign(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parse = updateCampaignSchema.safeParse(req.body);
    if (!parse.success || !parse.data.title) {
      sendError(res, 'Campaign title and valid configuration are required', 422, 'VALIDATION_ERROR');
      return;
    }

    const slug = `${parse.data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')}_${Date.now().toString(36)}`;

    try {
      const created = await prisma.campaign.create({
        data: {
          slug,
          title: parse.data.title,
          description: parse.data.description || 'Promotional campaign',
          isActive: parse.data.isActive ?? true,
          minDepositUsdt: parse.data.minDepositUsdt ?? 5.0,
          maxDepositUsdt: parse.data.maxDepositUsdt ?? 10.0,
          cashbackPercent: parse.data.cashbackPercent ?? 30.0,
          dailyRewardPoops: BigInt(parse.data.dailyRewardPoops ?? 2000),
          minRewardDays: parse.data.minRewardDays ?? 5,
          maxRewardDays: parse.data.maxRewardDays ?? 13,
          allowMultipleCashbacks: parse.data.allowMultipleCashbacks ?? false,
          budgetUsd: parse.data.budgetUsd ?? null,
          targetAudience: parse.data.targetAudience ?? 'ALL',
          startDate: parse.data.startDate ? new Date(parse.data.startDate) : new Date(),
          endDate: parse.data.endDate ? new Date(parse.data.endDate) : null,
        },
      });

      await recordAuditLog({
        adminId,
        action: 'CREATE_CAMPAIGN',
        targetEntity: 'Campaign',
        targetId: created.id,
        newValue: { slug: created.slug, title: created.title, budgetUsd: parse.data.budgetUsd },
        req,
      });

      sendSuccess(res, {
        message: `Campaign "${created.title}" created successfully.`,
        campaign: {
          id: created.id,
          slug: created.slug,
          title: created.title,
          isActive: created.isActive,
          budgetUsd: created.budgetUsd ? Number(created.budgetUsd) : null,
          targetAudience: created.targetAudience || 'ALL',
          startDate: created.startDate.toISOString(),
          endDate: created.endDate ? created.endDate.toISOString() : null,
        },
      });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to create campaign', 400, 'CAMPAIGN_CREATE_ERROR');
    }
  }

  /**
   * POST /api/v1/admin/campaign/process-rewards
   * Manually trigger the daily reward processor to disburse due daily rewards
   */
  public static async triggerProcessDailyRewards(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      const result = await CampaignService.processScheduledDailyRewards();

      await recordAuditLog({
        adminId,
        action: 'TRIGGER_CAMPAIGN_DAILY_REWARDS',
        targetEntity: 'CampaignDailyReward',
        newValue: result,
        req,
      });

      sendSuccess(res, {
        message: `Processed ${result.processedCount} daily rewards (${result.totalPoopsAwarded.toLocaleString()} TomCoins credited).`,
        result,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to trigger daily reward processing';
      sendError(res, msg, 500, 'CAMPAIGN_PROCESS_ERROR');
    }
  }

  /**
   * GET /api/v1/admin/campaign/export
   * Exports full participant list
   */
  public static async exportParticipants(_req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const campaign = await CampaignService.getOrCreateDefaultCampaign();
      const participants = await prisma.userCampaignParticipation.findMany({
        where: { campaignId: campaign.id },
        include: {
          user: {
            select: {
              telegramId: true,
              username: true,
              firstName: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      sendSuccess(res, {
        campaignSlug: campaign.slug,
        exportedAt: new Date().toISOString(),
        count: participants.length,
        participants: participants.map((p) => ({
          participationId: p.id,
          userId: p.userId,
          telegramId: p.user?.telegramId?.toString(),
          username: p.user?.username,
          firstName: p.user?.firstName,
          qualifyingDepositAmount: Number(p.qualifyingDepositAmount),
          cashbackPoops: Number(p.cashbackPoops),
          totalRewardDays: p.totalRewardDays,
          daysClaimed: p.daysClaimed,
          totalDailyPoopsCredited: Number(p.totalDailyPoopsCredited),
          status: p.status,
          rewardStartAt: p.rewardStartAt.toISOString(),
          rewardEndAt: p.rewardEndAt.toISOString(),
          createdAt: p.createdAt.toISOString(),
        })),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to export participants';
      sendError(res, msg, 500, 'CAMPAIGN_EXPORT_ERROR');
    }
  }
}

