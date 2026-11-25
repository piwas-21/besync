# Task Ledger

| ID | Title | Size | Route line (D, risk, route, workers, spawns) | Status | Owner (session/subagent) | Branch | Worktree | Spec |
|----|-------|------|----------------------------------------------|--------|--------------------------|--------|----------|------|
| T-001 | Comprehensive project analysis + go/no-go report | M | D=4 risk=0 parts=1 reads=y route=R1 workers=explorer:sonnet/medium x2, web-fetch spawns=3/3 | verified | orchestrator | — | — | https://claude.ai/artifact/DPPJGVjfzEhmANkUDiEaPV |
| T-002 | Faz 0 technical cleanup (CI, auth guard, mobile tsc, migration sync) | M | D=4 risk=2 parts=1 reads=y route=R1 workers=implementer:sonnet/medium, reviewer:opus/high spawns=1/2 | in_progress | implementer | — | — | docs/tasks/T-002.md |

## Decisions
- 2026-11-25 — Bookkeeping commits of `docs/tasks/` on `develop` are allowed without asking. Reason: user approved during setup.
- 2026-11-25 — Worktrees branch from local HEAD (`.claude/settings.json` `worktree.baseRef = head`). Reason: local `develop` merges must be visible to the next worker.
- 2026-11-25 — `apps/mobile` has no test suite; mobile changes are verified with `npx tsc --noEmit` and reported `partial — no automated tests`. Reason: user choice during setup.
- 2026-11-25 — Claude Code 2.1.215 < 2.1.292: per-call model/effort may be ignored; agent-file defaults apply until updated.
