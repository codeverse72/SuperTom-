-- =============================================================================
-- SuperTom: Tom's Royal Workshop + Trust & Transparency Center + Financial Ledger
-- Idempotent PostgreSQL / Supabase Migration + Row Level Security (RLS) Policies
-- =============================================================================

-- 1. Extend LedgerType enum safely
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'LedgerType' AND e.enumlabel = 'WORKSHOP_REWARD'
  ) THEN
    ALTER TYPE "LedgerType" ADD VALUE 'WORKSHOP_REWARD';
  END IF;
END
$$;

-- 2. Workshop Products
CREATE TABLE IF NOT EXISTS "workshop_products" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "imageUrl" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "productType" TEXT NOT NULL,
  "priceStars" INTEGER NOT NULL,
  "paymentCurrency" TEXT NOT NULL DEFAULT 'XTR',
  "benefitsJson" TEXT NOT NULL,
  "rewardPoops" BIGINT NOT NULL DEFAULT 0,
  "miningBoostPerHour" INTEGER NOT NULL DEFAULT 0,
  "cosmeticKey" TEXT,
  "membershipDurationDays" INTEGER,
  "membershipTier" TEXT,
  "purchaseLimitPerUser" INTEGER NOT NULL DEFAULT 0,
  "stockLimit" INTEGER NOT NULL DEFAULT 0,
  "soldCount" INTEGER NOT NULL DEFAULT 0,
  "minLevelRequired" INTEGER NOT NULL DEFAULT 1,
  "expiresAt" TIMESTAMP(3),
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "workshop_products_category_isActive_idx" ON "workshop_products"("category", "isActive");
CREATE INDEX IF NOT EXISTS "workshop_products_sortOrder_idx" ON "workshop_products"("sortOrder");

-- 3. Workshop Orders (Telegram Stars XTR Checkout & Lifecycle)
CREATE TABLE IF NOT EXISTS "workshop_orders" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "workshop_products"("id") ON DELETE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'AWAITING_PAYMENT',
  "priceStars" INTEGER NOT NULL,
  "paymentCurrency" TEXT NOT NULL DEFAULT 'XTR',
  "invoiceUrl" TEXT,
  "invoicePayload" TEXT NOT NULL UNIQUE,
  "telegramPaymentChargeId" TEXT UNIQUE,
  "providerPaymentChargeId" TEXT,
  "failureReason" TEXT,
  "refundReason" TEXT,
  "refundedBy" TEXT,
  "refundedAt" TIMESTAMP(3),
  "fulfilledAt" TIMESTAMP(3),
  "idempotencyKey" TEXT NOT NULL UNIQUE,
  "abExperimentId" TEXT,
  "abVariantKey" TEXT,
  "receiptJson" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "workshop_orders_userId_createdAt_idx" ON "workshop_orders"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "workshop_orders_status_createdAt_idx" ON "workshop_orders"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "workshop_orders_productId_idx" ON "workshop_orders"("productId");

-- 4. User Workshop Ownerships & Cosmetics / Upgrades
CREATE TABLE IF NOT EXISTS "user_workshop_ownerships" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "workshop_products"("id") ON DELETE CASCADE,
  "quantityOwned" INTEGER NOT NULL DEFAULT 0,
  "purchaseCount" INTEGER NOT NULL DEFAULT 0,
  "isEquipped" BOOLEAN NOT NULL DEFAULT false,
  "unlockedPermanent" BOOLEAN NOT NULL DEFAULT false,
  "lastPurchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_workshop_ownerships_userId_productId_key" UNIQUE ("userId", "productId")
);
CREATE INDEX IF NOT EXISTS "user_workshop_ownerships_userId_idx" ON "user_workshop_ownerships"("userId");

-- 5. Royal Membership Subscriptions
CREATE TABLE IF NOT EXISTS "royal_memberships" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL UNIQUE REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT,
  "tier" TEXT NOT NULL DEFAULT 'GOLD',
  "status" TEXT NOT NULL DEFAULT 'EXPIRED',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "cancelledAt" TIMESTAMP(3),
  "autoRenewNote" TEXT,
  "benefitsJson" TEXT NOT NULL,
  "badgeTitle" TEXT NOT NULL DEFAULT 'Royal Guild Member',
  "themeKey" TEXT NOT NULL DEFAULT 'royal_obsidian_gold',
  "lastOrderId" TEXT,
  "renewalCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "royal_memberships_status_expiresAt_idx" ON "royal_memberships"("status", "expiresAt");

-- 6. Segregated Financial Accounting Ledger
CREATE TABLE IF NOT EXISTS "workshop_accounting_entries" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "entryType" TEXT NOT NULL,
  "bucket" TEXT NOT NULL,
  "direction" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "amountDecimal" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "amountPoops" BIGINT NOT NULL DEFAULT 0,
  "referenceType" TEXT NOT NULL,
  "referenceId" TEXT NOT NULL,
  "userId" TEXT,
  "description" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL UNIQUE,
  "metadataJson" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "workshop_accounting_entries_bucket_createdAt_idx" ON "workshop_accounting_entries"("bucket", "createdAt");
CREATE INDEX IF NOT EXISTS "workshop_accounting_entries_userId_createdAt_idx" ON "workshop_accounting_entries"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "workshop_accounting_entries_entryType_createdAt_idx" ON "workshop_accounting_entries"("entryType", "createdAt");

-- 7. Analytics & Conversion Funnel Telemetry
CREATE TABLE IF NOT EXISTS "analytics_events" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "eventName" TEXT NOT NULL,
  "userId" TEXT,
  "sessionId" TEXT,
  "productId" TEXT,
  "experimentId" TEXT,
  "variantKey" TEXT,
  "metadataJson" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "analytics_events_eventName_createdAt_idx" ON "analytics_events"("eventName", "createdAt");
CREATE INDEX IF NOT EXISTS "analytics_events_userId_createdAt_idx" ON "analytics_events"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "analytics_events_experimentId_variantKey_idx" ON "analytics_events"("experimentId", "variantKey");

-- 8. Controlled A/B Experiments & Sticky Assignments
CREATE TABLE IF NOT EXISTS "ab_experiments" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "surface" TEXT NOT NULL,
  "variantsJson" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ab_experiments_isActive_idx" ON "ab_experiments"("isActive");

CREATE TABLE IF NOT EXISTS "ab_assignments" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "experimentId" TEXT NOT NULL REFERENCES "ab_experiments"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "variantKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ab_assignments_experimentId_userId_key" UNIQUE ("experimentId", "userId")
);
CREATE INDEX IF NOT EXISTS "ab_assignments_userId_idx" ON "ab_assignments"("userId");

-- 9. Support Complaints & Payment Troubleshooting Tickets
CREATE TABLE IF NOT EXISTS "support_complaints" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "category" TEXT NOT NULL,
  "orderId" TEXT,
  "depositId" TEXT,
  "subject" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "adminResponse" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "support_complaints_userId_createdAt_idx" ON "support_complaints"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "support_complaints_status_createdAt_idx" ON "support_complaints"("status", "createdAt");

-- =============================================================================
-- 10. SUPABASE ROW LEVEL SECURITY (RLS) HARDENING
-- Locks direct anon/authenticated PostgREST access while allowing backend
-- Prisma/service_role connections full server-authorized access.
-- =============================================================================
ALTER TABLE "workshop_products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workshop_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_workshop_ownerships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "royal_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workshop_accounting_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "analytics_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ab_experiments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ab_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "support_complaints" ENABLE ROW LEVEL SECURITY;

-- Public catalog & active experiments read-only if queried directly via Supabase client;
-- all financial orders, receipts, accounting, memberships & complaints blocked to anon/public.
DROP POLICY IF EXISTS "workshop_products_public_read" ON "workshop_products";
CREATE POLICY "workshop_products_public_read"
  ON "workshop_products" FOR SELECT
  TO anon, authenticated
  USING ("isActive" = true);

DROP POLICY IF EXISTS "service_role_full_workshop_products" ON "workshop_products";
CREATE POLICY "service_role_full_workshop_products"
  ON "workshop_products" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_full_workshop_orders" ON "workshop_orders";
CREATE POLICY "service_role_full_workshop_orders"
  ON "workshop_orders" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_full_workshop_ownerships" ON "user_workshop_ownerships";
CREATE POLICY "service_role_full_workshop_ownerships"
  ON "user_workshop_ownerships" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_full_royal_memberships" ON "royal_memberships";
CREATE POLICY "service_role_full_royal_memberships"
  ON "royal_memberships" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_full_accounting" ON "workshop_accounting_entries";
CREATE POLICY "service_role_full_accounting"
  ON "workshop_accounting_entries" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_full_analytics" ON "analytics_events";
CREATE POLICY "service_role_full_analytics"
  ON "analytics_events" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_full_ab_experiments" ON "ab_experiments";
CREATE POLICY "service_role_full_ab_experiments"
  ON "ab_experiments" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_full_ab_assignments" ON "ab_assignments";
CREATE POLICY "service_role_full_ab_assignments"
  ON "ab_assignments" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_full_support_complaints" ON "support_complaints";
CREATE POLICY "service_role_full_support_complaints"
  ON "support_complaints" FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

-- Idempotent forward-compatible column additions for existing SuperTom databases
ALTER TABLE "workshop_products" ADD COLUMN IF NOT EXISTS "membershipTier" TEXT;
ALTER TABLE "royal_memberships" ADD COLUMN IF NOT EXISTS "tier" TEXT NOT NULL DEFAULT 'GOLD';
ALTER TABLE "Campaign" ADD COLUMN IF NOT EXISTS "budgetUsd" DECIMAL(12, 2);
ALTER TABLE "Campaign" ADD COLUMN IF NOT EXISTS "targetAudience" TEXT DEFAULT 'ALL';
