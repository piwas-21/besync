# Rollback: BeSync core API

Target-neutral. See [RUNBOOK.md](RUNBOOK.md) for the deploy steps and [ALERTS.md](ALERTS.md) for the triggers. On Scaleway Kapsule the concrete image rollback commands (`kubectl rollout undo`, `set image` with an old commit tag) are in [DEPLOY.md](DEPLOY.md#rollback); migrations stay forward-only there too.

## When to roll back

Roll back the image when, within the watch window after a release, health fails, 5xx rate or error rate stays above the alert thresholds, or a core flow (login, chat, Premium webhook) is broken, and a quick fix is not obvious.

## Image rollback

1. Find the previous image tag (images are tagged with the git sha; keep at least the last five in the registry).
2. Redeploy that tag with the same environment variables. Use the platform's rollback or redeploy command; do not rebuild.
3. Wait for `GET /api/v1/health` to return 200, then check logs and Sentry.
4. Record the failed tag and the reason in the incident notes and in `CHANGELOG.md` under the next release.

An image rollback does not change the database. It is only safe if the database schema is compatible with the old image, which is what the migration policy below guarantees.

## Migration policy

- Forward-only: `prisma migrate deploy` applies migrations; there is no automatic down migration. Never edit a migration that has been applied anywhere.
- Expand then contract. A release may only add things the previous image ignores: new nullable columns, new tables, new indexes. Removing or renaming a column, changing a type or adding a required column without a default is done in a later release, after no running image uses the old shape.
- Split destructive changes across two releases: release N stops using the column, release N+1 drops it.
- Back up (snapshot) the database before any release that includes a migration.
- Index creation on large tables should be done in a way that does not block writes; review the generated SQL before release.

### Handling a bad migration

1. Stop: do not roll the image back blindly and do not run further migrations.
2. If the migration failed part-way, Prisma marks it failed in `_prisma_migrations` and `migrate deploy` refuses to continue. Inspect the database to see what was applied.
3. If the schema is still compatible with the old image: roll back the image, then fix the migration in a new commit. If the half-applied change must be undone, write the reverse SQL by hand, apply it manually, and mark the failed migration with `npx prisma migrate resolve --rolled-back <migration_name>`.
4. If the migration applied but caused data damage or breaks the old image: restore the pre-release snapshot (accepting loss of writes since then) or ship a forward fix migration. Prefer the forward fix when data written since the release must be kept.
5. Never hand-edit rows or the `_prisma_migrations` table without recording exactly what was run.

## Disabling a feature without a deploy

These variables exist today; changing one needs a restart (or redeploy of the same image) but no code change. All are listed in [ENVIRONMENT.md](../ENVIRONMENT.md).

| Goal | Change | Effect |
| --- | --- | --- |
| Stop error reporting | Unset `SENTRY_DSN` | Sentry disabled |
| Reject Premium webhooks | Unset `REVENUECAT_WEBHOOK_AUTH` | Every webhook returns 401 until set again; RevenueCat retries later |
| Stop store sync | Unset `REVENUECAT_SECRET_API_KEY` | `/subscription/sync` returns the stored status only |
| Disable phone verification | Unset `MESSAGEBIRD_API_KEY` | `/phone/*` returns 503 |
| Disable outbound email | Unset `SMTP_HOST` or `SMTP_USER` | Production refuses to send and logs an error |
| Disable photo operations | Unset the `R2_*` credentials | Photo operations fail; a warning is logged at boot |
| Slow account deletion purge | Raise `ACCOUNT_PURGE_AFTER_DAYS` (max 3650) | Longer grace period; also changes the period promised to users |
| Remove admin access | Empty `ADMIN_USER_IDS` | Nobody can use `/safety/admin/*` |
| Reduce log volume | Set `LOG_LEVEL=warn` | Fewer application and request logs |

Disabling a security-relevant setting (for example the webhook secret) has user impact; note it in the incident log. There is no general feature-flag system yet; anything else needs a code change and a normal release.

## After a rollback

1. Confirm health, error rate and logs are back to normal.
2. Freeze deploys until the cause is understood.
3. Write down what failed, how it was detected, and what would have caught it earlier; add a test or an alert.
