# Production readiness scorecard — BeSync

Project: BeSync · Commit: abb013d (develop) · Date: 2026-11-28 · Mode: full (compared with PREFLIGHT-2026-11-26-rescan3.md, 82/100; that scan used an older rubric)
Type: Expo 54 / React Native 0.81 mobile app + NestJS 11 / Fastify API (Prisma, PostgreSQL+PostGIS, Redis); target Scaleway Kapsule.
Applicable points: 98 of 100. Not applicable: D7 Core Web Vitals (mobile product; the Expo web build is not a launch target — correct this if web ships).

## Verdict
82.7 / 100 — Conditional. No blocker rule triggered.

## Blocker rules
| Rule | Result | Detail |
|---|---|---|
| Zero Domain | OK | — |
| Security Floor (D5 ≥ 50%) | OK | 15/18 |
| Open Critical finding | OK | 0 |
| Quality Floor (D4 ≥ 50%) | OK | 15/15 |

## Domain scores
| Domain | Previous | Score | Status | Key evidence |
|---|---|---|---|---|
| D1 Task Completeness | 7 | 7/8 | PASS | LEDGER.md updated 2026-11-28; open items are user-owned (T-040, Sentry alerts, iOS client id) |
| D2 User Journey Validation | 9 | 9/10 | PASS | `smoke:e2e` 41 PASS / 0 FAIL / 8 SKIP and `smoke:cluster` 21/0/2 on this commit; mobile UI never run on a device (happy path 2/3: API layer verified, UI layer not) |
| D3 Implementation Correctness | 10 | 8/10 | PASS | core-api 2080/2080, mobile 284/284; coverage 90.63% lines; unfinished stubs on the release path (dead code 0/2) |
| D4 Code Quality | 13 | 15/15 | PASS | lint exit 0 (352 = cap), strict tsc both apps, build 0, prettier clean on committed content (`--end-of-line auto` exit 0), lockfiles, `expo install --check` clean |
| D5 Security & Privacy | 15 | 15/18 | PARTIAL | core-api audit 0; mobile `image-size` 1.2.1 2× High (fix ≥2.0.3 not applied) → dep scan 0/3; pattern secret scan of tree + history clean (no gitleaks) |
| D6 Configuration | 6 | 8/8 | PASS | check:env-example 0; Secret Manager + ESO; staging/production overlays and tfvars separate; no localhost/DEBUG in production overlay |
| D7 Performance | 3 | 2/6 | FAIL | lists capped + indexes (anti-patterns 2/2); no mobile bundle budget (0/2); no p95 baseline — load/run.js never run with results (0/2) |
| D8 Documentation | 5 | 4/5 | PASS | README setup, Swagger/openapi, RUNBOOK/DEPLOY/ROLLBACK; CHANGELOG missing T-061/T-062 (0/1) |
| D9 Infrastructure & CI/CD | 7 | 7/10 | PARTIAL | deploy.yml, Dockerfiles non-root on node:20-alpine / python:3.12-slim, ROLLBACK.md, /health + /health/ready; CI never ran on this commit (`gh run list` empty, develop 370 commits ahead of origin/main) |
| D10 Observability | 7 | 6/8 | PARTIAL | Sentry with release tag, JSON logger with request id, redaction; alert rules only documented (ALERTS.md), not configured (0/2) |
| Total | 82 | 81/98 → 82.7 | | |

## Findings
### High
1. D9 CI passes — no CI run on the release commit; develop not pushed. Fix: push develop (owner's OK) and get `ci.yml` green.
2. D5 Dependency scan — mobile `image-size` 1.2.1 (2 High DoS) via expo > @expo/metro > metro, build-time only; patched ≥2.0.3 not applied. Fix: `pnpm.overrides` to `image-size@^2.0.3` if metro works with it, else accept in writing until an Expo update.
3. D10 Alerting — ALERTS.md rules not configured anywhere. Fix: configure in Sentry when staging is live.
### Medium
4. D3 Dead code — `GET/DELETE /users/:id` answered 200 "Not implemented yet" (user.controller.ts:24,33); Settings rows that did nothing (SettingsScreen.tsx:162,236,243 plus local-only "Show Distance").
5. D7 No p95 baseline and no mobile bundle budget.
6. D2 Mobile UI never exercised on a device.
### Low
7. D8 CHANGELOG lacks T-061 and T-062.
8. D3 knip flags scripts/email-collisions.cjs as unused (missing entry).
9. D4 49 files CRLF in the local working tree (index LF); local checkout only.

## Not verified
CI on GitHub; the app on a device; Sentry console; secrets scan used patterns only (no gitleaks installed); no deployed environment; this is a code read, not a penetration test.

## Commands run
core-api: prisma:generate, build, typecheck, lint:check, test:cov, check:env-example, prettier --check, pnpm audit --prod, knip. mobile: tsc --noEmit, test:ci, knip, pnpm audit --prod, expo install --check. With the owner's OK: started besync-pg/besync-redis and ran smoke:e2e + smoke:cluster against two local instances (no outbound mail).

## Update after fixes (T-063, develop 50160da) — partial re-score, not a full rescan
- Finding 4 fixed: stub UserController removed, the four dead Settings rows removed. One documented TODO remains (`useChatThread.ts:20`, chat history paging disabled until the server cursor is time-ordered — T-065). Dead code 1/2 → D3 9/10.
- Findings 7 and 8 fixed: CHANGELOG lines for T-061..T-063; knip entry `scripts/*.{js,mjs,cjs}` (core knip exit 0).
- Checks on the fix: core build/typecheck/lint 352/test 2080/check:env-example 0; mobile tsc 0, test:ci 284, knip 0.
- Re-scored total: 83/98 → 84.7 — still Conditional. Next: T-065 (chat cursor, +1 → 85.7) and pushing develop for CI (+3).

## Decision
Go / No-Go is the owner's.
