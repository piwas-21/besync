-- T-114: profile details v1 (height, job, home city, lifestyle, languages, interests, looking for,
-- sensitive religion/politics with consent, star sign). Generated with `prisma migrate diff`.
-- Note: the two new ConsentType values are not used inside this migration (ADD VALUE rule).

-- CreateEnum
CREATE TYPE "EducationLevel" AS ENUM ('SECONDARY', 'VOCATIONAL', 'BACHELORS', 'MASTERS', 'PHD');

-- CreateEnum
CREATE TYPE "ExerciseHabit" AS ENUM ('ACTIVE', 'SOMETIMES', 'RARELY', 'NEVER');

-- CreateEnum
CREATE TYPE "DrinkingHabit" AS ENUM ('NEVER', 'RARELY', 'SOCIALLY', 'REGULARLY', 'SOBER');

-- CreateEnum
CREATE TYPE "SmokingHabit" AS ENUM ('NEVER', 'SOCIALLY', 'REGULARLY', 'TRYING_TO_QUIT');

-- CreateEnum
CREATE TYPE "KidsStatus" AS ENUM ('NONE', 'HAS_KIDS');

-- CreateEnum
CREATE TYPE "KidsPlan" AS ENUM ('WANTS', 'DOES_NOT_WANT', 'OPEN', 'NOT_SURE');

-- CreateEnum
CREATE TYPE "Religion" AS ENUM ('AGNOSTIC', 'ATHEIST', 'BUDDHIST', 'CHRISTIAN', 'HINDU', 'JEWISH', 'MUSLIM', 'SIKH', 'SPIRITUAL', 'OTHER', 'PREFER_NOT_TO_SAY');

-- CreateEnum
CREATE TYPE "Politics" AS ENUM ('LEFT', 'CENTRE_LEFT', 'CENTRE', 'CENTRE_RIGHT', 'RIGHT', 'APOLITICAL', 'OTHER', 'PREFER_NOT_TO_SAY');

-- CreateEnum
CREATE TYPE "StarSign" AS ENUM ('ARIES', 'TAURUS', 'GEMINI', 'CANCER', 'LEO', 'VIRGO', 'LIBRA', 'SCORPIO', 'SAGITTARIUS', 'CAPRICORN', 'AQUARIUS', 'PISCES');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ConsentType" ADD VALUE 'SENSITIVE_RELIGION';
ALTER TYPE "ConsentType" ADD VALUE 'SENSITIVE_POLITICS';

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "drinking" "DrinkingHabit",
ADD COLUMN     "education_level" "EducationLevel",
ADD COLUMN     "exercise" "ExerciseHabit",
ADD COLUMN     "height_cm" INTEGER,
ADD COLUMN     "home_city" VARCHAR(85),
ADD COLUMN     "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "job_title" VARCHAR(100),
ADD COLUMN     "kids_has" "KidsStatus",
ADD COLUMN     "kids_wants" "KidsPlan",
ADD COLUMN     "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "looking_for" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "politics" "Politics",
ADD COLUMN     "politics_visible" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "religion" "Religion",
ADD COLUMN     "religion_visible" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "smoking" "SmokingHabit",
ADD COLUMN     "star_sign" "StarSign";

