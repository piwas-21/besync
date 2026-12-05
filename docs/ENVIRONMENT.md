# Environment Variables

Every variable listed in `services/core-api/.env.example` and `apps/mobile/.env.example`. Copy those files to `.env` in the same folder and fill in real values. Never commit `.env`.

- **Required in production**: `yes` means the server or build fails or refuses the feature without it. `no` means the app still runs. Where the code only warns or does not enforce a rule yet, the note says so.
- **Safe default**: the value used when the variable is unset, or the value to use. Never put real secrets in docs or commits.

## Core API (`services/core-api`)

### Required at boot

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `NODE_ENV` | yes (`production`) | Anything other than exactly `development` or `test` (including unset or a typo) behaves as PRODUCTION: Swagger off, CSP on, CORS from `CORS_ORIGINS`, strict secret checks, no Ethereal mail, `DATABASE_URL` mandatory. The production Docker image sets `production`. | `development` locally |
| `JWT_SECRET` | yes | Signs access tokens. In production the app refuses to start if it is shorter than 32 bytes or a known placeholder (for example the `.env.example` value). | None. Generate 48 random bytes as hex. |
| `DATABASE_URL` | yes | PostgreSQL connection. Production-like startup fails with a clear error if it is unset. In development/test an unset value falls back to `DEV_DATABASE_URL`, else a localhost URL built from `POSTGRES_*`. | None |
| `DEV_DATABASE_URL` | no (ignored in production) | Development/test fallback connection string when `DATABASE_URL` is unset. | Unset |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | no (ignored in production) | Same names `infrastructure/docker/docker-compose.yml` uses; the compose stack has no built-in passwords and needs `POSTGRES_PASSWORD`, `NEO4J_PASSWORD` and `REDIS_PASSWORD` in `infrastructure/docker/.env` (copy `.env.example` there). Used to build the development fallback URL (localhost:5432). No password is built in. | user `besync`, db `besync`, no password |
| `VAULT_ENCRYPTION_SECRET` | yes | Derives the AES-256-GCM key for the retained, retired Vault rows (T-222: still read once to copy them into the filters and for the GDPR export, until a follow-up drops the table). Boot fails if unset or shorter than 32 characters. Production rejects placeholder values such as `CHANGE_ME`. | None. Generate 32 random bytes as hex. |
| `PORT` | no | HTTP port. | `3000` |

### PostgreSQL requirements (PostGIS)

`DATABASE_URL` must point at **PostgreSQL 16 with the `postgis` and `uuid-ossp` extensions available**. The first migration (`20260121225730_initial_sprint1_schema`) runs `CREATE EXTENSION IF NOT EXISTS "postgis"` and `"uuid-ossp"`, and the tables use `uuid_generate_v4()` as default id. A plain `postgres` image or a managed instance without PostGIS fails at that first migration.

- Local and CI: use the `postgis/postgis:16-3.5-alpine` image (`infrastructure/docker/docker-compose.yml` uses `postgis/postgis:16-3.4-alpine`; both work). `docker run -e POSTGRES_USER=... -e POSTGRES_PASSWORD=... -e POSTGRES_DB=besync -p 55432:5432 postgis/postgis:16-3.5-alpine`.
- Managed Postgres (RDS, Cloud SQL, Supabase, Neon and similar): enable PostGIS for the database first, or make sure the role that runs `prisma migrate deploy` is allowed to `CREATE EXTENSION postgis` (normally a superuser or an admin role). `CREATE EXTENSION IF NOT EXISTS` is a no-op when the extension already exists, so pre-creating both extensions as an admin and then migrating with a normal role works too.
- Check an existing database: `SELECT extname, extversion FROM pg_extension;` must list `postgis` and `uuid-ossp`.
- Verified in T-029: the `migrate` image applied all 10 migrations to an empty PostGIS 16-3.5 database (35 public tables, same as the long-lived dev database), and a second run reported "No pending migrations to apply". Results: `docs/tasks/T-029.results.md`.

### Authentication and JWT

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `JWT_ACCESS_TTL` | no | Access token lifetime (`90s`, `15m`, `12h`, `30d` or plain seconds). Replaces the removed `JWT_EXPIRES_IN`. | `15m` |
| `JWT_REFRESH_TTL` | no | Lifetime of one rotating opaque refresh token (`POST /auth/refresh`). | `30d` |
| `JWT_REFRESH_MAX_TTL` | no | Absolute session lifetime counted from login; the user signs in again after it however often the token rotates. | `90d` |
| `JWT_LOST_RESPONSE_WINDOW` | no | How long the previous refresh token may be retried after a rotation whose answer never reached the client (only while its successor is unused). Maximum `7d` and never above `JWT_REFRESH_TTL`, otherwise the app does not start. | `24h` (or `JWT_REFRESH_TTL` if shorter) |
| `TRUST_PROXY` | yes behind a proxy / load balancer | Which `X-Forwarded-For` hops to trust, so per-IP rate limiting and login lockout see the real client IP. `false`, `true`, a hop count (`1`) or comma-separated proxy addresses/CIDRs. A hop count is only safe when the app cannot be reached except through the proxy (a direct client could otherwise spoof `X-Forwarded-For`); prefer the CIDR-list form. A production start with it unset or false logs a warning. | `false` (socket address) |
| `CORS_ORIGINS` | yes (if the web client is not `https://besync.app`) | Comma-separated browser origins allowed for REST and the chat WebSocket in production. Development always allows the localhost web builds (`localhost` ports 3001, 8081, 8082, 19006) and additionally the origins listed here (for example a LAN address); native apps send no Origin header, so an Android emulator needs no entry. | `https://besync.app` |
| `GOOGLE_CLIENT_IDS` | no (yes if Google login is offered) | Comma-separated allowed audiences for Google ID tokens (iOS, Android, web client ids). `aud`, and `azp` when present, must be in the list. Entries are trimmed, empties ignored, duplicates removed. Empty or unset (with no legacy value) means Google login returns "not configured" and a warning is logged at startup. | Unset |
| `GOOGLE_CLIENT_ID` | no (legacy) | Legacy single audience; merged into `GOOGLE_CLIENT_IDS`. | Unset |
| `APPLE_CLIENT_IDS` | no (yes if Apple login is offered) | Comma-separated allowed audiences for Apple identity tokens (bundle id for native, services id for web). Same parsing as above. Empty or unset (with no legacy value) means Apple login returns "not configured". | Unset |
| `APPLE_CLIENT_ID` | no (legacy) | Legacy single audience; merged into `APPLE_CLIENT_IDS`. | Unset |
| `SOCIAL_NONCE_REQUIRED` | no | Replay protection for Google/Apple ID tokens. Every token is single-use whatever this is set to. `true` also refuses a token that carries no valid server-issued nonce (`POST /auth/social/nonce`, sent back as `nonce`) with 401 `SOCIAL_NONCE_REQUIRED`. Turn it on only when no app version without nonce support is in use (needs a forced-update mechanism), otherwise those users cannot sign in. Only the exact value `true` (any case) enables it. With Redis down in production, nonce handling answers 503 and the single-use check falls back to per-instance memory. | `false` |

### Vault key rotation

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `VAULT_ENCRYPTION_SALT` | no | Deployment-specific salt for key derivation. Changing it without `VAULT_ENCRYPTION_SALT_PREVIOUS` makes existing vaults unreadable. | Unset (built-in salt) |
| `VAULT_ENCRYPTION_SECRET_PREVIOUS` | no | Decrypt-only old secret during rotation. Retired Vault rows are no longer re-saved, so keep it until the table is dropped. May be short (a warning is logged). | Unset |
| `VAULT_ENCRYPTION_SALT_PREVIOUS` | no | Salt paired with the previous secret. Only needed if the salt also changed. | Unset |
| `VAULT_ALLOW_LEGACY` | no | Keeps reading pre-AAD vault rows. Set `false` once all rows are re-saved. | `true` (code default) |

### Infrastructure

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `REDIS_URL` | yes | Shared state for running several API instances: per-user rate-limit windows, phone OTP bindings, selfie verification requests, push-receipt checks, the access-token blacklist, per-account login lockout, and the Socket.IO Redis adapter plus cross-instance events (chat rooms, presence, forced disconnects on ban, block and logout). Production-like startup (any `NODE_ENV` except `development`/`test`) fails with a clear error if it is unset. Unset in development/test the API runs as ONE instance and keeps those states in process memory (token blacklist and login lockout still try `redis://localhost:6379`; revocation works without Redis because `tokenVersion` is checked in the database). In production the Redis clients reconnect forever; while Redis is unreachable each instance falls back to its own memory for the stores above, so limits and OTP caps hold per instance only. | Unset in development; `redis://redis:6379` style URL in production |
| `REDIS_COMMAND_TIMEOUT_MS` | no | Per-command timeout (ms) of the main Redis client. A command that takes longer is rejected, so a slow Redis cannot stall requests or keep database transactions open. Positive whole number; invalid values fall back to the default. | `2000` |
| `MIN_SUPPORTED_APP_VERSION` | no | Forced update: the oldest app version the API still serves (semver like `1.4.0`; pre-release tags ignored). The app sends `X-App-Version` and `X-App-Platform` (`ios`/`android`/`web`) on every request and as `appVersion`/`appPlatform` in the chat socket handshake `auth`. A lower version gets HTTP 426 with `code: APP_UPDATE_REQUIRED` and `minVersion` (a refused socket handshake carries the same `code` in the `connect_error` data), and the mobile app shows a blocking "Update required" screen. Requests without the header or with an unparseable one, `/api/v1/health*` and `/api/v1/webhooks/*` are never blocked. Unset or empty = enforcement off. An invalid value fails a production-like start; in development/test it is logged and ignored. | Unset (off) |
| `MIN_SUPPORTED_APP_VERSION_IOS` | no | Minimum for iOS builds only; replaces `MIN_SUPPORTED_APP_VERSION` for that platform. Same format and failure behaviour. | Unset (falls back to `MIN_SUPPORTED_APP_VERSION`) |
| `MIN_SUPPORTED_APP_VERSION_ANDROID` | no | Minimum for Android builds only; replaces `MIN_SUPPORTED_APP_VERSION` for that platform. Same format and failure behaviour. | Unset (falls back to `MIN_SUPPORTED_APP_VERSION`) |
| `AI_SERVICE_URL` | yes (if alignment scoring is used) | Base URL of `services/ai-service`. | `http://localhost:8000` |
| `AI_SERVICE_TIMEOUT` | no | Request timeout to the AI service in milliseconds. | `10000` |

CI runs `pnpm check:env-example` (core-api), which fails if an env var read in `src/` is missing from `.env.example`. Add new variables there, then here.

### Email (SMTP)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `SMTP_HOST` | yes (to send any mail) | Outbound mail host. With host or user unset no mail is sent: development/test log a warning (registration reports `emailVerificationSent=false`); production refuses to send and logs an error. | Unset (development only) |
| `SMTP_PORT` | no | SMTP port. Port 465 uses TLS. | `587` |
| `EMAIL_DEV_TRANSPORT` | no (ignored in production-like mode) | Set to `ethereal` in development/test, with SMTP unset, to send through a throw-away Ethereal inbox. This delivers REAL mail to ethereal.email (anyone with the preview link can read it), so it is opt-in; leave it unset for offline runs and the smoke test. | Unset (mail disabled without SMTP) |
| `SMTP_USER` | yes (to send any mail) | SMTP user. Needed together with `SMTP_HOST`. | Unset |
| `SMTP_PASS` | yes (to send any mail) | SMTP password or API key. | Unset |
| `EMAIL_FROM` | no | Sender address. | `noreply@besync.app` (code default) |
| `EMAIL_VERIFICATION_URL` | yes | Base URL in verification emails. The code default is localhost. | `https://besync.app/verify-email` |
| `PASSWORD_RESET_URL` | yes | Base URL in password reset emails. The code default is localhost. | `https://besync.app/reset-password` |

### Photo storage (Cloudflare R2)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `R2_ACCOUNT_ID` | yes (for photos) | Cloudflare account ID. Missing values only log a warning at boot; photo operations then fail. | Unset |
| `R2_ACCESS_KEY_ID` | yes (for photos) | R2 API token key ID. | Unset |
| `R2_SECRET_ACCESS_KEY` | yes (for photos) | R2 API token secret. | Unset |
| `R2_BUCKET_NAME` | no | Bucket name. | `besync-photos` |
| `R2_PUBLIC_URL` | no | Public CDN base URL for photos. | `https://storage.besync.app` |

### Verification (phone and selfie)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `MESSAGEBIRD_API_KEY` | yes (for phone verification) | MessageBird Verify key. Unset means `/phone/*` returns 503. | Unset |
| `AWS_REGION` | no | Rekognition region. Keep an EU region for GDPR. | `eu-central-1` |
| `AWS_ACCESS_KEY_ID` | no (use an IAM role instead) | Rekognition key. Empty uses the default AWS credential chain. Without working AWS access the selfie check fails closed. | Empty |
| `AWS_SECRET_ACCESS_KEY` | no (use an IAM role instead) | Rekognition secret. Same rules as above. | Empty |
| `VERIFICATION_DEV_AUTO_APPROVE` | no (must be `false` in production) | Development-only bypass that approves selfies without a face comparison. Ignored when `NODE_ENV=production`. | `false` |

### Safety and admin

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `ADMIN_USER_IDS` | no | Comma-separated user UUIDs allowed to use `/safety/admin/*`. Empty means nobody is an admin. | Empty |

### Integration tests (`pnpm test:int`, test-only)

Read only by `services/core-api/test/integration/` (never by the app). The integration suites run set-based SQL and lock order against a REAL PostgreSQL 16 with PostGIS and all migrations applied. They TRUNCATE `users`, `subscriptions` and `payment_webhook_events` (CASCADE), so point them at a throwaway database, never at a development or production one. `DATABASE_URL` is deliberately not read by them.

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `INTEGRATION_DATABASE_URL` | no (test-only) | PostgreSQL connection of the integration suites. Unset: the suites are skipped (`describe.skip`), unless `INTEGRATION_REQUIRED=1`. CI sets it to the job's migrated Postgres container. | Unset (suites skipped) |
| `INTEGRATION_REQUIRED` | no (test-only) | `1` makes a missing `INTEGRATION_DATABASE_URL` an error instead of a skip, so CI cannot pass without running them. | Unset |

### Account deletion (GDPR)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `ACCOUNT_PURGE_AFTER_DAYS` | no | Grace period after "Delete account" before the daily purge job (03:00) hard-deletes the account, its database rows and its R2 files. Reactivation is only possible inside it. Whole number 1 to 3650; anything else stops the server at boot. Also the period promised in the deletion response. | `30` |

### Logging

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `LOG_LEVEL` | no | Minimum level: `verbose`, `debug`, `info`, `warn`, `error` or `fatal`. Unknown values use the default. In production-like mode application and request logs are single-line JSON (application lines carry `level`, `time`, `context`, `msg`, `reqId`); in development application logs are readable text. Emails, tokens, auth headers, cookies and request bodies are redacted. | `info` in production, `debug` in development |

### Monitoring (Sentry)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `SENTRY_DSN` | no | Enables error reporting. Use an EU project (DSN host ends in `.de.sentry.io`). | Unset (disabled) |
| `SENTRY_ENVIRONMENT` | no | Environment tag. | `NODE_ENV` |
| `SENTRY_RELEASE` | no | Release tag, for example `besync-core-api@0.0.1`. | `besync-core-api@<GIT_SHA>` when `GIT_SHA` is set, else `besync-core-api@<version in package.json>` |
| `GIT_SHA` | no | Commit of the build (set by CI or the deploy pipeline). Used as the Sentry release (`besync-core-api@<sha>`) when `SENTRY_RELEASE` is unset. | Unset |
| `SENTRY_TRACES_SAMPLE_RATE` | no | Tracing sample rate, 0 to 1. | `0.1` |

### Premium (RevenueCat)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `REVENUECAT_WEBHOOK_AUTH` | yes (once Premium is live) | Shared secret RevenueCat sends in the Authorization header of `POST /api/v1/webhooks/revenuecat`. Unset rejects every webhook with 401. | Unset. Generate 32 random bytes as hex. |
| `REVENUECAT_SECRET_API_KEY` | no | RevenueCat secret key (`sk_...`) for `/subscription/sync` and TRANSFER events. Unset means sync returns the stored status only. | Unset |
| `REVENUECAT_ALLOW_SANDBOX` | no (must stay `false` in production) | Accepts sandbox purchases outside development and test. Enabling it in production grants free Premium. | `false` |

### Push notifications (Expo)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `EXPO_ACCESS_TOKEN` | no | Expo access token. Only needed if "enhanced push security" is on in the Expo account. | Empty |
| `DEVICE_TOKEN_TTL_DAYS` | no | Push device tokens whose last registration (`lastSeenAt`, refreshed on every register call) is older than this many days are deleted by a daily cleanup job (04:00, in batches, logs counts only). Whole number 1 to 3650; anything else stops the server at boot. | `30` |

## CI secrets (GitHub Actions)

Set as a GitHub Actions secret (repository or organization settings), never in a `.env` file.

| Variable | Required | Purpose | Expiry and rotation |
| --- | --- | --- | --- |
| `SONAR_TOKEN` | yes for CI | SonarQube Cloud analysis and quality-gate check (`.github/workflows/ci.yml`). Stored in BeSync's GitHub Actions repository secrets. | Emre or Mahmut rotates it using the longest dated personal token the SonarQube Cloud UI permits. See [issue #10](https://github.com/piwas-21/besync/issues/10) for the rotation record and [operations/SONAR.md](operations/SONAR.md) for the procedure. |

## Mobile (`apps/mobile`)

`EXPO_PUBLIC_*` values are inlined into the app at build time, so they are not secret. Mobile has no required variables: the app runs without them and the feature is disabled.

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | no | Development only: overrides the API base URL. Default: web → `localhost:3000`, phone/simulator started from Expo → the Expo host machine on `:3000` (so Expo Go on a phone on the same Wi-Fi works). Release builds always use `https://api.besync.app/api/v1`. | Unset |
| `EXPO_PUBLIC_SENTRY_DSN` | no | Crash reporting (EU project). Unset disables it. | Unset |
| `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | no | Environment tag. | `development` or `production`, chosen by `__DEV__` |
| `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | no | Tracing sample rate, 0 to 1. | `0.1` |
| `EXPO_PUBLIC_POSTHOG_KEY` | no | PostHog project key for opt-in product analytics. Unset disables analytics completely (no SDK, no prompt, no Settings toggle). Even when set, nothing is sent until the user grants the server-side `analytics` consent. | Unset |
| `EXPO_PUBLIC_POSTHOG_HOST` | no | PostHog ingestion host (EU cloud by default for GDPR). | `https://eu.i.posthog.com` |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | no (needed for iOS purchases) | RevenueCat public iOS SDK key. Missing means the paywall shows "Purchases are not available in this build". | Unset |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | no (needed for Android purchases) | RevenueCat public Android SDK key. Same behaviour as above. | Unset |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | no (needed for Google sign-in on iOS) | Google OAuth iOS client id (`<id>.apps.googleusercontent.com`). Missing means no "Continue with Google" button on iOS. The reversed id must also be registered as an iOS URL scheme (human setup step). The ID token's audience is this id, so it must be listed in the backend `GOOGLE_CLIENT_IDS`. | Unset |
| `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | no (needed for Google sign-in on Android) | Google OAuth Android client id (package `app.besync.mobile` + signing-key SHA-1 registered in Google Cloud). Missing means no Google button on Android. Same audience rule as above. | Unset |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | no (web only) | Google OAuth web client id for the web build. Missing means no Google button on web. | Unset |
| `SENTRY_DISABLE_AUTO_UPLOAD` | no | Build-time flag. `apps/mobile/eas.json` sets it to `true` for every profile. Export it in your shell for local Release builds. | `true` (set in `eas.json`) |
| `SENTRY_AUTH_TOKEN` | no (not configured yet) | Source-map upload token. Later step; store only as an EAS secret. | Unset |
| `SENTRY_ORG` | no (not configured yet) | Sentry organisation for source-map upload. Later step. | Unset |
| `SENTRY_PROJECT` | no (not configured yet) | Sentry project for source-map upload. Later step. | Unset |

Sign in with Apple needs no mobile variable: the button shows on iOS devices that support it. Human setup: enable the Sign in with Apple capability on the App ID in the Apple Developer portal (the `expo-apple-authentication` plugin and `ios.usesAppleSignIn` in `app.json` add the entitlement, EAS syncs the capability) and add the app's bundle id (`app.besync.mobile`, pending your confirmation) to the backend `APPLE_CLIENT_IDS`. Google and Apple sign-in need an EAS development build; Expo Go does not work. The backend (`POST /auth/social`) accepts a list of audiences in `GOOGLE_CLIENT_IDS`, so put the iOS, Android and web client ids all in that list.

Push notifications need no mobile variable. The app needs an EAS `projectId` (`eas init` in `apps/mobile`), which is written to `app.json`, not to `.env`.
