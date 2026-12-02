-- T-073: chat etiquette. Nullable adds only; no row changes.
-- Generated with `prisma migrate diff` (not run against a live database).
-- Rollback: ALTER TABLE "conversations" DROP COLUMN "quiet_reminder_sent_at"; ALTER TABLE "messages" DROP COLUMN "system_key";
-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "quiet_reminder_sent_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "system_key" VARCHAR(40);
