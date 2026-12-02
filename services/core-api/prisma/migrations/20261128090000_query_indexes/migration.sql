-- T-030: indexes for hot request-path and job queries. Additive and data-safe: no row changes.
-- Generated with `prisma migrate diff` (not run against a live database).
-- Rollback: DROP INDEX for each index created below.
BEGIN;

-- CreateIndex (account purge job: account_status = DELETED ORDER BY deleted_at)
CREATE INDEX "users_account_status_deleted_at_idx" ON "users"("account_status", "deleted_at");

-- CreateIndex (discovery feed: ORDER BY karma_score DESC, created_at DESC LIMIT n)
CREATE INDEX "profiles_karma_score_created_at_idx" ON "profiles"("karma_score" DESC, "created_at" DESC);

-- CreateIndex (photos of a profile in display order)
CREATE INDEX "photos_profile_id_order_idx" ON "photos"("profile_id", "order");

-- CreateIndex (matches WHERE user1_id = ? OR user2_id = ?)
CREATE INDEX "matches_user2_id_idx" ON "matches"("user2_id");

-- CreateIndex (blocks WHERE blocker_user_id = ? OR blocked_user_id = ?)
CREATE INDEX "blocks_blocked_user_id_idx" ON "blocks"("blocked_user_id");

-- CreateIndex (chat history: WHERE conversation_id = ? ORDER BY created_at DESC, id DESC)
CREATE INDEX "messages_conversation_id_created_at_id_idx" ON "messages"("conversation_id", "created_at", "id");

-- CreateIndex (discovery excludes reported users: WHERE reporter_id = ?)
CREATE INDEX "reports_reporter_id_idx" ON "reports"("reporter_id");

-- CreateIndex (moderation queue: WHERE status = ? ORDER BY created_at ASC)
CREATE INDEX "reports_status_created_at_idx" ON "reports"("status", "created_at");

COMMIT;
