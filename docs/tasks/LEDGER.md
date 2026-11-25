# Task Ledger

| ID | Title | Size | Route line (D, risk, route, workers, spawns) | Status | Owner (session/subagent) | Branch | Worktree | Spec |
|----|-------|------|----------------------------------------------|--------|--------------------------|--------|----------|------|
| T-001 | Comprehensive project analysis + go/no-go report | M | D=4 risk=0 parts=1 reads=y route=R1 workers=explorer:sonnet/medium x2, web-fetch spawns=3/3 | verified | orchestrator | — | — | https://claude.ai/artifact/DPPJGVjfzEhmANkUDiEaPV |
| T-002 | Faz 0 technical cleanup (CI, auth guard, mobile tsc, migration sync) | M | D=4 risk=2 parts=1 reads=y route=R1 workers=implementer:sonnet/medium, reviewer:opus/high spawns=3/4 (2 rounds) | merged (b410f57) | implementer | refs/heads/worktree-agent-a860c13998d920775 | .claude/worktrees/agent-a860c13998d920775 | docs/tasks/T-002.md |
| T-003 | Faz 1: Safety backend — report/block API, enforcement, moderation queue | M | D=5 risk=2 parts=1 reads=y route=R2(A) workers=implementer:sonnet/medium, reviewer:opus/high spawns=6 (3 rounds, last by orchestrator) | merged | implementer+orchestrator | — | — | docs/tasks/T-003.md |
| T-003b | Faz 1: Safety mobile — report/block UI wiring, blocked list | M | D=4 risk=1 route=R1 workers=implementer:sonnet/medium, reviewer:opus/medium spawns=3 (2 rounds) | merged | implementer | — | — | docs/tasks/T-003b.md |
| T-004 | Faz 1: Mobile chat thread screen (realtime) | M | D=5 risk=1 parts=1 reads=y route=R2(A) workers=implementer:sonnet/medium, reviewer:opus/medium spawns=6 (4 rounds, last 2 by orchestrator) | merged (b9d1bd6) | implementer+orchestrator | — | — | docs/tasks/T-004.md |
| T-005 | Faz 1: Mobile photo picker + verification UI | M | D=4 risk=1 parts=1 reads=y route=R2(A) workers=implementer:sonnet/medium, reviewer:opus/medium spawns=5 (3 rounds, last by orchestrator) | merged |  implementer+orchestrator | — | — | docs/tasks/T-005.md |
| T-006 | Faz 1: Push notifications (Sprint 5A.1) | M | — | planned | — | — | — | — |
| T-007 | Faz 1: Premium via IAP (RevenueCat) — part B backend | L | D=7 risk=2 parts=2 route=architect→R2 workers=architect:opus/medium, implementer:sonnet/high, reviewer:opus/high spawns=4 (2 rounds) | merged | implementer | — | — | docs/tasks/T-007.md |
| T-007M | Faz 1: Premium — part M mobile | M | D=5 risk=1 route=R2 workers=implementer:sonnet/medium, reviewer:opus/medium spawns=3 (2 rounds) | merged | — | — | — | docs/tasks/T-007.md |
| T-008 | Faz 1: Crash/error reporting (Sentry) mobile + API | M | D=4 risk=1 route=R1 workers=implementer:sonnet/medium, reviewer:opus/medium spawns=3 (2 rounds) | merged | implementer | — | — | docs/tasks/T-008.md |
| T-011 | Faz 1: Product analytics with consent + security audit (incl. GDPR delete without re-auth, unbounded lint warnings) | M | — | planned | — | — | — | — |
| T-009 | Follow-ups: R2 lifecycle rule for staging/ (ops); confirmUpload idempotent retry + concurrent confirm 409 + MAX_PHOTOS; phone 503 refund only on definite provider failure; GDPR export include pause log; SubscriptionContext retryActivation should return the running promise (not false); persist pending activation once AsyncStorage exists; Sentry WS gateway filter (after T-010), mobile monitoringScrub unit tests, SENTRY_RELEASE default; real JwtStrategy test, drop redundant IdentityModule import (alignment), pin actions by SHA, cap lint warnings; Discover gate should not reset deck on refocus; chat foreground resets join retry budget | S | — | planned | — | — | — | — |
| T-009a | Follow-ups: Discover gate refocus, chat join budget, retryActivation shared promise, CI actions pinned by SHA | S | D=2 risk=0 route=R1 workers=implementer:haiku/medium, reviewer:sonnet/medium spawns=4 (3 rounds, last 2 by orchestrator) | merged | implementer+orchestrator | — | — | — |
| T-010 | Backend follow-ups: verification persistence + phone auth, chat API gaps, safety hardening (after T-003) | M | D=5 risk=2 route=R1 workers=implementer:sonnet/medium, reviewer:opus/high spawns=6 (3 rounds; structural approach change in R3) | merged | implementer | — | — | docs/tasks/T-010.md |
| T-014 | Premium money follow-ups (T-007B R2 MINORs): pause count per user not per pass; only event-id P2002 is a duplicate (else 5xx); honour purchasedAt for late/restore grants; global lock order in transfer; record refunds for anonymous app_user_ids | S | — | planned | — | — | — | — |
| T-012 | Multi-instance readiness: move rate-limit windows, OTP bindings, selfie requests and socket events from process memory to Redis (Socket.IO Redis adapter) | M | — | planned | — | — | — | — |

## Decisions
- 2026-11-25 — Bookkeeping commits of `docs/tasks/` on `develop` are allowed without asking. Reason: user approved during setup.
- 2026-11-25 — Worktrees branch from local HEAD (`.claude/settings.json` `worktree.baseRef = head`). Reason: local `develop` merges must be visible to the next worker.
- 2026-11-25 — `apps/mobile` has no test suite; mobile changes are verified with `npx tsc --noEmit` and reported `partial — no automated tests`. Reason: user choice during setup.
- 2026-11-25 — Claude Code 2.1.215 < 2.1.292: per-call model/effort may be ignored; agent-file defaults apply until updated.
- 2026-11-25 — Continue with the existing codebase; no rewrite. Reason: T-001 analysis (209/209 tests green, modern stack; gaps are scope, not architecture).
- 2026-11-25 — Launch market: Amsterdam, Netherlands, single city first. Reason: user choice; stack already GCP NL + GDPR + iDEAL.
- 2026-11-25 — Initial audience: people seeking a serious relationship, ages 25–40. Reason: user choice; fits anti-dopamine positioning.
- 2026-11-25 — MVP differentiator: Vault + intention badge (both already in code). SyncSpot, Focus Pulse, TripSync deferred until after launch. Reason: user choice; zero extra build cost.
- 2026-11-25 — Standing approval (user, until Thu 03:00 run): orchestrator may merge VERIFIED tasks (checks green + independent reviewer APPROVED) into local develop without asking; no push/PR. Merged worktrees and branches may be deleted. Work continues unattended until Thu 03:00.
- 2026-11-25 — T-007: RevenueCat + non-renewing passes (premium_1m/3m), server-side pause. Decided by orchestrator from architect plan during overnight run; NEEDS USER CONFIRMATION (reversible before store products exist).
