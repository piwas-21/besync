-- Auth hardening (T-015): session revocation, rotating refresh tokens, social identities.
--
-- Generated with `prisma migrate diff --from-schema-datamodel <before> --to-schema-datamodel <after> --script`
-- (no database needed), wrapped in a transaction, plus the email normalisation at the end.
--
-- NOTES
-- 1. Additive: three new users columns (token_version defaults to 0, the two *_sub columns are
--    NULL) and one new table. Nothing is dropped or rewritten except the email step below.
-- 2. No backfill of google_sub/apple_sub: existing social accounts get their sub stored the next
--    time they sign in with that provider (auto-link only when the account email is verified).
-- 3. Access tokens issued before this migration carry no `tv` claim and are rejected after
--    deploy: every signed-in client re-authenticates once.
-- 4. Emails are now trimmed + lower-cased at the API boundary, so existing rows are normalised
--    to match. A row is left untouched when its normalised form would collide with another
--    account (the unique index must not fail the migration).
-- 5. Rollback: DROP TABLE "refresh_tokens";
--    ALTER TABLE "users" DROP COLUMN "token_version", DROP COLUMN "google_sub", DROP COLUMN "apple_sub";
--    (the email normalisation is not reverted).

BEGIN;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "apple_sub" VARCHAR(255),
ADD COLUMN     "google_sub" VARCHAR(255),
ADD COLUMN     "token_version" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "family_id" UUID NOT NULL,
    "family_expires_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "replaced_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "users_google_sub_key" ON "users"("google_sub");

-- CreateIndex
CREATE UNIQUE INDEX "users_apple_sub_key" ON "users"("apple_sub");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Normalise existing emails (skip rows that would collide after lower-casing/trimming)
UPDATE "users" u
SET "email" = lower(btrim(u."email"))
WHERE u."email" <> lower(btrim(u."email"))
  AND NOT EXISTS (
    SELECT 1 FROM "users" o
    WHERE o."id" <> u."id" AND lower(btrim(o."email")) = lower(btrim(u."email"))
  );

COMMIT;
