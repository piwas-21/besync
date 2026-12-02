# Overnight run — 2026-11-25 → 2026-11-27

All work is on local `develop` since `3cf364e`. Nothing pushed. Details per task: `docs/tasks/LEDGER.md`.

## What landed (every task: checks green on the merged commit + independent reviewer APPROVED)

| Area | Tasks |
|---|---|
| Faz 0 cleanup | T-002 CI, alignment JWT guard, migration sync, mobile tsc |
| Safety | T-003 report/block/moderation backend, T-003b mobile UI, T-016 Sync Signal guards + public profile DTO |
| Chat | T-004 realtime thread, T-010 API gaps + verification integrity |
| Profile & verification | T-005 photo picker + verification UI, T-009b/T-024 photo concurrency |
| Premium | T-007 RevenueCat backend + mobile, T-014 entitlement ledger hardening |
| Push | T-006 Expo push, foreground-aware presence |
| Observability | T-008 Sentry (GDPR-safe), T-011 opt-in PostHog analytics |
| Security audit | T-015 auth/session (7 rounds), T-017a Vault, T-017b GDPR deletion/export/purge, T-019 prod config, T-021 follow-ups |
| Scale | T-012 Redis-backed state + Socket.IO Redis adapter |
| Quality | T-018 docs, T-020/T-022 mobile unit tests (0 → 125), lint warning cap |
| Mobile UX | T-023 Sync Signal UI, T-025 public profile screen, T-026 Google/Apple sign-in (env-gated) |
| Auth | T-027 multiple Google/Apple client ids accepted by the backend |

Final state: core-api 1668 tests, mobile 189 tests, typecheck/lint/env-check all green.

## Not verified (no Docker/DB/Redis/device on this machine)

- 8 Prisma migrations never applied to a real Postgres.
- Redis behaviour only against ioredis-mock (incl. Lua); no 2-instance smoke test.
- Mobile never run on a device: chat, photo upload, verification, IAP, push, analytics.

## Decisions you need to make

1. Confirm: RevenueCat + non-renewing passes `premium_1m` / `premium_3m` (T-007).
2. Confirm bundle id / package `app.besync.mobile` before creating store products.
3. Should the GDPR export show who liked you (`receivedLikes.fromUserId`)? Often a paid feature.
4. What should the Home tab be? (currently a stub)
5. Google sign-in on Android may need the native Google Sign-In library instead of the web-based flow (verify on a device); Google/Apple OAuth client ids must be created (see `docs/ENVIRONMENT.md`).

## Human setup before a closed beta

Real Postgres + apply migrations · Redis (`REDIS_URL`) · `eas init` + push credentials · Apple/Google products + RevenueCat project + webhook secret · Sentry DSN (EU) · PostHog key (EU) · SMTP · MessageBird · AWS Rekognition · R2 bucket + lifecycle rule for `staging/` · `TRUST_PROXY` and `CORS_ORIGINS` for the deployment · strong `JWT_SECRET` and `VAULT_ENCRYPTION_SECRET`. Full list: `docs/ENVIRONMENT.md`.
