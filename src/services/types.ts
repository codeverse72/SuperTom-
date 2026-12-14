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

export interface PaymentMethodDto {
  id: string;
  name: string;
  network: string;
  symbol: string;
  networkType: string;
  decimals: number;
  receivingAddress: string;
  tokenContract?: string | null;
  minDepositUsd: number;
  maxDepositUsd: number;
  currentPriceUsd: number;
  supportedWallets: string[];
  isAvailable: boolean;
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

// === Crates & Treasure Rewards System ===

export type CrateCategoryDto = 'FREE_DAILY' | 'AD_MISSION' | 'REFERRAL' | 'PAID_PREMIUM';
export type CrateThemeVariantDto =
  | 'wooden'
  | 'silver_blue'
  | 'royal_purple'
  | 'titan_gold'
  | 'diamond_royal'
  | 'legendary_obsidian';
export type CrateAvailabilityStatusDto =
  | 'AVAILABLE'
  | 'CLAIMED'
  | 'COMPLETE_MISSION'
  | 'INVITE_FRIENDS'
  | 'PURCHASE'
  | 'READY_TO_OPEN'
  | 'DISABLED';

export interface CrateRewardPoolDto {
  id: string;
  rewardKey: string;
  rewardType: 'TOM_COINS' | 'MUSK_COIN';
  label: string;
  amountPoops: number;
  amountMusk: number;
  probabilityPct: number;
  isRare: boolean;
}

export interface CrateTierDto {
  id: string;
  slug: string;
  name: string;
  tierOrder: number;
  category: CrateCategoryDto;
  description: string;
  themeVariant: CrateThemeVariantDto;
  priceUsdt: number;
  isActive: boolean;
  dailyResetHours: number;
  requiredAdsCount: number;
  requiredReferrals: number;
  muskCoinRefUsd: number;
  muskCoinProbabilityPct: number;
  status: CrateAvailabilityStatusDto;
  actionLabel: string;
  readyQty: number;
  totalOpened: number;
  nextUnlockAt: string | null;
  remainingMs: number;
  progressCurrent: number;
  progressTarget: number;
  rewards: CrateRewardPoolDto[];
}

export interface MuskBalanceDto {
  available: number;
  locked: number;
  lifetimeEarned: number;
  lifetimeWithdrawn: number;
  referenceUsdPerMusk: number;
  availableReferenceUsd: number;
  minWithdrawalMusk: number;
  feeUsdt: number;
  canRequestWithdrawal: boolean;
  isGuaranteedRedemption: boolean;
}

export interface CrateOverviewDto {
  serverTimestamp: string;
  freeWithdrawalBanner: string;
  popupEligible: boolean;
  muskBalance: MuskBalanceDto;
  stats: {
    totalOpened: number;
    totalTomCoinsWon: number;
    totalMuskCoinsWon: number;
    readyToOpenCount: number;
    adsCompletedToday: number;
    adsRequired: number;
    qualifyingReferrals: number;
  };
  crates: CrateTierDto[];
  recentOpenings: Array<{
    id: string;
    crateTypeId: string;
    crateName: string;
    themeVariant: string;
    rewardType: 'TOM_COINS' | 'MUSK_COIN';
    rewardLabel: string;
    amountPoops: number;
    amountMusk: number;
    probabilityUsed: number;
    transactionRef: string;
    createdAt: string;
  }>;
  recentPurchases: Array<{
    id: string;
    crateTypeId: string;
    crateName: string;
    depositId: string;
    priceUsdt: number;
    currency: string;
    network: string;
    txHash: string | null;
    status: string;
    verifiedAt: string | null;
    openedAt: string | null;
    createdAt: string;
  }>;
  muskWithdrawals: Array<{
    id: string;
    amountMusk: number;
    referenceUsd: number;
    feeUsdt: number;
    network: string;
    walletAddress: string;
    status: string;
    txHash: string | null;
    rejectionReason: string | null;
    transactionRef: string;
    createdAt: string;
  }>;
}

export interface CrateOpenResultDto {
  openingId: string;
  crateTypeId: string;
  crateName: string;
  themeVariant: string;
  rewardType: 'TOM_COINS' | 'MUSK_COIN';
  rewardLabel: string;
  amountPoops: number;
  amountMusk: number;
  muskCoinRefUsd: number;
  probabilityUsed: number;
  transactionRef: string;
  updatedTomBalance: number;
  updatedMuskBalance: number;
  createdAt: string;
}

export interface CratePurchaseIntentDto {
  purchaseId: string;
  depositId: string;
  crateTypeId: string;
  crateName: string;
  priceUsdt: number;
  currency: string;
  network: string;
  receivingAddress: string;
  paymentReference: string;
  expectedCryptoAmount: number;
  rawUnits: string;
  decimals: number;
  tokenContract?: string | null;
  requiredConfirmations: number;
  walletLinks: CreateDepositIntentResponseDto['walletLinks'];
}

export interface CratePurchaseVerifyResultDto {
  verified: boolean;
  status: string;
  purchaseId: string;
  crateTypeId: string;
  confirmations?: number;
  requiredConfirmations?: number;
  explorerUrl?: string;
  message: string;
}

// === Tom's Royal Workshop & Trust Center ===

export type WorkshopCategory =
  | 'GOLDEN_BISCUITS'
  | 'ROYAL_TREASURES'
  | 'KING_TOM_UPGRADES'
  | 'ROYAL_MEMBERSHIP';

export type WorkshopProductType =
  | 'CONSUMABLE'
  | 'PERMANENT_COSMETIC'
  | 'PERMANENT_UPGRADE'
  | 'PROGRESSION_ACCESS'
  | 'MONTHLY_MEMBERSHIP';

export type WorkshopOrderStatus =
  | 'AWAITING_PAYMENT'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'REFUNDED';

export interface WorkshopProductDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string;
  category: WorkshopCategory;
  productType: WorkshopProductType;
  priceStars: number;
  paymentCurrency: string;
  benefits: string[];
  rewardPoops: number;
  miningBoostPerHour: number;
  cosmeticKey: string | null;
  membershipDurationDays: number | null;
  purchaseLimitPerUser: number;
  stockLimit: number;
  soldCount: number;
  remainingStock: number | null;
  minLevelRequired: number;
  expiresAt: string | null;
  isActive: boolean;
  isAvailable: boolean;
  canPurchase: boolean;
  unavailableReason: string | null;
  ownership: {
    quantityOwned: number;
    purchaseCount: number;
    isEquipped: boolean;
    unlockedPermanent: boolean;
    lastPurchasedAt: string;
  } | null;
}

export interface RoyalMembershipDto {
  id: string;
  tier?: 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND';
  status: 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
  isActive: boolean;
  startedAt: string;
  expiresAt: string;
  cancelledAt: string | null;
  autoRenewNote: string;
  benefits: string[];
  badgeTitle: string;
  themeKey: string;
  dailyBonusPoops?: number;
  prioritySupport?: boolean;
  renewalCount: number;
  daysRemaining: number;
}

export interface WorkshopOrderDto {
  id: string;
  productId: string;
  productName: string;
  productImage: string;
  category: WorkshopCategory;
  status: WorkshopOrderStatus;
  priceStars: number;
  paymentCurrency: string;
  invoiceUrl: string | null;
  telegramPaymentChargeId: string | null;
  failureReason: string | null;
  refundReason: string | null;
  fulfilledAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  receipt: Record<string, unknown> | null;
}

export interface WorkshopOverviewDto {
  serverTimestamp: string;
  telegramStarsSupported: boolean;
  termsSummary: string;
  products: WorkshopProductDto[];
  membership: RoyalMembershipDto | null;
  canClaimMemberDailyPerk: boolean;
  orders: WorkshopOrderDto[];
  experiments: Array<{
    experimentId: string;
    experimentKey: string;
    variantKey: string;
    payload: Record<string, unknown>;
  }>;
}

export interface TrustOverviewDto {
  generatedAt: string;
  completedWithdrawals: Array<{
    id: string;
    assetType: 'USDT';
    player: string;
    amountUsdt: number;
    amountPoops: number;
    network: string;
    txHash: string | null;
    explorerUrl: string | null;
    completedAt: string;
  }>;
  pendingWithdrawals?: Array<{
    id: string;
    player: string;
    amountUsdt: number;
    network: string;
    status: string;
    createdAt: string;
  }>;
  failedWithdrawals?: Array<{
    id: string;
    player: string;
    amountUsdt: number;
    network: string;
    status: string;
    reason: string;
    reviewedAt: string;
  }>;
  completedMuskWithdrawals: Array<{
    id: string;
    assetType: 'MUSK';
    player: string;
    amountMusk: number;
    referenceUsd: number;
    feeUsdt: number;
    network: string;
    txHash: string | null;
    transactionRef: string;
    explorerUrl: string | null;
    completedAt: string;
  }>;
  processingStatus: {
    pendingCount: number;
    approvedCount: number;
    processingCount: number;
    completedCount: number;
    rejectedCount: number;
    avgProcessingMinutes: number | null;
  };
  paymentVerificationStats: {
    verifiedDepositsCount: number;
    pendingDepositsCount: number;
    failedDepositsCount: number;
    starsOrdersCompleted: number;
    starsOrdersRefunded: number;
  };
  rewardAccounting: {
    poopsPerUsdt: number;
    valuationNote: string;
    withdrawalRequirements: string[];
    rewardCalculation?: string[];
    depositInstructions?: string[];
  };
  support: {
    telegramUsername: string;
    telegramUrl: string;
  };
  faqs: Array<{ q: string; a: string }>;
  troubleshooting: string[];
  myActivity: {
    deposits: Array<{
      id: string;
      amountUsdt: number;
      currency: string;
      network: string;
      status: string;
      txHash: string | null;
      explorerUrl: string | null;
      confirmations: number;
      requiredConfirmations: number;
      failureReason: string | null;
      paymentReference: string | null;
      createdAt: string;
    }>;
    withdrawals: Array<{
      id: string;
      amountPoops: number;
      amountUsdt: number;
      network: string;
      walletAddress: string;
      status: string;
      txHash: string | null;
      rejectionReason: string | null;
      createdAt: string;
      reviewedAt: string | null;
    }>;
    orders: Array<{
      id: string;
      productName: string;
      priceStars: number;
      currency: string;
      status: WorkshopOrderStatus;
      telegramPaymentChargeId: string | null;
      failureReason: string | null;
      refundReason: string | null;
      createdAt: string;
    }>;
    complaints: Array<{
      id: string;
      category: string;
      subject: string;
      message: string;
      status: string;
      adminResponse: string | null;
      createdAt: string;
    }>;
  } | null;
}
