-- CreateEnum
CREATE TYPE "ModerationAction" AS ENUM ('NONE', 'SUSPEND', 'BAN');

-- AlterTable
ALTER TABLE "reports" ADD COLUMN     "action" "ModerationAction";

