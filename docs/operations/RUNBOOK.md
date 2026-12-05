# Runbook: BeSync core API

Mostly target-neutral: the steps below apply to any place that runs a Docker image. Hosting is Scaleway Kapsule (nl-ams); setup, deploy and rollback by image tag are in [DEPLOY.md](DEPLOY.md). Related: [ROLLBACK.md](ROLLBACK.md), [ALERTS.md](ALERTS.md), [../ENVIRONMENT.md](../ENVIRONMENT.md).

## Facts

| Item | Value |
| --- | --- |
| Image | Built from `services/core-api/Dockerfile` (production stage) |
| Start command | `node dist/src/main.js` (the Docker `CMD`) |
| Liveness | `GET /api/v1/health` (expect HTTP 200). Static answer, never touches the database or Redis; used by the Docker `HEALTHCHECK`. A 200 only means the process is up |
| Readiness | `GET /api/v1/health/ready`: runs `SELECT 1` on PostgreSQL and, when `REDIS_URL` is set, `PING` on Redis (1.5 s timeout each). 200 `{"status":"ready","checks":{"postgres":"ok","redis":"ok"}}`; 503 with `"not_ready"` and the failing check as `"down"`. Redis reports `not_configured` (and does not fail readiness) when `REDIS_URL` is unset |
| Port | `PORT`, default `3000` |
| Database | PostgreSQL 16 **with the `postgis` and `uuid-ossp` extensions** (see below and [ENVIRONMENT.md](../ENVIRONMENT.md#postgresql-requirements-postgis)) |
| Swagger (`/docs`) | Development only; always off in production |
| Production mode | Anything except `NODE_ENV=development` or `test` is production, including an unset `NODE_ENV` |
| Logs | Single-line JSON on stdout in production (see Logs below) |
| Error reporting | Sentry, enabled only when `SENTRY_DSN` is set; PII is scrubbed |

## Required environment

Full list, defaults and which variables are required in production: [ENVIRONMENT.md](../ENVIRONMENT.md). The server refuses to boot without:

- `JWT_SECRET` (at least 32 bytes in production, no placeholder)
- `VAULT_ENCRYPTION_SECRET` (at least 32 characters, no placeholder in production)
- `DATABASE_URL` (production)
- `REDIS_URL` (production; shared rate limits, OTP and selfie state, socket rooms)

Database requirement: the PostgreSQL server must offer the `postgis` and `uuid-ossp` extensions. The first migration runs `CREATE EXTENSION IF NOT EXISTS` for both, so either the migration role may create extensions or an admin must create them first (`CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`). A plain PostgreSQL without PostGIS fails at the first migration. Check with `SELECT extname FROM pg_extension;`. Local and CI: `postgis/postgis:16-3.5-alpine`.

Set `TRUST_PROXY` when running behind a load balancer. Photo, phone, selfie, Premium and email features need their own variables and stay disabled without them. Keep real values in the platform's secret store, never in the image or in git.

## Deploy

1. Build and tag the image from `services/core-api` (use an immutable tag such as the git sha, not `latest`):
   `docker build -t besync-core-api:<sha> services/core-api`
2. Push it to the registry your platform pulls from.
3. Apply database migrations first (next section). Migrations must be backward compatible with the previous image (see ROLLBACK.md).
4. Start the new image with the production environment. Run at least one instance; several are supported because state is in Redis.
5. Wait for `GET /api/v1/health/ready` to return 200 before sending traffic, and configure the platform's readiness probe / load balancer target check on that path. Use `GET /api/v1/health` (liveness) only for restart decisions: restarting an instance because the database is down would not help.
6. Watch error rate, 5xx rate and logs for 15 minutes ([ALERTS.md](ALERTS.md)). If it looks wrong, roll back.

## Migrations

The production image contains no Prisma CLI, schema or migrations (dev dependencies are pruned). `services/core-api/Dockerfile` therefore has a separate `migrate` stage. Run it once per release, as a one-off container or job, before the new instances take traffic:

```
docker build --target migrate -t besync-core-api-migrate:<sha> services/core-api
docker run --rm -e DATABASE_URL=<connection string> besync-core-api-migrate:<sha>
```

The container runs `pnpm exec prisma migrate deploy`. Build it from the same commit as the release image. T-029 built both targets with a real `docker build` and ran the migrate image against an empty PostGIS database: all 10 migrations applied, and a second run printed "No pending migrations to apply" (see `docs/tasks/T-029.results.md`). On Docker Desktop for Windows or macOS, a database on the host is reachable as `host.docker.internal` from the container.

Notes:

- `migrate deploy` applies only the committed files in `services/core-api/prisma/migrations/` and never creates or resets anything. Never run `migrate dev` or `migrate reset` against a real database.
- Take a database backup or snapshot before a release that contains a migration.
- The migrations were generated offline with `prisma migrate diff`; T-029 applied them to a real PostGIS database (empty database through the `migrate` image, and the dev database). The target database needs PostGIS (see Required environment). For the first deployment still migrate a disposable copy.
- Smoke test: `SMOKE_BASE_URL=<api origin> pnpm smoke:e2e` (in `services/core-api`) registers two throw-away users and walks register, login, profile, discovery, match, chat over Socket.IO, Vault, block/report, refresh rotation and logout; non-local targets need `SMOKE_ALLOW_REMOTE=1`. **Do not point it at production casually**: it creates real accounts, files a real moderation report (the report lands in the moderation queue; set `SMOKE_SKIP_REPORT=1` to skip that step) and, if the API has a working mail transport, sends a real verification mail (the run FAILS when the API reports a sent mail unless `SMOKE_EXPECT_EMAIL=1`). For a local stack leave `SMTP_*` and `EMAIL_DEV_TRANSPORT` unset: mail is then disabled (registration reports `emailVerificationSent=false`) and nothing leaves the machine. At the end the script removes its two users: deleted from the database when `SMOKE_DATABASE_URL` is set, otherwise only deactivated through `POST /gdpr/delete` (purged after `ACCOUNT_PURGE_AFTER_DAYS`); `SMOKE_KEEP=1` keeps them. Load test: `pnpm load:test` (see `services/core-api/load/README.md`).

## Cluster smoke test (two instances)

`pnpm smoke:cluster` (in `services/core-api`) checks that the state which must be shared between API instances really is shared through Redis. It needs two running instances with the SAME `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` and `VAULT_ENCRYPTION_SECRET`. Like `smoke:e2e` it creates two throw-away users and removes them at the end; do not point it at production casually.

```
SMOKE_BASE_URL_A=http://127.0.0.1:3191 SMOKE_BASE_URL_B=http://127.0.0.1:3192 \
SMOKE_DATABASE_URL=<database of both instances> SMOKE_REDIS_URL=<redis of both instances> \
pnpm smoke:cluster
```

- Start both instances (`node dist/src/main`, different `PORT`) with `NODE_ENV=development` and `SMTP_*`, `EMAIL_DEV_TRANSPORT`, `SENTRY_DSN`, `POSTHOG_API_KEY`, `MESSAGEBIRD_API_KEY` and `AWS_*` unset, so nothing leaves the machine. Start them from a directory without a `.env` file, or that file is read. Registration FAILS when an instance reports a sent mail.
- Checks: (1) a chat message sent by a user on A arrives at a user on B and back (Socket.IO Redis adapter); (2) requests alternating A / B trip the 3 req/s limit at the 4th request, not the 7th (shared throttler counter; it waits about 10 s first so the 20 req/10 s bucket is empty; it runs last); (3) a `POST /auth/social/nonce` nonce from each instance exists as `social:nonce:*` in Redis (consuming it needs a real provider token, reported as SKIP); (4) refresh rotation on A, replay of the old refresh token on B is refused, and the access token of that family is then refused on A and B (`token:revoked-family:*` in Redis); (5) cron lease is SKIP, there is no HTTP way to trigger the jobs.
- Check 4 rotates twice before replaying. Replaying a refresh token whose successor is still unused is a lost-response retry (accepted for `JWT_LOST_RESPONSE_WINDOW`, default 24 h), not reuse.
- Each check prints PASS / FAIL / SKIP; exit 1 on any FAIL, 2 when the script could not start. `SMOKE_REDIS_URL` unset skips check 3 and the Redis assertion of check 4. With `SMOKE_DATABASE_URL` unset the users are only deactivated through `POST /gdpr/delete`. Non-local API URLs need `SMOKE_ALLOW_REMOTE=1`; a non-local database or Redis additionally needs `SMOKE_ALLOW_REMOTE_DATA=1` (the cleanup deletes users in that database). The script refuses to run when A and B are the same instance (`localhost`, `127.0.0.1` and `::1` count as one host, compared with the port), because that would be a false green. `SMOKE_KEEP=1` keeps the users; `SMOKE_JSON_OUT=<path>` writes the results as JSON.
- Control run: instances started without `REDIS_URL` make checks 1, 2 and 4 FAIL, which confirms the script detects a setup that does not share state.

## Logs

Production logs are one JSON object per line. Application lines have `level`, `time`, `context`, `msg` and `reqId` when the log happens inside a request. Request logs come from Fastify (pino) and carry the same `reqId`. Set `LOG_LEVEL` (`info` by default in production) to change verbosity. The logger masks emails, phone numbers (`+` followed by 8 to 15 digits), bearer tokens and JWTs in text, and masks values of fields named like password, token, secret, email, phone, otp, authorization, cookie, body or vault. Fastify request logs do not serialise headers or bodies and also redact Authorization and Cookie. Do not put personal data in log messages on purpose; masking is a safety net, not a guarantee for every free-text format. To follow one request, search for its `reqId`.

## Common incidents

For each: what you see, then the first checks.

### Health check fails or the API will not start

1. Read the first error lines in the container log. A boot failure names the missing or invalid variable (`JWT_SECRET`, `VAULT_ENCRYPTION_SECRET`, `DATABASE_URL`, `REDIS_URL`, `ACCOUNT_PURGE_AFTER_DAYS`, `DEVICE_TOKEN_TTL_DAYS`).
2. An unset `NODE_ENV` is treated as production, so production rules apply to a forgotten variable.
3. Confirm the container runs `node dist/src/main.js` and that the image was built from the commit you intended.
4. If the process is up but `/health/ready` answers 503, the body names the failing check (`postgres` or `redis` = `down`); see the database and Redis sections below. The API logs `Readiness: ... check failed: <reason>` at WARN.

### Database down or unreachable

Symptoms: 5xx on most endpoints, health failing, Prisma connection errors in logs.

1. Check the database service status and its connection limit; confirm the value of `DATABASE_URL` was not rotated.
2. Check network rules between the API and the database.
3. After the database is back the API reconnects on its own; restart instances only if errors persist.
4. If a migration was applied minutes before, suspect it (ROLLBACK.md, bad migration).

### Redis down or unreachable

Symptoms: Redis connection errors in logs. In production the clients reconnect forever and each instance falls back to its own memory, so rate limits and OTP caps hold per instance only, and chat rooms or forced disconnects do not cross instances until Redis returns.

1. Check the Redis service and `REDIS_URL`.
2. A slow Redis is cut off by `REDIS_COMMAND_TIMEOUT_MS` (default 2000), so requests should stay fast.
3. After recovery nothing needs a restart. If sockets look split between instances, restart the instances once Redis is healthy.

### Sentry noise or no events

- Too many events: find the top issue by `context` and fix or ignore it in Sentry; lower `SENTRY_TRACES_SAMPLE_RATE` if volume comes from traces. Do not disable the DSN to silence one issue.
- No events: check `SENTRY_DSN` is set and the host ends in `.de.sentry.io` (EU project). Events are dropped when the DSN is unset.
- If an event shows personal data, treat it as a security issue: remove it in Sentry and report the scrubbing gap (`src/common/monitoring/scrub.ts`).

### RevenueCat webhook failures

Endpoint: `POST /api/v1/webhooks/revenuecat`.

1. All webhooks return 401: `REVENUECAT_WEBHOOK_AUTH` is unset or differs from the secret configured in RevenueCat.
2. 5xx: look at logs with context of the subscription domain; check the database.
3. RevenueCat retries failed deliveries; after the fix, resend failed events from the RevenueCat dashboard. Events are processed once by event id, so resending is safe.
4. Users report paid but not Premium: `/subscription/sync` needs `REVENUECAT_SECRET_API_KEY`; without it the stored status is returned.
5. `REVENUECAT_ALLOW_SANDBOX` must stay `false` in production.

### Push notification failures

1. Check logs for Expo push errors (context of the notifications domain). A burst usually means an Expo outage; retry happens on later events.
2. `EXPO_ACCESS_TOKEN` is needed only when enhanced push security is on in the Expo account.
3. Stale device tokens are removed by the daily cleanup job (04:00, `DEVICE_TOKEN_TTL_DAYS`).

### Account purge job fails

The purge job runs daily at 03:00 and logs `Account purge run failed` or `Account purge failed for one account (will retry next run)`. Check the database and R2 credentials; the next run retries. Do not delete rows by hand: the job also removes R2 files and cleans Redis keys.

### Users whose emails collide after normalisation

The API treats `Foo@X.com ` and `foo@x.com` as one account (trim + lower-case), but `users.email` is only case-sensitively unique, so rows from before the normaliser can still collide and the extra rows cannot log in. To list them, read-only: `DATABASE_URL=... node services/core-api/scripts/email-collisions.cjs` (run from the repo root; needs `pnpm install` in `services/core-api`). It prints JSON groups with user ids, status and masked emails (`j***@g***.com`), never full addresses, and changes nothing (READ ONLY transaction). Merge or remove duplicates only through a reviewed change, not by hand-editing rows.

## Escalation

If user data exposure is suspected: rotate the affected secrets (`JWT_SECRET` invalidates all sessions; changing `VAULT_ENCRYPTION_SECRET` requires the rotation steps in ENVIRONMENT.md first), then follow the GDPR checklist in `docs/gdpr_compliance_checklist.md`.
