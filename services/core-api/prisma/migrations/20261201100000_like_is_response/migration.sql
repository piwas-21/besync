-- T-221: a like sent as a reply to a received like spends no daily pick
ALTER TABLE "likes" ADD COLUMN "is_response" BOOLEAN NOT NULL DEFAULT false;
