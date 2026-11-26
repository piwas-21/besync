-- GDPR hardening (T-017b): stored consent, purge-started marker, password flag.
--
-- Generated with `prisma migrate diff --from-schema-datamodel <develop schema> --to-schema-datamodel <after> --script`
-- (no database needed) and wrapped in a transaction.
--
-- NOTES
-- 1. Additive and data-safe: one enum, one new table (+ index + FK), two new users columns.
--    No existing row is rewritten except by the column defaults below.
-- 2. consent_records is append-only history; the current state of a type is its newest row.
--    Rows go with the user (ON DELETE CASCADE) when the account is purged. Nothing to backfill:
--    earlier consent calls were only logged.
-- 3. users.purge_started_at (NULL): set by the purge job under the row lock when it starts erasing
--    a soft-deleted account. Once set, reactivation is refused.
-- 4. users.has_password (default true): false for social-only accounts, decides which proof account
--    deletion accepts (password XOR fresh social token). EXISTING rows get true, the safe choice
--    (they must prove with a password; a social-only user sets one through "Forgot password").
--    New social sign-ups set it to false, a password reset sets it to true.
-- 5. Rollback: DROP TABLE "consent_records"; DROP TYPE "ConsentType";
--    ALTER TABLE "users" DROP COLUMN "has_password", DROP COLUMN "purge_started_at";

BEGIN;

-- CreateEnum
CREATE TYPE "ConsentType" AS ENUM ('PRIVACY_POLICY', 'TERMS_OF_SERVICE', 'DATA_PROCESSING', 'MARKETING_EMAILS');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "has_password" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "purge_started_at" TIMESTAMP(3);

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
