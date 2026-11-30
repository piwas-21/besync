-- AlterTable
ALTER TABLE "users" ADD COLUMN     "read_receipts" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "voice_duration_sec" INTEGER,
ADD COLUMN     "voice_key" VARCHAR(200);

-- CreateIndex
CREATE UNIQUE INDEX "messages_voice_key_key" ON "messages"("voice_key");

