import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DEFAULT_WORKSHOP_PRODUCTS,
  MEMBERSHIP_TIERS,
  WORKSHOP_CATEGORIES,
  WorkshopService,
  resolveMembershipTierMeta,
} from '../dist/modules/workshop/workshopService.js';
import { WorkshopAccountingService } from '../dist/modules/workshop/accountingService.js';
import { ALLOWED_ANALYTICS_EVENTS } from '../dist/modules/workshop/analyticsService.js';
import { TrustService } from '../dist/modules/trust/trustService.js';
import { DepositVerificationService } from '../dist/modules/payouts/depositVerificationService.js';
import { AdminIntelligenceController } from '../dist/modules/admin/adminIntelligenceController.js';
import { prisma } from '../dist/config/database.js';

describe("Tom's Royal Workshop & Trust Center — Production Verification Suite", () => {
  test('1. Catalog covers all 4 Workshop categories with real Telegram Stars (XTR) products', () => {
    assert.deepEqual(WORKSHOP_CATEGORIES, [
      'GOLDEN_BISCUITS',
      'ROYAL_TREASURES',
      'KING_TOM_UPGRADES',
      'ROYAL_MEMBERSHIP',
    ]);

    assert.ok(DEFAULT_WORKSHOP_PRODUCTS.length >= 6);
    for (const cat of WORKSHOP_CATEGORIES) {
      const catProducts = DEFAULT_WORKSHOP_PRODUCTS.filter((p) => p.category === cat);
      assert.ok(catProducts.length >= 1, `Missing default product for category ${cat}`);
    }

    for (const product of DEFAULT_WORKSHOP_PRODUCTS) {
      assert.ok(Number.isInteger(product.priceStars) && product.priceStars > 0);
      assert.ok(product.benefits.length >= 1);
      assert.ok(product.description.length >= 10);
    }
  });

  test('2. Analytics allowlist & A/B experiment configuration include every required funnel event', () => {
    const requiredEvents = [
      'WORKSHOP_OPENED',
      'PRODUCT_VIEWED',
      'PRODUCT_DETAILS_OPENED',
      'CHECKOUT_INITIATED',
      'PAYMENT_COMPLETED',
      'PAYMENT_FAILED',
      'MEMBERSHIP_PURCHASED',
      'MEMBERSHIP_RENEWED',
      'REFUND_REQUESTED',
      'DEPOSIT_PAGE_VISITED',
      'WALLET_OPENED',
      'DEPOSIT_VERIFIED',
      'TRUST_CENTER_VIEWED',
    ];
    for (const evt of requiredEvents) {
      assert.ok(ALLOWED_ANALYTICS_EVENTS.includes(evt), `Missing analytics event ${evt}`);
    }
  });

  test('3. End-to-end Stars Checkout -> pre_checkout -> Webhook Fulfillment -> Duplicate Protection -> Refund -> Membership Expiration', async (t) => {
    // Prevent ensureInitialized from running raw SQL DDL against offline DB
    WorkshopService.initialized = true;

    const now = new Date();
    const state = {
      users: new Map([
        [
          'user-1',
          {
            id: 'user-1',
            telegramId: 900112233n,
            username: 'kingtester',
            firstName: 'King',
            level: 3,
            accountStatus: 'ACTIVE',
            poopsBalance: 5000n,
            miningRatePerHour: 20n,
            totalBiscuitsFed: 0,
          },
        ],
      ]),
      products: new Map(
        DEFAULT_WORKSHOP_PRODUCTS.map((p) => [
          p.id,
          {
            ...p,
            cosmeticKey: p.cosmeticKey ?? null,
            membershipDurationDays: p.membershipDurationDays ?? null,
            benefitsJson: JSON.stringify(p.benefits),
            paymentCurrency: 'XTR',
            soldCount: 0,
            expiresAt: null,
            isActive: true,
          },
        ])
      ),
      orders: new Map(),
      ownerships: new Map(),
      memberships: new Map(),
      miningSettlements: new Map([
        [
          'user-1',
          {
            userId: 'user-1',
            baseRatePerHour: 10,
            boostRatePerHour: 10,
            totalRatePerHour: 20,
            unclaimedPoops: 0n,
            lastSettledAt: now,
          },
        ],
      ]),
      accountingEntries: new Map(),
      ledgerEntries: [],
      analyticsEvents: [],
    };

    const createTxProxy = () => ({
      workshopOrder: {
        findUnique: async ({ where }) => {
          if (where.id) {
            const ord = state.orders.get(where.id);
            if (!ord) return null;
            return {
              ...ord,
              product: state.products.get(ord.productId),
              user: state.users.get(ord.userId),
            };
          }
          if (where.idempotencyKey) {
            const ord = [...state.orders.values()].find((o) => o.idempotencyKey === where.idempotencyKey);
            return ord ? { ...ord, product: state.products.get(ord.productId) } : null;
          }
          if (where.invoicePayload) {
            const ord = [...state.orders.values()].find((o) => o.invoicePayload === where.invoicePayload) || null;
            if (!ord) return null;
            return {
              ...ord,
              product: state.products.get(ord.productId),
              user: state.users.get(ord.userId),
            };
          }
          if (where.telegramPaymentChargeId) {
            return [...state.orders.values()].find((o) => o.telegramPaymentChargeId === where.telegramPaymentChargeId) || null;
          }
          return null;
        },
        create: async ({ data }) => {
          const rec = {
            ...data,
            telegramPaymentChargeId: null,
            providerPaymentChargeId: null,
            failureReason: null,
            refundReason: null,
            refundedBy: null,
            fulfilledAt: null,
            refundedAt: null,
            receiptJson: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          state.orders.set(rec.id, rec);
          return { ...rec, product: state.products.get(rec.productId) };
        },
        updateMany: async ({ where, data }) => {
          const ord = state.orders.get(where.id);
          if (!ord) return { count: 0 };
          if (where.status?.in && !where.status.in.includes(ord.status)) return { count: 0 };
          if (typeof where.status === 'string' && ord.status !== where.status) return { count: 0 };
          Object.assign(ord, data, { updatedAt: new Date() });
          return { count: 1 };
        },
        update: async ({ where, data }) => {
          const ord = state.orders.get(where.id);
          Object.assign(ord, data, { updatedAt: new Date() });
          return ord;
        },
      },
      workshopProduct: {
        findUnique: async ({ where }) => state.products.get(where.id) || null,
        update: async ({ where, data }) => {
          const prod = state.products.get(where.id);
          if (data.soldCount?.increment) prod.soldCount += data.soldCount.increment;
          if (data.soldCount?.decrement) prod.soldCount = Math.max(0, prod.soldCount - data.soldCount.decrement);
          Object.assign(prod, Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'soldCount')));
          return prod;
        },
        updateMany: async ({ where, data }) => {
          const prod = state.products.get(where.id);
          if (!prod) return { count: 0 };
          if (where.soldCount?.gte && prod.soldCount < where.soldCount.gte) return { count: 0 };
          if (data.soldCount?.decrement) prod.soldCount = Math.max(0, prod.soldCount - data.soldCount.decrement);
          return { count: 1 };
        },
      },
      miningSettlement: {
        findUnique: async ({ where }) => state.miningSettlements.get(where.userId) || null,
        create: async ({ data }) => {
          state.miningSettlements.set(data.userId, { ...data });
          return data;
        },
        update: async ({ where, data }) => {
          const ms = state.miningSettlements.get(where.userId);
          if (!ms) return null;
          if (data.boostRatePerHour?.increment) ms.boostRatePerHour += data.boostRatePerHour.increment;
          else if (data.boostRatePerHour !== undefined) ms.boostRatePerHour = data.boostRatePerHour;
          if (data.totalRatePerHour?.increment) ms.totalRatePerHour += data.totalRatePerHour.increment;
          else if (data.totalRatePerHour !== undefined) ms.totalRatePerHour = data.totalRatePerHour;
          return ms;
        },
      },
      user: {
        findUnique: async ({ where }) => state.users.get(where.id) || null,
        update: async ({ where, data }) => {
          const u = state.users.get(where.id);
          if (data.poopsBalance !== undefined) u.poopsBalance = data.poopsBalance;
          if (data.miningRatePerHour?.increment !== undefined) u.miningRatePerHour += data.miningRatePerHour.increment;
          if (data.miningRatePerHour?.decrement !== undefined) {
            u.miningRatePerHour = Math.max(10n, u.miningRatePerHour - data.miningRatePerHour.decrement);
          }
          return u;
        },
      },
      ledgerEntry: {
        findFirst: async ({ where }) => {
          if (where?.idempotencyKey) {
            return state.ledgerEntries.find((l) => l.userId === where.userId && l.idempotencyKey === where.idempotencyKey) || null;
          }
          return null;
        },
        findUnique: async ({ where }) => {
          if (where?.idempotencyKey) {
            return state.ledgerEntries.find((l) => l.idempotencyKey === where.idempotencyKey) || null;
          }
          return null;
        },
        create: async ({ data }) => {
          state.ledgerEntries.push(data);
          return data;
        },
      },
      userWorkshopOwnership: {
        findUnique: async ({ where }) => {
          const key = `${where.userId_productId.userId}:${where.userId_productId.productId}`;
          return state.ownerships.get(key) || null;
        },
        upsert: async ({ where, create, update }) => {
          const key = `${where.userId_productId.userId}:${where.userId_productId.productId}`;
          const existing = state.ownerships.get(key);
          if (!existing) {
            const rec = { id: `own_${state.ownerships.size + 1}`, ...create };
            state.ownerships.set(key, rec);
            return rec;
          }
          if (update.quantityOwned?.increment) existing.quantityOwned += update.quantityOwned.increment;
          if (update.purchaseCount?.increment) existing.purchaseCount += update.purchaseCount.increment;
          if (update.unlockedPermanent !== undefined) existing.unlockedPermanent = update.unlockedPermanent;
          return existing;
        },
        update: async ({ where, data }) => {
          for (const rec of state.ownerships.values()) {
            if (rec.id === where.id) {
              Object.assign(rec, data);
              return rec;
            }
          }
          return null;
        },
      },
      royalMembership: {
        findUnique: async ({ where }) => state.memberships.get(where.userId) || null,
        upsert: async ({ where, create, update }) => {
          const existing = state.memberships.get(where.userId);
          if (!existing) {
            const rec = { id: `mem_${where.userId}`, ...create };
            state.memberships.set(where.userId, rec);
            return rec;
          }
          Object.assign(existing, {
            ...update,
            renewalCount: update.renewalCount?.increment
              ? existing.renewalCount + update.renewalCount.increment
              : existing.renewalCount,
          });
          return existing;
        },
        update: async ({ where, data }) => {
          const existing = state.memberships.get(where.userId);
          Object.assign(existing, data);
          return existing;
        },
        updateMany: async ({ where, data }) => {
          const existing = state.memberships.get(where.userId);
          if (!existing || (where.lastOrderId && existing.lastOrderId !== where.lastOrderId)) {
            return { count: 0 };
          }
          Object.assign(existing, data);
          return { count: 1 };
        },
      },
      workshopAccountingEntry: {
        findUnique: async ({ where }) => state.accountingEntries.get(where.idempotencyKey) || null,
        create: async ({ data }) => {
          state.accountingEntries.set(data.idempotencyKey, data);
          return data;
        },
      },
    });

    const txProxy = createTxProxy();
    const backups = [
      [prisma, '$transaction', prisma.$transaction],
      [prisma.workshopOrder, 'findUnique', prisma.workshopOrder.findUnique],
      [prisma.workshopOrder, 'create', prisma.workshopOrder.create],
      [prisma.workshopOrder, 'update', prisma.workshopOrder.update],
      [prisma.workshopProduct, 'findUnique', prisma.workshopProduct.findUnique],
      [prisma.user, 'findUnique', prisma.user.findUnique],
      [prisma.userWorkshopOwnership, 'findUnique', prisma.userWorkshopOwnership.findUnique],
      [prisma.royalMembership, 'findUnique', prisma.royalMembership.findUnique],
      [prisma.royalMembership, 'update', prisma.royalMembership.update],
      [prisma.analyticsEvent, 'create', prisma.analyticsEvent.create],
    ];
    prisma.$transaction = async (fn) => fn(txProxy);
    prisma.workshopOrder.findUnique = txProxy.workshopOrder.findUnique;
    prisma.workshopOrder.create = txProxy.workshopOrder.create;
    prisma.workshopOrder.update = txProxy.workshopOrder.update;
    prisma.workshopProduct.findUnique = txProxy.workshopProduct.findUnique;
    prisma.user.findUnique = txProxy.user.findUnique;
    prisma.userWorkshopOwnership.findUnique = txProxy.userWorkshopOwnership.findUnique;
    prisma.royalMembership.findUnique = txProxy.royalMembership.findUnique;
    prisma.royalMembership.update = txProxy.royalMembership.update;
    prisma.analyticsEvent.create = async ({ data }) => {
      state.analyticsEvents.push(data);
      return data;
    };

    try {

    // 4 & 5. Create official Telegram Stars order + verify idempotent retry
    let capturedInvoiceArgs = null;
    const fakeCreateInvoice = async (payload) => {
      capturedInvoiceArgs = payload;
      return `https://t.me/$mock_stars_${payload.payload}`;
    };

    const order1 = await WorkshopService.createStarsCheckoutOrder(
      { userId: 'user-1', productId: 'obsidian_pickaxe_upgrade', idempotencyKey: 'idem_pickaxe_1' },
      fakeCreateInvoice
    );
    assert.equal(order1.priceStars, 180);
    assert.equal(order1.paymentCurrency, 'XTR');
    assert.equal(order1.status, 'AWAITING_PAYMENT');
    assert.equal(capturedInvoiceArgs.currency, 'XTR');
    assert.deepEqual(capturedInvoiceArgs.prices, [{ label: 'Obsidian Pickaxe Rig', amount: 180 }]);

    // Idempotent duplicate order returns same record cleanly
    const order1Dup = await WorkshopService.createStarsCheckoutOrder(
      { userId: 'user-1', productId: 'obsidian_pickaxe_upgrade', idempotencyKey: 'idem_pickaxe_1' },
      fakeCreateInvoice
    );
    assert.equal(order1Dup.id, order1.id);

    // Pre-checkout validation rejects bad currency, wrong buyer, and tampered amount
    const badCurrency = await WorkshopService.validatePreCheckoutQuery({
      id: 'pcq_1',
      from: { id: 900112233 },
      currency: 'USD',
      total_amount: 180,
      invoice_payload: order1.invoicePayload,
    });
    assert.equal(badCurrency.ok, false);

    const badAmount = await WorkshopService.validatePreCheckoutQuery({
      id: 'pcq_2',
      from: { id: 900112233 },
      currency: 'XTR',
      total_amount: 1,
      invoice_payload: order1.invoicePayload,
    });
    assert.equal(badAmount.ok, false);

    const badUser = await WorkshopService.validatePreCheckoutQuery({
      id: 'pcq_3',
      from: { id: 12345 },
      currency: 'XTR',
      total_amount: 180,
      invoice_payload: order1.invoicePayload,
    });
    assert.equal(badUser.ok, false);

    const validPcq = await WorkshopService.validatePreCheckoutQuery({
      id: 'pcq_ok',
      from: { id: 900112233 },
      currency: 'XTR',
      total_amount: 180,
      invoice_payload: order1.invoicePayload,
    });
    assert.equal(validPcq.ok, true);

    // 6. Client 'paid' report does NOT fulfill goods — only moves to PROCESSING
    await WorkshopService.recordClientInvoiceStatus({
      userId: 'user-1',
      orderId: order1.id,
      invoiceStatus: 'paid',
    });
    assert.equal(state.orders.get(order1.id).status, 'PROCESSING');
    assert.equal(state.miningSettlements.get('user-1').totalRatePerHour, 20);

    // 7. Genuine Telegram `successful_payment` fulfills + permanent boost applies + duplicate charge blocked
    const ful1 = await WorkshopService.fulfillTelegramStarsPayment({
      telegramUserId: 900112233,
      currency: 'XTR',
      totalAmount: 180,
      invoicePayload: order1.invoicePayload,
      telegramPaymentChargeId: 'tg_charge_abc_180',
    });
    assert.equal(ful1.fulfilled, true);
    assert.equal(state.orders.get(order1.id).status, 'COMPLETED');
    assert.equal(state.miningSettlements.get('user-1').totalRatePerHour, 45); // 20 + 25 permanent upgrade

    const duplicateFul = await WorkshopService.fulfillTelegramStarsPayment({
      telegramUserId: 900112233,
      currency: 'XTR',
      totalAmount: 180,
      invoicePayload: order1.invoicePayload,
      telegramPaymentChargeId: 'tg_charge_abc_180',
    });
    assert.equal(duplicateFul.alreadyFulfilled, true);
    assert.equal(state.miningSettlements.get('user-1').totalRatePerHour, 45); // Never double credited

    // 8. Refund revokes upgrade & records STARS_REFUND_DEBIT
    const refunded = await WorkshopService.refundStarsOrder(
      {
        orderId: order1.id,
        reason: 'Customer support refund test',
        adminEmail: 'admin@supertom.test',
      },
      async () => ({ ok: true })
    );
    assert.equal(refunded.status, 'REFUNDED');
    assert.equal(state.miningSettlements.get('user-1').totalRatePerHour, 20); // Reverted cleanly
    assert.ok(state.accountingEntries.has(`acct_ws_refund_${order1.id}`));

    // 9 & 10. Membership activation, daily member perk, expiration & cancellation
    const memOrder = await WorkshopService.createStarsCheckoutOrder(
      { userId: 'user-1', productId: 'royal_membership_monthly', idempotencyKey: 'idem_mem_1' },
      fakeCreateInvoice
    );
    const memFul = await WorkshopService.fulfillTelegramStarsPayment({
      telegramUserId: 900112233,
      currency: 'XTR',
      totalAmount: 250,
      invoicePayload: memOrder.invoicePayload,
      telegramPaymentChargeId: 'tg_charge_mem_250',
    });
    assert.equal(memFul.fulfilled, true);
    const activeMem = await WorkshopService.getActiveMembershipForUser('user-1', now);
    assert.equal(activeMem.isActive, true);
    assert.equal(activeMem.status, 'ACTIVE');

    const perkRes = await WorkshopService.claimMemberDailyPerk('user-1');
    assert.equal(perkRes.bonusPoops, 300);
    await assert.rejects(() => WorkshopService.claimMemberDailyPerk('user-1'), /already been claimed/);

    // Simulate future time past expiresAt -> membership auto-transitions to EXPIRED
    const expiredMem = await WorkshopService.getActiveMembershipForUser(
      'user-1',
      new Date(Date.now() + 45 * 24 * 3600 * 1000)
    );
    assert.equal(expiredMem.isActive, false);
    assert.equal(expiredMem.status, 'EXPIRED');

    // Re-activate & test explicit cancellation
    state.memberships.get('user-1').status = 'ACTIVE';
    state.memberships.get('user-1').expiresAt = new Date(Date.now() + 15 * 24 * 3600 * 1000);
    const cancelledMem = await WorkshopService.cancelUserMembership('user-1');
    assert.equal(cancelledMem.status, 'CANCELLED');

    // 11. Segregated accounting idempotency & campaign liability safety check
    const mockBreakdown = t.mock.method(WorkshopAccountingService, 'getFinancialBreakdown', async () => ({
      realReceipts: {
        starsGrossXtr: 1000,
        starsRefundedXtr: 180,
        starsNetXtr: 820,
        completedStarsOrders: 5,
        refundedStarsOrders: 1,
        verifiedCryptoDepositsUsd: 100,
        verifiedDepositCount: 10,
      },
      liabilities: {
        pendingWithdrawalsCount: 2,
        pendingWithdrawalsUsd: 25,
        completedWithdrawalsCount: 1,
        completedWithdrawalsUsd: 10,
        outstandingInAppPoops: 40000,
        outstandingPoopsStatedUsd: 20,
        inAppRatePerUsdt: 2000,
        disclaimer: '2,000 Poops = 1 USDT stated rate',
      },
      buckets: [],
    }));
    const safeCampaign = await WorkshopAccountingService.evaluateCampaignLiabilitySafety(200_000n, 2000);
    assert.equal(safeCampaign.safeToActivate, true);
    const unsafeCampaign = await WorkshopAccountingService.evaluateCampaignLiabilitySafety(5_000_000n, 2000);
    assert.equal(unsafeCampaign.safeToActivate, false);
    assert.equal(mockBreakdown.mock.callCount(), 2);
    } finally {
      for (const [obj, key, orig] of backups) {
        obj[key] = orig;
      }
    }
  });

  test('4. Security, Telegram Compliance, Admin Authorization & Supabase RLS invariants', () => {
    const botSrc = fs.readFileSync(
      new URL('../src/modules/telegramBot/telegramBotController.ts', import.meta.url),
      'utf8'
    );
    assert.ok(botSrc.includes('pre_checkout_query'));
    assert.ok(botSrc.includes('answerPreCheckoutQuery'));
    assert.ok(botSrc.includes('successful_payment'));
    assert.ok(botSrc.includes('/paysupport'));

    const adminRouterSrc = fs.readFileSync(
      new URL('../src/modules/admin/adminRouter.ts', import.meta.url),
      'utf8'
    );
    assert.ok(adminRouterSrc.includes("'/workshop/overview'"));
    assert.ok(adminRouterSrc.includes("'/workshop/products'"));
    assert.ok(adminRouterSrc.includes("'/workshop/orders/:id/refund'"));
    assert.ok(adminRouterSrc.includes("requireAdminRole(['SUPER_ADMIN', 'ADMIN'])"));

    const trustSrc = fs.readFileSync(
      new URL('../src/modules/trust/trustService.ts', import.meta.url),
      'utf8'
    );
    assert.ok(trustSrc.includes("where: { status: 'COMPLETED' }"));
    assert.ok(trustSrc.includes('2,000 Poops = 1 USDT'));
    assert.ok(!trustSrc.includes('faker'));

    const rlsSql = fs.readFileSync(
      new URL('../prisma/migrations/workshop_trust_rls.sql', import.meta.url),
      'utf8'
    );
    for (const table of [
      'workshop_products',
      'workshop_orders',
      'user_workshop_ownerships',
      'royal_memberships',
      'workshop_accounting_entries',
      'analytics_events',
      'ab_experiments',
      'ab_assignments',
      'support_complaints',
    ]) {
      assert.ok(rlsSql.includes(`ENABLE ROW LEVEL SECURITY`) && rlsSql.includes(table), `Missing RLS for ${table}`);
    }

    assert.equal(typeof TrustService.getTrustOverview, 'function');
  });

  test('5. SuperTom 2.0 Membership 4 Tiers (BRONZE/SILVER/GOLD/DIAMOND) & Daily Perks', () => {
    for (const tierKey of ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND']) {
      assert.ok(MEMBERSHIP_TIERS[tierKey], `Missing MEMBERSHIP_TIERS.${tierKey}`);
      const product = DEFAULT_WORKSHOP_PRODUCTS.find((p) => p.membershipTier === tierKey);
      assert.ok(product, `Missing seeded product for membership tier ${tierKey}`);
      assert.equal(product.category, 'ROYAL_MEMBERSHIP');
      assert.equal(product.productType, 'MONTHLY_MEMBERSHIP');
      assert.ok(product.priceStars > 0);
    }

    assert.equal(resolveMembershipTierMeta('BRONZE', null).dailyBonusPoops, 100);
    assert.equal(resolveMembershipTierMeta('SILVER', null).dailyBonusPoops, 200);
    assert.equal(resolveMembershipTierMeta('GOLD', null).dailyBonusPoops, 300);
    assert.equal(resolveMembershipTierMeta('DIAMOND', null).dailyBonusPoops, 550);
    assert.equal(resolveMembershipTierMeta(null, 'royal_membership_diamond').tier, 'DIAMOND');
  });

  test('6. Deposit Reliability Audit — Multi-chain txHash validation, intent isolation & receiving address lookup', () => {
    // EVM (BEP20 / Base / ETH) expects 0x + 64 hex chars
    assert.equal(
      DepositVerificationService.validateTxHashFormat('BEP20', `0x${'a'.repeat(64)}`).valid,
      true
    );
    assert.equal(
      DepositVerificationService.validateTxHashFormat('BEP20', 'short_hash').valid,
      false
    );
    assert.equal(
      DepositVerificationService.validateTxHashFormat('BASE', `${'b'.repeat(64)}`).valid,
      false
    );

    // TRON (TRC20) expects 64 hex chars without 0x
    assert.equal(
      DepositVerificationService.validateTxHashFormat('TRC20', `${'1f'.repeat(32)}`).valid,
      true
    );
    assert.equal(
      DepositVerificationService.validateTxHashFormat('TRC20', `0x${'1f'.repeat(32)}`).valid,
      false
    );

    // TON accepts hex (64) or base64 hash (>=43)
    assert.equal(
      DepositVerificationService.validateTxHashFormat('TON', `${'c'.repeat(64)}`).valid,
      true
    );
    assert.equal(
      DepositVerificationService.validateTxHashFormat('TON', 'A'.repeat(44)).valid,
      true
    );

    // Solana accepts base58 signature
    assert.equal(
      DepositVerificationService.validateTxHashFormat('SOL', '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d').valid,
      true
    );

    // Source audit checks for fixed receiving address lookup and intent preservation
    const payoutCtrlSrc = fs.readFileSync(
      new URL('../src/modules/payouts/payoutController.ts', import.meta.url),
      'utf8'
    );
    assert.ok(payoutCtrlSrc.includes('TREASURY_TRON_ADDRESS'));
    assert.ok(payoutCtrlSrc.includes('canReuseExisting'));
    assert.ok(payoutCtrlSrc.includes('DepositVerificationService.validateTxHashFormat'));
  });

  test('7. Public Payout Verification Lookup returns exact record match or clean not-found', async () => {
    const origWdFind = prisma.withdrawal.findFirst;
    const origMuskFind = prisma.muskCoinWithdrawal.findFirst;

    try {
      prisma.withdrawal.findFirst = async ({ where }) => {
        const hit = where?.OR?.some((cond) => cond?.txHash?.equals === '0xverified123456' || cond?.id?.equals === 'wd_real_1');
        if (!hit) return null;
        return {
          id: 'wd_real_1',
          amountUsdt: 5.0,
          amountPoops: 10000n,
          network: 'TRC20',
          status: 'COMPLETED',
          txHash: '0xverified123456',
          rejectionReason: null,
          createdAt: new Date('2026-12-10T10:00:00Z'),
          reviewedAt: new Date('2026-12-10T10:30:00Z'),
          user: { username: 'alice_miner', firstName: 'Alice', telegramId: 12345n },
        };
      };
      prisma.muskCoinWithdrawal.findFirst = async () => null;

      const found = await TrustService.verifyPublicPayout('0xverified123456');
      assert.equal(found.found, true);
      assert.equal(found.status, 'COMPLETED');
      assert.equal(found.id, 'wd_real_1');
      assert.ok(found.explorerUrl);

      const missing = await TrustService.verifyPublicPayout('nonexistent_hash_999');
      assert.equal(missing.found, false);
    } finally {
      prisma.withdrawal.findFirst = origWdFind;
      prisma.muskCoinWithdrawal.findFirst = origMuskFind;
    }
  });

  test('8. Revenue Intelligence, User Journey Analytics & Admin Campaign endpoints registered cleanly', () => {
    assert.equal(typeof AdminIntelligenceController.getRevenueIntelligence, 'function');
    assert.equal(typeof AdminIntelligenceController.getUserJourney, 'function');

    const adminRouterSrc = fs.readFileSync(
      new URL('../src/modules/admin/adminRouter.ts', import.meta.url),
      'utf8'
    );
    assert.ok(adminRouterSrc.includes("'/intelligence/overview'"));
    assert.ok(adminRouterSrc.includes("'/users/:id/journey'"));
    assert.ok(adminRouterSrc.includes("adminRouter.post(\n  '/campaign'") || adminRouterSrc.includes("'/campaign'"));
  });
});
