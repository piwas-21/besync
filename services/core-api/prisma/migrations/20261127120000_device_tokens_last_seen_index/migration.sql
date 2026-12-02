-- T-024: index device_tokens.last_seen_at for the daily device-token cleanup job, which
-- filters on last_seen_at < cutoff. Additive and data-safe: no row changes.
-- Rollback: DROP INDEX "device_tokens_last_seen_at_idx";
BEGIN;

-- CreateIndex
CREATE INDEX "device_tokens_last_seen_at_idx" ON "device_tokens"("last_seen_at");

COMMIT;
