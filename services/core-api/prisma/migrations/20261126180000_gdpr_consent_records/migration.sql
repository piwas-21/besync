-- GDPR consent storage (T-017b): consent changes are persisted, not only logged.
--
-- Generated with `prisma migrate diff --from-schema-datamodel <before> --to-schema-datamodel <after> --script`
-- (no database needed) and wrapped in a transaction.
--
-- NOTES
-- 1. Purely additive: one enum, one new table, one index and one FK to users. No existing table or
--    row is touched, so it is safe to run against a live database. There is nothing to backfill:
--    earlier consent calls were only logged, never stored.
-- 2. consent_records is append-only history; the current state of a type is its newest row.
--    Rows go with the user (ON DELETE CASCADE) when the account is purged after the grace period.
-- 3. Rollback: DROP TABLE "consent_records"; DROP TYPE "ConsentType";

BEGIN;

-- CreateEnum
CREATE TYPE "ConsentType" AS ENUM ('PRIVACY_POLICY', 'TERMS_OF_SERVICE', 'DATA_PROCESSING', 'MARKETING_EMAILS');

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "type" "ConsentType" NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "consent_records_user_id_type_created_at_idx" ON "consent_records"("user_id", "type", "created_at");

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
