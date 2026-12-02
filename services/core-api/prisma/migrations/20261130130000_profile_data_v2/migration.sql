-- CreateEnum
CREATE TYPE "CannabisHabit" AS ENUM ('NEVER', 'SOCIALLY', 'REGULARLY', 'TRYING_TO_QUIT');

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "cannabis" "CannabisHabit",
ADD COLUMN     "causes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "favorite_interest" VARCHAR(40),
ADD COLUMN     "values" TEXT[] DEFAULT ARRAY[]::TEXT[];

