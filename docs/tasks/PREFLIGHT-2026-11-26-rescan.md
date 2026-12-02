# Production Readiness Scorecard — BeSync (rescan)
Date: 2026-11-26 · Commit: d63a5c7 (develop) · Mode: --rescan · Previous: PREFLIGHT-2026-11-26.md (c743752, 59/100)

Score: 77/100 — CONDITIONALLY READY (blockers: none)

| Domain | Before | Now | Delta | Evidence (now) |
|---|---|---|---|---|
| D1 Tasks | 7/8 | 7/8 | 0 | LEDGER current; T-028..T-031, T-033 merged; T-032 (hosting/secrets) and 5 product decisions open |
| D2 Journeys | 5/10 | 8/10 | +3 | Real-stack smoke 41 PASS/0 FAIL/8 SKIP (dev, prod mode, prod Docker image), incl. refusals, token reuse, socket delivery; mobile UI never run on a device (2/3); a11y ~53 labels / ~115 touchables (1/2) |
| D3 Implementation | 8/10 | 8/10 | 0 | 1723 + 189 tests pass; coverage 90.22% lines; dead-code scan still not done (0/2) |
| D4 Quality | 9/15 | 11/15 | +2 | build, strict typecheck exit 0; lint exit 0 with 1789 warnings; core-api audit 0; Expo deps up to date; mobile 2 high (build-time image-size) |
| D5 Security | 13/18 | 15/18 | +2 | 0 critical anywhere; readiness/logging redaction; Ethereal now opt-in (no silent outbound mail); remaining: mobile build-time highs, raw @Body audit not done, HTTPS/HSTS left to proxy |
| D6 Config | 5/8 | 6/8 | +1 | LOG_LEVEL, EMAIL_DEV_TRANSPORT documented; prod placeholder rejection verified live; secrets store only described generically (T-032) |
| D7 Performance | 1/8 | 3/8 | +2 | Bounded queries + 8 indexes; p95 @10 conn: health 2.8 ms, discovery 41.8 ms, chat 36.1 ms, login 811 ms (bcrypt-bound, >500); no mobile bundle/startup budget |
| D8 Docs | 3/5 | 5/5 | +2 | README, Swagger/openapi, RUNBOOK, ROLLBACK, ALERTS, CHANGELOG |
| D9 Infra | 4/10 | 7/10 | +3 | Real docker build of production + migrate targets, prod container healthy, migrate image applies 10/10 on empty PostGIS; liveness + real readiness; CI never run on GitHub (nothing pushed); no deploy target |
| D10 Observability | 4/8 | 7/8 | +3 | Sentry BE+mobile; JSON logs with reqId + redaction verified live; alert rules documented but not configured anywhere |
| **Total** | **59** | **77** | **+18** | |

Regressions: none.

## Remaining to reach >= 85 (Ready)
1. T-032 hosting target + secrets manager, then push and let CI run on GitHub (D6 +1, D9 +2/+1).
2. Accessibility pass on mobile touchables (D2 +1).
3. Dead-code scan (knip/ts-prune) and removal (D3 +2).
4. Mobile device run of the main flows (D2 +1).
5. Configure the ALERTS.md rules in the chosen monitoring tool (D10 +1).
6. Lint warning burn-down (D4 style +1/+2).
