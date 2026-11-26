# Environment Variables

Every variable listed in `services/core-api/.env.example` and `apps/mobile/.env.example`. Copy those files to `.env` in the same folder and fill in real values. Never commit `.env`.

- **Required in production**: `yes` means the server or build fails or refuses the feature without it. `no` means the app still runs. Where the code only warns or does not enforce a rule yet, the note says so.
- **Safe default**: the value used when the variable is unset, or the value to use. Never put real secrets in docs or commits.

## Core API (`services/core-api`)

### Required at boot

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `NODE_ENV` | yes (`production`) | Switches production behaviour: Swagger off, CSP on, CORS from `CORS_ORIGINS`, placeholder vault secrets rejected. Unset is treated as non-production. | `development` locally |
| `JWT_SECRET` | yes | Signs JWTs. Read at boot with `getOrThrow`. No strength check yet (T-015). | None. Use a long random value. |
| `DATABASE_URL` | yes | PostgreSQL connection. If unset, the code silently falls back to a localhost `besync_dev` default. Always set it. | None |
| `VAULT_ENCRYPTION_SECRET` | yes | Derives the AES-256-GCM key for The Vault. Boot fails if unset or shorter than 32 characters. Production rejects placeholder values such as `CHANGE_ME`. | None. Generate 32 random bytes as hex. |
| `PORT` | no | HTTP port. | `3000` |

### Authentication and JWT

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `JWT_EXPIRES_IN` | no | Token lifetime. T-015 plans a short access token with rotating refresh tokens. | `7d` (code default) |
| `GOOGLE_CLIENT_ID` | no (yes if Google login is offered) | Audience check for Google ID tokens. Unset means Google login returns "not configured". | Unset |
| `APPLE_CLIENT_ID` | no (yes if Apple login is offered) | Audience check for Apple identity tokens. Unset means Apple login returns "not configured". | Unset |

### Vault key rotation

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `VAULT_ENCRYPTION_SALT` | no | Deployment-specific salt for key derivation. Changing it without `VAULT_ENCRYPTION_SALT_PREVIOUS` makes existing vaults unreadable. | Unset (built-in salt) |
| `VAULT_ENCRYPTION_SECRET_PREVIOUS` | no | Decrypt-only old secret during rotation. Rows are re-encrypted with the current key on their next save. May be short (a warning is logged). | Unset |
| `VAULT_ENCRYPTION_SALT_PREVIOUS` | no | Salt paired with the previous secret. Only needed if the salt also changed. | Unset |
| `VAULT_ALLOW_LEGACY` | no | Keeps reading pre-AAD vault rows. Set `false` once all rows are re-saved. | `true` (code default) |

### Infrastructure

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `REDIS_URL` | no (set it in production) | Token blacklist for logout and other shared state. | `redis://localhost:6379` |

Read by the code but not yet in `.env.example`: `CORS_ORIGINS` (comma-separated production origins, default `https://besync.app`), `AI_SERVICE_URL` and `AI_SERVICE_TIMEOUT` (alignment service). Add them to `.env.example` before relying on them.

### Email (SMTP)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `SMTP_HOST` | no today (see note) | Outbound mail host. Unset host or user falls back to Ethereal test mail, which does not deliver. Production enforcement is part of T-015. | Unset (development only) |
| `SMTP_PORT` | no | SMTP port. Port 465 uses TLS. | `587` |
| `SMTP_USER` | no today (see note) | SMTP user. Needed together with `SMTP_HOST`. | Unset |
| `SMTP_PASS` | no today (see note) | SMTP password or API key. | Unset |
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

### Monitoring (Sentry)

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `SENTRY_DSN` | no | Enables error reporting. Use an EU project (DSN host ends in `.de.sentry.io`). | Unset (disabled) |
| `SENTRY_ENVIRONMENT` | no | Environment tag. | `NODE_ENV` |
| `SENTRY_RELEASE` | no | Release tag, for example `besync-core-api@0.0.1`. | Unset |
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

## Mobile (`apps/mobile`)

`EXPO_PUBLIC_*` values are inlined into the app at build time, so they are not secret. Mobile has no required variables: the app runs without them and the feature is disabled.

| Variable | Required in production | Purpose | Safe default |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_SENTRY_DSN` | no | Crash reporting (EU project). Unset disables it. | Unset |
| `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | no | Environment tag. | `development` or `production`, chosen by `__DEV__` |
| `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | no | Tracing sample rate, 0 to 1. | `0.1` |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | no (needed for iOS purchases) | RevenueCat public iOS SDK key. Missing means the paywall shows "Purchases are not available in this build". | Unset |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | no (needed for Android purchases) | RevenueCat public Android SDK key. Same behaviour as above. | Unset |
| `SENTRY_DISABLE_AUTO_UPLOAD` | no | Build-time flag. `apps/mobile/eas.json` sets it to `true` for every profile. Export it in your shell for local Release builds. | `true` (set in `eas.json`) |
| `SENTRY_AUTH_TOKEN` | no (not configured yet) | Source-map upload token. Later step; store only as an EAS secret. | Unset |
| `SENTRY_ORG` | no (not configured yet) | Sentry organisation for source-map upload. Later step. | Unset |
| `SENTRY_PROJECT` | no (not configured yet) | Sentry project for source-map upload. Later step. | Unset |

Push notifications need no mobile variable. The app needs an EAS `projectId` (`eas init` in `apps/mobile`), which is written to `app.json`, not to `.env`.
