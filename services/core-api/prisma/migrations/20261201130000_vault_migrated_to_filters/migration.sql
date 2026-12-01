-- AlterTable: T-222. Marks a Vault whose values were copied into discovery_filter_settings.
-- The copy itself runs in the application (the values are encrypted there), never in SQL.
ALTER TABLE "vaults" ADD COLUMN "migrated_to_filters_at" TIMESTAMP(3);
