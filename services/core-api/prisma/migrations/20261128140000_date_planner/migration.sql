-- T-071: date planner. New tables, a new enum and two nullable message columns; no row changes.
-- Generated with `prisma migrate diff` (not run against a live database).
-- Rollback: DROP TABLE "date_check_ins"; DROP TABLE "date_plans"; DROP TABLE "date_availability"; DROP TYPE "DatePlanState"; ALTER TABLE "messages" DROP COLUMN "system_ref", DROP COLUMN "system_reason";
-- CreateEnum
CREATE TYPE "DatePlanState" AS ENUM ('PROPOSED', 'CONFIRMED', 'DECLINED', 'CANCELLED');

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "system_reason" VARCHAR(30),
ADD COLUMN     "system_ref" UUID;

-- CreateTable
CREATE TABLE "date_availability" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "conversation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "date_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "date_plans" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "conversation_id" UUID NOT NULL,
    "proposer_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "time" VARCHAR(5) NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "place" VARCHAR(120) NOT NULL,
    "note" VARCHAR(300),
    "state" "DatePlanState" NOT NULL DEFAULT 'PROPOSED',
    "cancel_reason_key" VARCHAR(30),
    "cancelled_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "date_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "date_check_ins" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "plan_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "date_check_ins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "date_availability_date_idx" ON "date_availability"("date");

-- CreateIndex
CREATE UNIQUE INDEX "date_availability_conversation_id_user_id_date_key" ON "date_availability"("conversation_id", "user_id", "date");

-- CreateIndex
CREATE INDEX "date_plans_conversation_id_created_at_idx" ON "date_plans"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "date_plans_date_idx" ON "date_plans"("date");

-- CreateIndex
CREATE INDEX "date_check_ins_sent_at_at_idx" ON "date_check_ins"("sent_at", "at");

-- CreateIndex
CREATE UNIQUE INDEX "date_check_ins_plan_id_user_id_key" ON "date_check_ins"("plan_id", "user_id");

-- AddForeignKey
ALTER TABLE "date_availability" ADD CONSTRAINT "date_availability_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "date_availability" ADD CONSTRAINT "date_availability_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "date_plans" ADD CONSTRAINT "date_plans_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "date_plans" ADD CONSTRAINT "date_plans_proposer_id_fkey" FOREIGN KEY ("proposer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "date_check_ins" ADD CONSTRAINT "date_check_ins_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "date_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "date_check_ins" ADD CONSTRAINT "date_check_ins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

