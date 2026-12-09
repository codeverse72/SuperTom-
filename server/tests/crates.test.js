import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DEFAULT_CRATES_SEED,
  MUSK_COIN_MIN_WITHDRAWAL,
  MUSK_COIN_REF_USD,
  MUSK_COIN_WITHDRAWAL_FEE_USDT,
  computeEconomicSustainabilityMetrics,
  evaluateDailyResetStatus,
  selectWeightedCrateReward,
  validateProbabilityDistribution,
} from '../dist/modules/crates/crateService.js';
import {
  WATCH_ADS_MISSION_ID,
  mapMissionToDto,
} from '../dist/modules/missions/missionController.js';

describe('Crates & Musk Coin System — Core Catalog & Probabilities', () => {
  test('All 6 crate tiers exist with exact pricing and reward pools summing to 100%', () => {
    assert.equal(DEFAULT_CRATES_SEED.length, 6);

    const byId = Object.fromEntries(DEFAULT_CRATES_SEED.map((c) => [c.id, c]));
    assert.equal(byId.daily_starter.priceUsdt, 0);
    assert.equal(byId.daily_starter.dailyResetHours, 24);
    assert.equal(byId.ad_master.priceUsdt, 0);
    assert.equal(byId.ad_master.requiredAdsCount, 17);
    assert.equal(byId.referral_champion.priceUsdt, 0);
    assert.equal(byId.referral_champion.requiredReferrals, 10);
    assert.equal(byId.titan_premium.priceUsdt, 2.0);
    assert.equal(byId.elite_premium.priceUsdt, 2.5);
    assert.equal(byId.legendary_premium.priceUsdt, 3.0);

    for (const crate of DEFAULT_CRATES_SEED) {
      const check = validateProbabilityDistribution(crate.rewardPools);
      assert.equal(check.valid, true, `${crate.id} probabilities invalid: ${check.error}`);
      assert.equal(check.totalPct, 100);
    }

    assert.equal(byId.daily_starter.rewardPools.find((r) => r.rewardType === 'MUSK_COIN').probabilityPct, 10);
    assert.equal(byId.ad_master.rewardPools.find((r) => r.rewardType === 'MUSK_COIN').probabilityPct, 15);
    assert.equal(byId.referral_champion.rewardPools.find((r) => r.rewardType === 'MUSK_COIN').probabilityPct, 20);
    assert.equal(byId.titan_premium.rewardPools.find((r) => r.rewardType === 'MUSK_COIN').probabilityPct, 75);
    assert.equal(byId.elite_premium.rewardPools.find((r) => r.rewardType === 'MUSK_COIN').probabilityPct, 83);
    assert.equal(byId.legendary_premium.rewardPools.find((r) => r.rewardType === 'MUSK_COIN').probabilityPct, 89);
  });

  test('Probability validator allows arbitrary sums (!= 100%, 0%, >100%) while rejecting negative entries', () => {
    const under100 = validateProbabilityDistribution([
      { rewardKey: 'a', probabilityPct: 50 },
      { rewardKey: 'b', probabilityPct: 25 },
    ]);
    assert.equal(under100.valid, true);
    assert.equal(under100.totalPct, 75);

    const over100 = validateProbabilityDistribution([
      { rewardKey: 'a', probabilityPct: 120 },
      { rewardKey: 'b', probabilityPct: 80 },
    ]);
    assert.equal(over100.valid, true);
    assert.equal(over100.totalPct, 200);

    const zeroPools = validateProbabilityDistribution([
      { rewardKey: 'a', probabilityPct: 0 },
      { rewardKey: 'b', probabilityPct: 0 },
    ]);
    assert.equal(zeroPools.valid, true);
    assert.equal(zeroPools.totalPct, 0);

    // CSPRNG still draws safely when probabilities sum != 100 or are all 0
    const drawnCustom = selectWeightedCrateReward([
      { rewardKey: 'only_a', probabilityPct: 25, isActive: true },
      { rewardKey: 'disabled_b', probabilityPct: 0, isActive: true },
    ]);
    assert.equal(drawnCustom.rewardKey, 'only_a');

    const drawnAllZero = selectWeightedCrateReward([
      { rewardKey: 'a', probabilityPct: 0, isActive: true },
      { rewardKey: 'b', probabilityPct: 0, isActive: true },
    ]);
    assert.ok(drawnAllZero.rewardKey === 'a' || drawnAllZero.rewardKey === 'b');

    assert.equal(
      validateProbabilityDistribution([
        { rewardKey: 'a', probabilityPct: 105 },
        { rewardKey: 'b', probabilityPct: -5 },
      ]).valid,
      false
    );
    assert.equal(
      validateProbabilityDistribution([
        { rewardKey: 'a', probabilityPct: 98.5 },
        { rewardKey: 'b', probabilityPct: 1.5 },
      ]).valid,
      true
    );
  });

  test('CSPRNG weighted reward selector honors empirical probabilities across 20,000 draws', () => {
    const titan = DEFAULT_CRATES_SEED.find((c) => c.id === 'titan_premium');
    const champ = DEFAULT_CRATES_SEED.find((c) => c.id === 'referral_champion');
    const TRIALS = 20_000;

    let titanMuskHits = 0;
    for (let i = 0; i < TRIALS; i++) {
      if (selectWeightedCrateReward(titan.rewardPools).rewardType === 'MUSK_COIN') {
        titanMuskHits++;
      }
    }
    const titanPct = (titanMuskHits / TRIALS) * 100;
    assert.ok(titanPct >= 73.0 && titanPct <= 77.0, `Expected ~75% Musk on Titan, got ${titanPct.toFixed(2)}%`);

    let champMuskHits = 0;
    for (let i = 0; i < TRIALS; i++) {
      if (selectWeightedCrateReward(champ.rewardPools).rewardType === 'MUSK_COIN') {
        champMuskHits++;
      }
    }
    const champPct = (champMuskHits / TRIALS) * 100;
    assert.ok(champPct >= 18.5 && champPct <= 21.5, `Expected ~20% Musk on Referral Champ, got ${champPct.toFixed(2)}%`);
  });

  test('Daily Starter Crate enforces 24h server-timestamp reset window', () => {
    const firstOpen = evaluateDailyResetStatus(null, 24, new Date('2026-12-09T10:00:00Z'));
    assert.equal(firstOpen.available, true);
    assert.equal(firstOpen.remainingMs, 0);

    const claimedAt = new Date('2026-12-09T10:00:00Z');
    const after12h = evaluateDailyResetStatus(claimedAt, 24, new Date('2026-12-09T22:00:00Z'));
    assert.equal(after12h.available, false);
    assert.equal(after12h.remainingMs, 12 * 3600 * 1000);

    const after24h = evaluateDailyResetStatus(claimedAt, 24, new Date('2026-12-10T10:00:00Z'));
    assert.equal(after24h.available, true);
    assert.equal(after24h.remainingMs, 0);
  });

  test('Economic sustainability check validates reserves, max exposure, and unit margins', () => {
    const lowReserve = computeEconomicSustainabilityMetrics({
      paidTiers: [
        { id: 'titan_premium', name: 'Titan Premium', priceUsdt: 2.0, muskProbPct: 1, expectedTomCoins: 1360, muskCoinRefUsd: 10 },
        { id: 'elite_premium', name: 'Elite Premium', priceUsdt: 2.5, muskProbPct: 2, expectedTomCoins: 3005, muskCoinRefUsd: 10 },
        { id: 'legendary_premium', name: 'Legendary Premium', priceUsdt: 3.0, muskProbPct: 2, expectedTomCoins: 2910, muskCoinRefUsd: 10 },
      ],
      reserveUsdt: 50,
      totalRevenueUsdt: 100,
      totalMuskDistributed: 10,
      totalMuskOutstanding: 8,
      totalMuskWithdrawnUsd: 20,
      pendingWithdrawalsUsd: 20,
      isGuaranteedRedemption: true,
    });

    assert.equal(lowReserve.maxExposureUsd, 100);
    assert.equal(lowReserve.reserveCoveragePct, 50);
    assert.equal(lowReserve.canHonorGuaranteedRedemption, false);
    assert.ok(lowReserve.warnings.length >= 1);

    const healthyReserve = computeEconomicSustainabilityMetrics({
      paidTiers: [
        { id: 'titan_premium', name: 'Titan Premium', priceUsdt: 2.0, muskProbPct: 1, expectedTomCoins: 1360, muskCoinRefUsd: 10 },
      ],
      reserveUsdt: 250,
      totalRevenueUsdt: 100,
      totalMuskDistributed: 5,
      totalMuskOutstanding: 5,
      totalMuskWithdrawnUsd: 0,
      pendingWithdrawalsUsd: 10,
      isGuaranteedRedemption: true,
    });
    assert.equal(healthyReserve.canHonorGuaranteedRedemption, true);
    assert.equal(healthyReserve.tierEconomics[0].isUnitPositive, true);
  });

  test('Musk Coin free withdrawal policy & controller/service security invariants', () => {
    assert.equal(MUSK_COIN_WITHDRAWAL_FEE_USDT, 0);
    assert.equal(MUSK_COIN_MIN_WITHDRAWAL, 1);
    assert.equal(MUSK_COIN_REF_USD, 10);

    const serviceSrc = fs.readFileSync(
      new URL('../src/modules/crates/crateService.ts', import.meta.url),
      'utf8'
    );
    assert.ok(serviceSrc.includes("accountStatus: 'ACTIVE'"), 'Must filter out non-active referral accounts');
    assert.ok(serviceSrc.includes('DepositVerificationService.verifyAndProcessDeposit'), 'Paid crates must verify via DepositVerificationService');
    assert.ok(serviceSrc.includes("status: 'PENDING'"), 'Musk withdrawals must enter PENDING manual admin review');
    assert.ok(!serviceSrc.includes("status: 'COMPLETED'") || serviceSrc.includes("action === 'COMPLETE'"), 'Never auto-complete withdrawals on request');
  });

  test('Daily reset applies to Invite Friends and Watch Ads quests & Crates (except Withdraw entitlement)', () => {
    const todayNow = new Date('2026-12-09T14:00:00Z');
    const yesterday = new Date('2026-12-08T20:00:00Z');

    // Invite 3 Friends claimed yesterday resets to 0/3 today even if lifetime referees >= 3
    const inviteReset = mapMissionToDto(
      {
        id: 'm4_invite_3',
        title: 'Invite 3 Friends',
        description: 'Daily invite',
        rewardPoops: 2500n,
        category: 'DAILY',
        icon: 'Users',
        badge: 'Daily',
        actionUrl: null,
        userMissions: [{ status: 'CLAIMED', progress: 3, total: 3, claimedAt: yesterday, updatedAt: yesterday }],
      },
      { refereesCount: 15, refereesCountToday: 0 },
      todayNow
    );
    assert.equal(inviteReset.status, 'start');
    assert.equal(inviteReset.progress, 0);
    assert.equal(inviteReset.total, 3);

    // Partial Invite progress from yesterday resets to today's daily count (e.g., 1 friend today)
    const invitePartialToday = mapMissionToDto(
      {
        id: 'm4_invite_3',
        title: 'Invite 3 Friends',
        description: 'Daily invite',
        rewardPoops: 2500n,
        category: 'DAILY',
        icon: 'Users',
        badge: 'Daily',
        actionUrl: null,
        userMissions: [{ status: 'IN_PROGRESS', progress: 2, total: 3, claimedAt: null, updatedAt: yesterday }],
      },
      { refereesCount: 15, refereesCountToday: 1 },
      todayNow
    );
    assert.equal(invitePartialToday.status, 'start');
    assert.equal(invitePartialToday.progress, 1);

    // Watch Ads partial progress from yesterday resets to today's count
    const adsReset = mapMissionToDto(
      {
        id: WATCH_ADS_MISSION_ID,
        title: 'Watch 17 Ads Daily',
        description: 'Daily ads',
        rewardPoops: 500n,
        category: 'DAILY',
        icon: 'Tv',
        badge: 'Daily Ads',
        actionUrl: null,
        userMissions: [{ status: 'IN_PROGRESS', progress: 9, total: 17, claimedAt: null, updatedAt: yesterday }],
      },
      { adsCompletedToday: 2 },
      todayNow
    );
    assert.equal(adsReset.status, 'start');
    assert.equal(adsReset.progress, 2);

    // Withdraw entitlement must still keep lifetime referral count check intact
    const entitlementSrc = fs.readFileSync(
      new URL('../src/modules/payouts/withdrawalEntitlementService.ts', import.meta.url),
      'utf8'
    );
    assert.ok(entitlementSrc.includes('referredById: userId'), 'Withdraw section must preserve lifetime referrals');
  });

  test('Automatic crate verification & manual withdrawal admin review invariants hold', () => {
    const verifySrc = fs.readFileSync(
      new URL('../src/modules/payouts/depositVerificationService.ts', import.meta.url),
      'utf8'
    );
    assert.ok(verifySrc.includes('linkedCratePurchases'), 'finalizeVerifiedDeposit must auto-unlock linked crates');
    assert.ok(verifySrc.includes("status: 'VERIFIED_READY'"), 'Crate unlock must transition to VERIFIED_READY');

    const monitorSrc = fs.readFileSync(
      new URL('../src/modules/payouts/autoDepositMonitor.ts', import.meta.url),
      'utf8'
    );
    assert.ok(monitorSrc.includes('(?:DEP|CRT)-(\\d+)-'), 'AutoDepositMonitor must match CRT- crate payment memos');
    assert.ok(monitorSrc.includes("['TRC20', 'Tron', 'TRON']"), 'AutoDepositMonitor must match Tron/TRC20 network aliases');

    const payoutCtrlSrc = fs.readFileSync(
      new URL('../src/modules/payouts/payoutController.ts', import.meta.url),
      'utf8'
    );
    assert.ok(payoutCtrlSrc.includes("status: 'PENDING'"), 'Standard withdrawals must start PENDING for admin review');

    const adminPayoutSrc = fs.readFileSync(
      new URL('../src/modules/admin/adminPayoutController.ts', import.meta.url),
      'utf8'
    );
    assert.ok(adminPayoutSrc.includes('approveWithdrawal'));
    assert.ok(adminPayoutSrc.includes('markProcessing'));
    assert.ok(adminPayoutSrc.includes('rejectWithdrawal'));
    assert.ok(adminPayoutSrc.includes('completeWithdrawal'));
  });
});
