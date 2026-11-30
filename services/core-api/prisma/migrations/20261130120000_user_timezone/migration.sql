-- AlterTable
ALTER TABLE "users" ADD COLUMN     "timezone" VARCHAR(64),
ADD COLUMN     "timezone_updated_at" TIMESTAMP(3);

