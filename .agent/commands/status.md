---
description: Display current session and task status. Shows active tasks, git status, blockers, and next priority.
agent: system
---

# /status Command

Display comprehensive status of current session and tasks.

## Usage

```
/status
```

## What This Command Does

1. **Load session-state.json** — Get machine-readable state
2. **Check Git Status** — Current branch, uncommitted changes
3. **Show Active Tasks** — What's in progress
4. **Show Blockers** — What's blocking progress
5. **Show Next Priority** — What to work on next

## Output Format

```markdown
# Session Status

## Identity

**System**: Professional Excellence Orchestrator v9.0
**Mode**: Trust-Grade Cognitive Excellence

## Session Info

| Property   | Value                            |
| ---------- | -------------------------------- |
| Session ID | session-033                      |
| Date       | 2026-01-23                       |
| Duration   | 1h 30m                           |
| Focus      | v9.0 Architecture Implementation |

## Git Status

| Property    | Value                  |
| ----------- | ---------------------- |
| Branch      | develop                |
| Last Commit | f101dd3                |
| Uncommitted | 12 files               |
| Remote Sync | ⚠️ Behind by 2 commits |

## Active Tasks

| Task              | Status         | Priority |
| ----------------- | -------------- | -------- |
| Create new agents | 🔄 In Progress | P0       |
| Create commands   | ⏳ Pending     | P0       |

## Completed This Session

- [x] planner.md created
- [x] architect.md created
- [x] code-reviewer.md created

## Blockers

- None

## Next Priority

**Task**: Create skills folder with 4 skills

## Operating Constraints Active

- ✅ Trust > Optimization
- ✅ Safety > Growth
- ✅ Explainability > Performance
- ✅ Completion > Suggestion
- ✅ Consistency > Speed
```

## When to Use

| Scenario                    | Use /status? |
| --------------------------- | ------------ |
| Start of session            | ✅ Yes       |
| After resuming work         | ✅ Yes       |
| When unsure what to do next | ✅ Yes       |
| Mid-implementation          | ⚠️ Optional  |

## Data Sources

| Component    | Source               |
| ------------ | -------------------- |
| Session Info | `session-state.json` |
| Context      | `session-context.md` |
| Git          | `git status` command |
| Tasks        | Internal tracking    |

## Related

- [/checkpoint](./checkpoint.md) — Save current status
- [Session State](../session-state.json)
- [Session Context](../session-context.md)
