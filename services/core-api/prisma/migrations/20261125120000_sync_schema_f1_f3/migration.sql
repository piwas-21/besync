-- Sync migration history with schema.prisma (F1 prompts, F2 DatingMode, F3 voice, sync signals).
--
-- NOTES
-- 1. DATA LOSS (intentional): profiles.attraction_score_beauty,
--    attraction_score_career and attraction_score_overall are DROPPED. They
--    were removed from the schema and their values are not migrated.
-- 2. BASELINE for databases built with `prisma db push` (tables already match
--    the current schema): do NOT run this migration. Instead mark it applied:
--      prisma migrate resolve --applied 20261125120000_sync_schema_f1_f3
--    (the initial migration 20260121225730_initial_sprint1_schema must also
--    be marked applied if it was never recorded).
-- 3. ATOMIC: the whole script runs in one transaction; any failure rolls
--    everything back, leaving no half-applied state.
-- 4. DatingMode values are remapped, not cast (old -> new):
--      SOCIAL   -> CASUAL             (low-commitment, social/fun)
--      DATING   -> OPEN_TO_EITHER     (old default; matches the new default)
--      MARRIAGE -> LONG_TERM_PARTNER  (life-partner intent)

BEGIN;

-- CreateEnum
CREATE TYPE "PromptCategory" AS ENUM ('LIGHT_FUN', 'INTENTIONS', 'LIFESTYLE', 'VALUES_BELIEFS', 'SOUL_WINDOW');

-- AlterEnum
CREATE TYPE "DatingMode_new" AS ENUM ('LONG_TERM_PARTNER', 'LONG_TERM', 'OPEN_TO_EITHER', 'SHORT_TERM', 'CASUAL', 'FIGURING_OUT');
ALTER TABLE "profiles" ALTER COLUMN "dating_mode" DROP DEFAULT;
ALTER TABLE "profiles" ALTER COLUMN "dating_mode" TYPE "DatingMode_new" USING (
  CASE "dating_mode"::text
    WHEN 'SOCIAL' THEN 'CASUAL'
    WHEN 'DATING' THEN 'OPEN_TO_EITHER'
    WHEN 'MARRIAGE' THEN 'LONG_TERM_PARTNER'
  END
)::"DatingMode_new";
ALTER TYPE "DatingMode" RENAME TO "DatingMode_old";
ALTER TYPE "DatingMode_new" RENAME TO "DatingMode";
DROP TYPE "DatingMode_old";
ALTER TABLE "profiles" ALTER COLUMN "dating_mode" SET DEFAULT 'OPEN_TO_EITHER';

-- AlterTable
ALTER TABLE "profiles" DROP COLUMN "attraction_score_beauty",
DROP COLUMN "attraction_score_career",
DROP COLUMN "attraction_score_overall";

-- CreateTable
CREATE TABLE "prompts" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "text" VARCHAR(200) NOT NULL,
    "category" "PromptCategory" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profile_prompts" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "profile_id" UUID NOT NULL,
    "prompt_id" UUID NOT NULL,
    "answer" VARCHAR(300) NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "voice_url" TEXT,
    "voice_duration" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "profile_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_signals" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "from_user_id" UUID NOT NULL,
    "to_user_id" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "responded" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "sync_signals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "profile_prompts_profile_id_order_key" ON "profile_prompts"("profile_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "profile_prompts_profile_id_prompt_id_key" ON "profile_prompts"("profile_id", "prompt_id");

-- CreateIndex
CREATE INDEX "sync_signals_to_user_id_created_at_idx" ON "sync_signals"("to_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "sync_signals_from_user_id_to_user_id_key" ON "sync_signals"("from_user_id", "to_user_id");

-- AddForeignKey
ALTER TABLE "profile_prompts" ADD CONSTRAINT "profile_prompts_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_prompts" ADD CONSTRAINT "profile_prompts_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "prompts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_signals" ADD CONSTRAINT "sync_signals_from_user_id_fkey" FOREIGN KEY ("from_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_signals" ADD CONSTRAINT "sync_signals_to_user_id_fkey" FOREIGN KEY ("to_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


COMMIT;
