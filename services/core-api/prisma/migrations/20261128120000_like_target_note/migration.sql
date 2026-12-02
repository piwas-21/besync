-- T-070: content-level likes. Nullable adds only; no row changes.
-- Generated with `prisma migrate diff` (not run against a live database).
-- Rollback: ALTER TABLE "likes" DROP COLUMN for each column below.
-- AlterTable
ALTER TABLE "likes" ADD COLUMN     "note" VARCHAR(300),
ADD COLUMN     "private_note" VARCHAR(300),
ADD COLUMN     "target_id" UUID,
ADD COLUMN     "target_type" VARCHAR(16);

