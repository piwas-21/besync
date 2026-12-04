# Production operations plan (T-259..T-268)

Planned work only; nothing here is implemented yet. Status is tracked in the [task ledger](../tasks/LEDGER.md).

**Open decisions:** the tool and design choices below wait for Mahmut's review in the [operations decisions RFC](OPS-DECISIONS.md) (T-276). Do not start T-259..T-268 before it is decided.

Source: [BeSync Production Operations Planı](https://claude.ai/artifact/6kfCiFMkgVsErqcS6fXjzR) (written without repo access), evaluated against the repository on 2026-12-04.

## Already in the repo (do not redo)
- Sentry mobile + API (T-008); alert rules in [`docs/operations/ALERTS.md`](ALERTS.md), Sentry configuration open in T-034 (launch item, drilled in T-263).
- PostHog EU, opt-in consent (T-011) — so PostHog client flags are NOT usable as kill switches (no consent = no flags).
- `/health`, `/health/live`, `/health/ready` (PostgreSQL + Redis, short timeouts; T-041).
- Location privacy: coarse public distance, coordinates never public (`common/geo/distance.ts`, T-114), location rate limit (T-126).
- Photos/voice via presigned URLs (`common/storage/storage-keys.ts`).
- Secrets: Scaleway Secret Manager + External Secrets Operator (infra/scaleway, T-040); gitleaks pre-commit + CI `secrets` job.
- [`docs/operations/RUNBOOK.md`](RUNBOOK.md), [`DEPLOY.md`](DEPLOY.md), [`ROLLBACK.md`](ROLLBACK.md), [`ALERTS.md`](ALERTS.md).

## Not adopted (with reason)
- Infisical: duplicates Scaleway Secret Manager + ESO (EU, IaC, already designed). Rotation dates go in the service catalog instead.
- PostHog flags as kill switches: consent-gated on mobile; kill switches must be server-side.
- Deep dependency checks in the k8s readiness probe: a third-party outage would take healthy pods out. Separate endpoint instead.
- Own Ops panel before launch: Better Stack + Sentry + status page cover a 2-person team; a panel with actions is the most valuable attack target. Deferred (T-267).

## Tasks
| ID | Phase | Title | Scope / acceptance | Size | Owner | Model |
|---|---|---|---|---|---|---|
| T-259 | Pre-launch P0 | Service catalog | `docs/operations/SERVICE-CATALOG.md`: every external dependency from `.env.example`, `package.json`, `infra/`, workflows (DB, Redis, R2/S3, AI service + OpenAI/Gemini, RevenueCat, MessageBird, SMTP, Expo/EAS push, Apple/Google sign-in, Spotify, Sentry, PostHog, SonarCloud token, Scaleway, domain/TLS, App Store/Play accounts): category, where used (file), env names, credit/quota?, balance API?, status page URL, proposed check, owner. Account fields (plan, renewal, card, key expiry) left for Emre. Flag unused vars (STRIPE_* has no code use). | S | agent + Emre | Sonnet |
| T-260 | Pre-launch P0 | Dependency check endpoint | Authenticated (ops token or admin), cached (≥60 s), rate-limited `GET /health/dependencies`: per-dependency status + latency (DB, Redis, R2 read of a canary object, AI service, RevenueCat key validity, MessageBird balance, SMTP verify, Expo token); never values or secrets in output; NOT used by k8s probes; failures to Sentry. `.spec.ts`, env in `.env.example` + ENVIRONMENT.md. Risk 2. | M | agent | Sonnet/high, reviewer Opus/high |
| T-261 | Pre-launch P0 | Server-side kill switches | Flag store (DB table + Redis cache), admin-only endpoint (ADMIN_USER_IDS) with audit log; switches: new signups, photo upload, voice/chat media, Premium purchase, AI alignment, Sync Signals; API returns a stable error code when off; mobile shows a kind message and hides the entry point. Architect pass first. Risk 2. | M-L | agent | architect Opus, implementer Sonnet/high, reviewer Opus/high |
| T-262 | Pre-launch | Billing/quota alarms + status subscriptions | Budget alerts in Scaleway, OpenAI/Gemini, MessageBird balance threshold + auto top-up, Sentry/PostHog spend caps; subscribe to every provider status page from T-259. Record done in the catalog. | S | Emre (accounts) | — |
| T-263 | Launch (needs T-040 staging) | Better Stack monitoring, on-call, status page | Monitors on `/health/ready` and T-260 endpoint, heartbeat for cron jobs, weekly on-call rotation with 15-min SEV1 escalation, status page; before the drill, T-034's Sentry rules from [`ALERTS.md`](ALERTS.md) are configured with staging (T-040); alarm drill: trigger every alarm once, those Sentry rules included, and confirm that each reaches its channel (every paging alarm rings the phone). Config documented in ALERTS.md. | S | Emre + agent (docs) | Sonnet |
| T-264 | Launch | Synthetic user-flow checks | Playwright (or API-level) scenario every 10 min against staging/prod: test-account login, profile load, discover, send message; test accounts excluded from matching, analytics and metrics; failure alerts via Better Stack. | M | agent | Sonnet |
| T-265 | Launch | Incident + breach runbooks | Extend `docs/operations/RUNBOOK.md`: SEV1-3 levels + channels, 4 SEV1 runbooks (payment provider failing, API key leaked, AI quota exhausted, mass fake signups), security-breach runbook (rotate keys per catalog, revoke sessions/refresh families, kill switches, preserve logs, GDPR Art. 33/34 assessment and notification as defined in [Breach notification](#breach-notification-t-265)), postmortem template. | S | agent | Sonnet |
| T-266 | Growth | SLOs + error-budget alerts | SLOs for login, message delivery, payments; error-budget alerts in Sentry/Better Stack. The initial Sentry alert setup is not part of this task: it stays at launch (T-034, drilled in T-263). | M | agent + Emre | Sonnet |
| T-267 | Growth (deferred, needs decision) | Ops panel | Only if Better Stack + Sentry prove insufficient: read-only first, behind Cloudflare Access + passkey, audit log, actions limited to T-261 switches. | L | — | — |
| T-268 | Growth | External pentest | Vendor pentest incl. API trilateration, presigned URL scope, auth/nonce flows. | — | Emre (vendor) | — |

## Breach notification (T-265)

The runbook must follow this order:

1. **Aware.** The clock starts when there is a reasonable degree of certainty that a security incident has compromised personal data. A short initial investigation to establish this is allowed, but it must start as soon as possible.
2. **Assess the risk** to people's rights and freedoms.
3. **Authority (Art. 33(1)).** Notify the Autoriteit Persoonsgegevens, unless the breach is unlikely to result in such a risk, without undue delay and, where feasible, not later than 72 hours after becoming aware. A later notification states the reasons for the delay. Information that is not yet available may follow in phases (Art. 33(4)).
4. **Record (Art. 33(5)).** Document every breach, notifiable or not: facts, effects and remedial action.
5. **Affected users (Art. 34).** When the risk is likely to be high, tell them without undue delay, subject to the exceptions in Art. 34(3).

Guidance: [EDPB Guidelines 9/2022 on personal data breach notification, v2.0](https://www.edpb.europa.eu/system/files/2023-04/edpb_guidelines_202209_personal_data_breach_notification_v2.0_en.pdf).
