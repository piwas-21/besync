-- T-007 Part B: Premium via RevenueCat (non-renewing passes).
--
-- Data safety: the "subscriptions" table has no writer in the codebase before this
-- migration, so it is empty in every environment. The statements below are still safe
-- for existing rows: new NOT NULL columns are added with a temporary default / backfill
-- and the defaults are dropped afterwards. The only destructive change is dropping
-- "stripe_subscription_id" (unused anywhere in the code, Stripe is not used).

BEGIN;

-- CreateEnum
CREATE TYPE "SubscriptionStore" AS ENUM ('APP_STORE', 'PLAY_STORE');

-- CreateEnum
CREATE TYPE "SubscriptionEnvironment" AS ENUM ('SANDBOX', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'FROZEN', 'EXPIRED', 'REFUNDED');

-- AlterTable: add columns (NOT NULL ones get a temporary default for any legacy row)
ALTER TABLE "subscriptions" DROP COLUMN "stripe_subscription_id",
ADD COLUMN     "environment" "SubscriptionEnvironment" NOT NULL DEFAULT 'PRODUCTION',
ADD COLUMN     "product_id" VARCHAR(100) NOT NULL DEFAULT 'legacy',
ADD COLUMN     "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "store" "SubscriptionStore" NOT NULL DEFAULT 'APP_STORE',
ADD COLUMN     "store_transaction_id" VARCHAR(255),
ALTER COLUMN "amount" DROP NOT NULL;

-- Backfill (no-op on an empty table): unique placeholder transaction id per legacy row
UPDATE "subscriptions" SET "store_transaction_id" = 'legacy-' || "id"::text WHERE "store_transaction_id" IS NULL;

ALTER TABLE "subscriptions" ALTER COLUMN "store_transaction_id" SET NOT NULL;
ALTER TABLE "subscriptions" ALTER COLUMN "product_id" DROP DEFAULT;
ALTER TABLE "subscriptions" ALTER COLUMN "store" DROP DEFAULT;

-- CreateTable
CREATE TABLE "payment_webhook_events" (
    "id" VARCHAR(128) NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "app_user_id" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_store_transaction_id_key" ON "subscriptions"("store_transaction_id");

-- CreateIndex
CREATE INDEX "subscriptions_user_id_idx" ON "subscriptions"("user_id");

COMMIT;
