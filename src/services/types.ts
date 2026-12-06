/**
 * Backend Service Type Definitions
 * Ready for future REST / WebSocket API integration.
 */

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface UserSessionDto {
  userId: string;
  telegramId?: string;
  username: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  level: number;
  levelTitle: string;
  referralCode: string;
  friendsInvited?: number;
  referralEarnings?: number;
  totalMissionsDone?: number;
  totalBiscuitsFed?: number;
  createdAt: string;
  isNewUser?: boolean;
  initialState?: {
    balancePoops: number;
    mining?: {
      baseRatePerHour: number;
      boostRatePerHour: number;
      totalRatePerHour: number;
      unclaimedPoops: number;
      lastSettledAt: string;
      settledAmount?: number;
      completedHoursSettled?: number;
      newBalance?: number;
      msUntilNextHour?: number;
      nextAdditionAt?: string;
    } | null;
    spinState?: {
      currentMilestone: number;
      targetTimestamp: number;
      claimedMilestones: number[];
      cycleCount: number;
    } | null;
    inventory?: Record<string, number>;
    missions?: Array<{
      id: string;
      title: string;
      description: string;
      rewardPoops: number;
      category: 'daily' | 'social' | 'special';
      icon: string;
      badge?: string;
      actionUrl?: string;
      status: 'start' | 'in_progress' | 'verify' | 'completed' | 'claimed';
      progress: number;
      total: number;
    }>;
    biscuits?: Array<any>;
  };
}

export interface BalanceDto {
  balancePoops: number;
  usdtEquivalent: number;
  lockedPoops: number;
  lastUpdated: string;
}

export interface MiningRateDto {
  baseRatePerHour: number;
  boostRatePerHour: number;
  totalRatePerHour: number;
  unclaimedMiningPoops?: number;
  settledAmount?: number;
  completedHoursSettled?: number;
  newBalance?: number;
  lastCollectedAt: string;
  msUntilNextHour?: number;
  nextAdditionAt?: string;
}

export interface MissionDto {
  id: string;
  title: string;
  description: string;
  rewardPoops: number;
  category: 'daily' | 'social' | 'special' | 'promotions';
  icon: string;
  status: 'start' | 'in_progress' | 'verify' | 'completed' | 'claimed';
  progress: number;
  total: number;
  badge?: string;
  actionUrl?: string;
}

export type PromotionTargetType = 'BOT' | 'CHANNEL' | 'GROUP' | 'LINK';

export interface PromotionEligibilityDto {
  feeUsd: number;
  availableCredits: number;
  verifiedUnusedDeposits: Array<{
    id: string;
    amountUsdt: number;
    currency: string;
    network: string;
    txHash?: string;
    verifiedAt: number;
  }>;
  pendingDeposit: {
    id: string;
    amountUsdt: number;
    currency: string;
    network: string;
    depositAddress: string;
    paymentReference: string;
    expectedCryptoAmount: number;
    status: string;
    txHash?: string;
  } | null;
  myPromotions: Array<{
    missionId: string;
    targetType: PromotionTargetType;
    title: string;
    description: string;
    url: string;
    createdAt: string;
  }>;
}

export interface SpinStatusDto {
  currentMilestone: 1 | 2 | 3;
  nextUnlockTimestamp: number;
  canSpin: boolean;
  cycleCount: number;
  claimedMilestones: number[];
}

export interface SpinClaimResultDto {
  rewardId: string;
  label: string;
  rewardType: 'poops' | 'biscuit';
  amount?: number;
  biscuitId?: string;
  newBalancePoops: number;
  nextMilestone: 1 | 2 | 3;
  nextUnlockTimestamp: number;
}

export interface BiscuitInventoryDto {
  common: number;
  silver: number;
  gold: number;
  diamond: number;
  [key: string]: number;
}

export interface BiscuitProductDto {
  id: string;
  name: string;
  costPoops: number;
  productionBoostPerHour: number;
  currencyType: string;
  badge: string;
  color: string;
  borderColor: string;
  glowColor: string;
  description: string;
  isActive: boolean;
}

export interface PurchaseBiscuitRequest {
  biscuitId: string;
  quantity: number;
}

export interface PurchaseBiscuitResponse {
  biscuitId: string;
  quantityPurchased: number;
  totalCostPoops: number;
  newBalancePoops: number;
  newInventory: BiscuitInventoryDto;
  newProductionRate: number;
}

export interface WithdrawalRequestDto {
  walletAddress: string;
  amountPoops: number;
  network: string;
}

export interface TransactionDto {
  id: string;
  timestamp: number;
  amountPoops: number;
  amountUsdt: number;
  walletAddress: string;
  network: string;
  status: 'Pending' | 'Approved' | 'Processing' | 'Completed' | 'Rejected';
  txHash?: string;
  rejectionReason?: string;
}

export interface DepositRequestDto {
  amountUsdt: number;
  network: string;
  txHash: string;
  notes?: string;
}

export interface DepositDto {
  id: string;
  timestamp: number;
  amountUsdt: number;
  amountPoops: number;
  currency?: string;
  network: string;
  depositAddress?: string;
  paymentReference?: string;
  expectedCryptoAmount?: number;
  txHash?: string;
  status: 'Pending' | 'Confirmed' | 'Completed' | 'Rejected' | 'Confirming' | string;
  rawStatus?: string;
  notes?: string;
  confirmedAt?: number;
}

export interface CreateDepositIntentRequestDto {
  amountUsdt: number;
  currency: string;
  network: string;
  notes?: string;
}

export interface CreateDepositIntentResponseDto {
  id: string;
  telegramId: string;
  amountUsdt: number;
  amountPoops: number;
  currency: string;
  network: string;
  depositAddress: string;
  paymentReference: string;
  expectedCryptoAmount: number;
  cryptoPriceUsd?: number;
  rawUnits?: string;
  decimals?: number;
  tokenContract?: string | null;
  nanoTonAmount?: string;
  tonPriceUsd?: number;
  // Two-Wallet Protocol Links (Keeper & Trust Wallet)
  keeperSupported?: boolean;
  keeperReasonIfNotSupported?: string;
  keeperUniversalUrl?: string;
  keeperDeepLink?: string;
  trustWalletSupported?: boolean;
  trustWalletUrl?: string;

  tonkeeperUniversalUrl?: string;
  tonDeepLink?: string;
  webLauncherUrl?: string;
  eip681Uri?: string;
  tronUri?: string;
  solanaPayUri?: string;
  walletLinks?: {
    keeperSupported?: boolean;
    keeperReasonIfNotSupported?: string;
    keeperUniversalUrl?: string;
    keeperDeepLink?: string;
    trustWalletSupported?: boolean;
    trustWalletUrl?: string;
    tonkeeperUniversalUrl?: string;
    tonDeepLink?: string;
    webLauncherUrl?: string;
    telegramWalletUrl?: string;
    eip681Uri?: string;
    tronUri?: string;
    solanaPayUri?: string;
  };
  txHash?: string;
  minDeposit: number;
  status: string;
  expiresAt?: number;
  createdAt: number;
}

export interface CheckOnChainResponseDto {
  success: boolean;
  isCompleted: boolean;
  status: string;
  txHash?: string;
  newBalance?: number;
  message: string;
}

export interface DepositStatusResponseDto {
  id: string;
  status: string;
  amountUsdt: number;
  amountPoops: number;
  currency: string;
  network: string;
  depositAddress?: string;
  paymentReference?: string;
  txHash?: string;
  confirmedAt?: number;
  isCompleted: boolean;
}

export interface TreasuryWalletsResponseDto {
  wallets: Record<string, {
    currency: string;
    network: string;
    address: string;
    hint: string;
  }>;
  rate: {
    poopsPerUsdt: number;
    minWithdrawalPoops: number;
  };
}

export interface ReferralStatsDto {
  referralCode: string;
  friendsInvited: number;
  commissionEarnedPoops: number;
  commissionRatePercent: number;
}

export interface CampaignConfigDto {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  isActive: boolean;
  minDepositUsdt: number;
  maxDepositUsdt: number;
  cashbackPercent: number;
  dailyRewardPoops: number;
  minRewardDays: number;
  maxRewardDays: number;
  allowMultipleCashbacks: boolean;
  startDate: string;
  endDate: string | null;
}

export interface CampaignDailyRewardItemDto {
  id: string;
  dayIndex: number;
  rewardDate: string;
  rewardPoops: number;
  status: string;
  processedAt: number;
}

export interface UserCampaignParticipationDto {
  id: string;
  qualifyingDepositAmount: number;
  cashbackPoops: number;
  cashbackCreditedAt: number;
  totalRewardDays: number;
  daysClaimed: number;
  remainingDays: number;
  totalDailyPoopsCredited: number;
  nextRewardTimestamp: number;
  remainingTimeMs: number;
  rewardStartTimestamp: number;
  rewardEndTimestamp: number;
  status: string;
  dailyRewards: CampaignDailyRewardItemDto[];
}

export interface CampaignStatusResponseDto {
  campaign: CampaignConfigDto;
  isParticipating: boolean;
  participation: UserCampaignParticipationDto | null;
}

export interface AdWatchWithdrawalProgressDto {
  daysCompleted: number; // 0 to 5
  targetDays: number; // 5
  todayAdsWatched: number; // 0 to 12
  todayAdsTarget: number; // 12
  isTodayCompleted: boolean; // true if today >= 12
  canClaimReward: boolean; // true if daysCompleted >= 5
  totalQualifyingDays: number;
  claimedCycles: number;
}

export interface ReferralWithdrawalProgressDto {
  friendsInvited: number;
  targetFriends: number;
  canClaimReward: boolean;
  isClaimed: boolean;
  claimedAt?: string | null;
}

export interface WithdrawalEntitlementDto {
  canWithdraw: boolean;
  hasPass?: boolean;
  hasUnlimitedWithdrawals: boolean;
  remainingWithdrawals: number;
  totalDepositedUsd: number;
  requiredDepositTier1: number; // $1.00 for 3 withdrawals
  requiredDepositTier2: number; // $3.00 for unlimited withdrawals
  requiredReferrals?: number; // 5 friends required
  currentReferrals?: number;
  hasRequiredReferrals?: boolean;
  adWatchProgress?: AdWatchWithdrawalProgressDto;
  referralProgress?: ReferralWithdrawalProgressDto;
}
