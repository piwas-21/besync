# Release notes: `develop` into `main`, December 2026

First promotion since `main` was set at `35eb2ed3` ("Sprint 3 Day 1 Mobile App Shell"). Sources: merged pull requests and [LEDGER](../tasks/LEDGER.md) since then; [PROGRESS](../../PROGRESS.md) has the phase status. The release pull request merges with a **merge commit** ([CONTRIBUTING](../CONTRIBUTING.md)). Its SonarQube Cloud check needs a `develop` branch analysis of the exact release head, so the `develop` branch window runs on that head before the pull request opens ([SONAR](../operations/SONAR.md#release-pull-requests)). The owner decides on the tag and the deploy.

## Main change areas

| Area | What changed | Tasks / PRs |
| --- | --- | --- |
| Safety | Report and block API, enforcement, moderation queue (report actions: suspend, ban), mobile report/block UI, blocked list | T-003, T-003b |
| Chat | Realtime chat thread, reconnect catch-up, Chats v2 (search, older chats), chat etiquette | T-004, T-066, T-121 |
| Profiles and discovery | Prompts, profile details and profile data v2, hidden fields, Discover card v3, content-level likes with a note, Likes tab, Filters v2/v3 (the Vault screen moved into Filters), profile pause | T-070, T-075, T-115, T-119, T-206, T-208, T-218, T-222, T-228 |
| Sync Signal and date planner | Sync Signal guards and UI, date planner v1 (availability and plans) | T-016, T-023, T-071 |
| Verification | Photo and selfie verification (AWS Rekognition, fails closed), phone verification (MessageBird) | T-005, T-009b, T-010 |
| Premium | RevenueCat non-renewing passes, server-side pause, webhook | T-007, T-014, T-043 |
| Push | Expo push for new match and new message, device tokens | T-006 |
| Auth and security | Short access tokens with rotating refresh tokens, revocation, login backoff, Google/Apple sign-in with nonce replay protection, Vault encryption with key rotation, production-safe defaults | T-015, T-017a, T-027, T-049 |
| GDPR | Consent records, deletion with re-authentication, purge job, complete export | T-017b |
| Multi-instance | Redis-backed rate limits, OTP and selfie state, socket rooms, cron lock | T-012, T-039 |
| Mobile UI | Design system, EN/NL i18n, onboarding v2, profile editor redesign, controls, accessibility | T-035, T-082, T-204, T-216, T-220 |
| Landing page | `apps/web/landing` fixes, file splits and Sonar clean-up | #40, #57 |
| Operations | Health endpoints, JSON logs, Sentry, Scaleway Terraform, Kubernetes manifests, manual deploy workflow, runbooks | T-008, T-031, T-033, T-038 |
| CI and quality | GitHub Actions CI, Security, Browser quality, CodeQL, SonarQube Cloud gate, the temporary public CI window, independent QA and review receipts, file-size ratchet, Sonar and Dependabot clean-up | T-002, #15, #39, #43, #48, #49..#52, #54..#59 |

## Database migrations

24 Prisma migrations are new since `main`. `prisma migrate deploy` applies them in this order:

1. `20261125120000_sync_schema_f1_f3`
2. `20261125140000_premium_revenuecat_subscriptions`
3. `20261126090000_user_photo_verified_photo_id`
4. `20261126120000_notifications_device_tokens`
5. `20261126150000_auth_sessions_social_identity`
6. `20261126180000_gdpr_consent_records`
7. `20261127090000_consent_analytics_type`
8. `20261127120000_device_tokens_last_seen_index`
9. `20261128090000_query_indexes`
10. `20261128120000_like_target_note`
11. `20261128130000_chat_etiquette`
12. `20261128140000_date_planner`
13. `20261129100000_profile_pause`
14. `20261129120000_profile_details`
15. `20261130100000_chat_v2`
16. `20261130110000_like_dismissed_at`
17. `20261130120000_user_timezone`
18. `20261130130000_profile_data_v2`
19. `20261130140000_report_action`
20. `20261201100000_like_is_response`
21. `20261201110000_profile_hidden_fields`
22. `20261201120000_discovery_filter_settings`
23. `20261201130000_vault_migrated_to_filters`
24. `20261201140000_sync_signal_item`

They have **never run against a live database** (staging or production). CI applies the full chain to an empty PostGIS 16 database in the `API smoke` job only, so no migration was tested against existing data.

## Environment variables

Names only. Values, defaults and which ones production requires are in [ENVIRONMENT](../ENVIRONMENT.md).

- **Removed:** `JWT_EXPIRES_IN`.
- **New in core-api:** `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `JWT_REFRESH_MAX_TTL`, `JWT_LOST_RESPONSE_WINDOW`, `TRUST_PROXY`, `CORS_ORIGINS`, `LOG_LEVEL`, `GIT_SHA`, `VAULT_ENCRYPTION_SECRET`, `VAULT_ENCRYPTION_SALT`, `VAULT_ENCRYPTION_SECRET_PREVIOUS`, `VAULT_ENCRYPTION_SALT_PREVIOUS`, `VAULT_ALLOW_LEGACY`, `AI_SERVICE_URL`, `AI_SERVICE_TIMEOUT`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_ID`, `APPLE_CLIENT_IDS`, `SOCIAL_NONCE_REQUIRED`, `ADMIN_USER_IDS`, `REVENUECAT_WEBHOOK_AUTH`, `REVENUECAT_SECRET_API_KEY`, `REVENUECAT_ALLOW_SANDBOX`, `MESSAGEBIRD_API_KEY`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `VERIFICATION_DEV_AUTO_APPROVE`, `EXPO_ACCESS_TOKEN`, `DEVICE_TOKEN_TTL_DAYS`, `ACCOUNT_PURGE_AFTER_DAYS`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`, `REDIS_COMMAND_TIMEOUT_MS`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE`, `MIN_SUPPORTED_APP_VERSION`, `MIN_SUPPORTED_APP_VERSION_IOS`, `MIN_SUPPORTED_APP_VERSION_ANDROID`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `EMAIL_DEV_TRANSPORT`, `DEV_DATABASE_URL`, `INTEGRATION_DATABASE_URL`, `INTEGRATION_REQUIRED`.
- **Mobile (`apps/mobile/.env.example` is new; `EXPO_PUBLIC_*` is inlined at build time and is not secret):** `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_IOS_APP_STORE_ID`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_SENTRY_ENVIRONMENT`, `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`, `EXPO_PUBLIC_SUPPORT_EMAIL`, `SENTRY_DISABLE_AUTO_UPLOAD`.
- **Infrastructure (`infrastructure/docker/.env.example`):** `JWT_EXPIRES_IN` removed. `POSTGRES_USER` and `POSTGRES_DB` renamed from `truematch` to `besync`. `POSTGRES_PASSWORD`, `NEO4J_PASSWORD` and `REDIS_PASSWORD` are now `change-me-*` placeholders, and `docker-compose.yml` refuses to start without them.

## Breaking changes

No version of BeSync has been deployed, so these only break a database or configuration built from `main`:

- **Boot:** `NODE_ENV` unset or anything except `development`/`test` runs as production. The API then refuses to start without `JWT_SECRET` (at least 32 bytes), `VAULT_ENCRYPTION_SECRET`, `DATABASE_URL` and `REDIS_URL`.
- **Tokens:** `JWT_EXPIRES_IN` is gone. Access tokens are short-lived with rotating refresh tokens, so clients must use the refresh flow.
- **Schema, destructive:** `profiles.attraction_score_beauty`, `attraction_score_career` and `attraction_score_overall` are dropped. `subscriptions.stripe_subscription_id` is dropped (Premium moved to RevenueCat). The `DatingMode` enum is replaced, mapping `SOCIAL` to `CASUAL`, `DATING` to `OPEN_TO_EITHER` and `MARRIAGE` to `LONG_TERM_PARTNER`.
- **Production entrypoint:** `dist/src/main.js` (T-033).
- **Mobile:** a mobile build from `main` does not match this API. Ship the mobile app from the same commit.

## Deploy and rollback

The deploy is manual and is the owner's decision. Production deploys only from `main` or a `v*` tag.

1. The one-time setup in [DEPLOY](../operations/DEPLOY.md) has **never been applied** (Terraform, External Secrets Operator, secrets, GitHub Environments, the tag ruleset, DNS and TLS). Read its "Verify before launch" section first.
2. Take an on-demand backup of the database before the first migration and check it is ready ([ROLLBACK](../operations/ROLLBACK.md#first-deploy-and-a-release-that-removes-schema)). The restore has not been rehearsed yet; do it on staging first.
3. GitHub Actions > **Deploy** > the tag or `main` > `staging` first, then `production`. The workflow runs the migration Job before the rollout and stops if it fails.
4. Recovery: this is the first deploy, so there is no previous revision to undo, and an image from the old `main` expects the columns and enum values these migrations drop. Do not use `rollout undo` or an image from before this release. Keep traffic off (`kubectl --namespace besync-<env> scale deployment/core-api --replicas=0`), then fix forward, or, if data is damaged, restore the pre-deploy backup and bring back what served it before. The steps, including a database built from the old `main`, are in [ROLLBACK](../operations/ROLLBACK.md#first-deploy-and-a-release-that-removes-schema). For a migration that fails part-way, follow [ROLLBACK](../operations/ROLLBACK.md#handling-a-bad-migration).

## Smoke test after a deploy

- [ ] `GET https://<api-host>/api/v1/health` returns 200.
- [ ] `GET https://<api-host>/api/v1/health/ready` returns 200; 503 means PostgreSQL or Redis is down.
- [ ] The migration Job log shows the migrations applied with none failed: the 24 above on a database built from `main`, or 25 on an empty one (`20260121225730_initial_sprint1_schema`, which is already on `main`, plus the 24).
- [ ] The RUNBOOK checks: a login and a chat WebSocket. `pnpm smoke:e2e` creates real accounts and a real report, so read [RUNBOOK](../operations/RUNBOOK.md) before you point it at production.
- [ ] Expo Go on a real iPhone and Android device with `EXPO_PUBLIC_API_URL` set to the API: sign up, verify email, onboard, edit the profile, and upload a photo.
- [ ] Two test accounts: Discover, a like with a note, a match, chat both ways with the app in the background, push for a new match and a new message.
- [ ] Report and block from a profile; the blocked user disappears from Discover and chat.
- [ ] Filters, profile pause and sign-out/sign-in (refresh token) work.
- [ ] Sentry receives a test event from the API and the app; the logs are JSON with request IDs.

jest-expo tests cover logic and screens, not a real device, so a device check stays partial until someone runs it.

## Proposed tag

**`v0.1.0`**, for the owner to decide. GitHub has no tags. A local tag `v0.1.0-sprint0` (2026-01-09, a Sprint 0 marker on `main`'s history) was never pushed, and it would match the `v*` deploy pattern if it were. This is the first release from `main`. It stays below 1.0 because nothing has been deployed and the closed beta has not started. The next minor (`v0.2.0`) would follow the first real deployment.
