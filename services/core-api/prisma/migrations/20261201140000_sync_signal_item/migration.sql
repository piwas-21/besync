-- AlterTable: T-214. The photo or prompt a Sync Signal was sent from (nullable, no FK, owner checked in code).
ALTER TABLE "sync_signals" ADD COLUMN     "target_id" UUID,
ADD COLUMN     "target_type" VARCHAR(16);
