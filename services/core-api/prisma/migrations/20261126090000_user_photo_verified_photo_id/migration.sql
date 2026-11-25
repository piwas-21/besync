-- Bind the selfie badge to the photo it was matched against.
--
-- Generated with `prisma migrate diff --from-schema-datamodel <before> --to-schema-datamodel <after> --script`
-- (no database needed), wrapped in a transaction.
--
-- NOTES
-- 1. Additive and nullable: no existing row changes and nothing is dropped.
-- 2. No backfill on purpose. "photo_verified" is only trusted while
--    "photo_verified_photo_id" equals the id of the user's current lead photo
--    (the primary, else the first by order). Rows that were verified before this
--    column existed have NULL here, so they read as NOT verified until the user
--    repeats the selfie check: we cannot know which photo they were matched with,
--    and guessing would re-create the hole this column closes.
-- 3. No foreign key: when the photo is deleted the id simply stops matching.
-- 4. Rollback: ALTER TABLE "users" DROP COLUMN "photo_verified_photo_id";

BEGIN;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "photo_verified_photo_id" UUID;

COMMIT;
