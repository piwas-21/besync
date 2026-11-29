-- T-075: free profile pause (hide me from new people)
-- AlterTable
ALTER TABLE "users" ADD COLUMN     "profile_paused_at" TIMESTAMP(3);
