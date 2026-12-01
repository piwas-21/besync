-- AlterEnum
ALTER TYPE "DrinkingHabit" ADD VALUE 'PREFER_NOT_TO_SAY';

-- AlterEnum
ALTER TYPE "SmokingHabit" ADD VALUE 'PREFER_NOT_TO_SAY';

-- AlterEnum
ALTER TYPE "CannabisHabit" ADD VALUE 'PREFER_NOT_TO_SAY';

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "hidden_fields" TEXT[] DEFAULT ARRAY['religion', 'politics', 'cannabis']::TEXT[];

-- Keep what people already chose: a religion or politics value they made visible stays visible.
UPDATE "profiles" SET "hidden_fields" = array_remove("hidden_fields", 'religion') WHERE "religion_visible" = true;
UPDATE "profiles" SET "hidden_fields" = array_remove("hidden_fields", 'politics') WHERE "politics_visible" = true;

-- Cannabis was a visible detail before this column: keep it visible for anyone who already set an answer.
UPDATE "profiles" SET "hidden_fields" = array_remove("hidden_fields", 'cannabis') WHERE "cannabis" IS NOT NULL;
