# Task Ledger

| ID | Title | Size | Route line (D, risk, route, workers, spawns) | Status | Owner (session/subagent) | Branch | Worktree | Spec |
|----|-------|------|----------------------------------------------|--------|--------------------------|--------|----------|------|

## Decisions
- 2026-11-25 — Bookkeeping commits of `docs/tasks/` on `develop` are allowed without asking. Reason: user approved during setup.
- 2026-11-25 — Worktrees branch from local HEAD (`.claude/settings.json` `worktree.baseRef = head`). Reason: local `develop` merges must be visible to the next worker.
- 2026-11-25 — `apps/mobile` has no test suite; mobile changes are verified with `npx tsc --noEmit` and reported `partial — no automated tests`. Reason: user choice during setup.
- 2026-11-25 — Claude Code 2.1.215 < 2.1.292: per-call model/effort may be ignored; agent-file defaults apply until updated.
