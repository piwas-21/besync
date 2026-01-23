---
description: Save current session state and progress. Creates checkpoint for session persistence. Use at logical task boundaries.
agent: system
---

# /checkpoint Command

Save current session state for persistence across context windows.

## Usage

```
/checkpoint [optional: checkpoint name]
```

## Examples

```
/checkpoint
/checkpoint auth-implementation-complete
/checkpoint before-refactoring
```

## What This Command Does

1. **Capture State** — Current task, progress, open items
2. **Update session-state.json** — Machine-readable state
3. **Update session-context.md** — Human-readable notes
4. **Record Git Status** — Current branch, uncommitted changes
5. **Confirm Save** — Acknowledge checkpoint created

## What Gets Saved

| Component  | Location             | Content              |
| ---------- | -------------------- | -------------------- |
| Task State | `session-state.json` | Open tasks, blockers |
| Context    | `session-context.md` | Summary, notes       |
| Progress   | Tracked internally   | Current position     |

## When to Use

| Scenario              | Use /checkpoint?          |
| --------------------- | ------------------------- |
| Completed a phase     | ✅ Yes                    |
| Before complex change | ✅ Yes                    |
| Before context switch | ✅ Yes                    |
| End of session        | ✅ Yes (or use checklist) |
| Mid-task              | ⚠️ Optional               |

## Output Format

```markdown
# Checkpoint Created

## Checkpoint: [Name or Auto-generated]

**Time**: 2026-01-23 15:30

## Saved State

- **Current Task**: [Task name]
- **Progress**: [What's done]
- **Open Items**: [What remains]

## Git Status

- **Branch**: develop
- **Uncommitted**: 3 files

## Files Updated

- [x] session-state.json
- [x] session-context.md

## Checkpoint ID: cp-20260123-1530
```

## Checkpoint Recovery

To resume from a checkpoint:

1. Run `/besync-development` to load session
2. Review session-context.md
3. Continue from saved state

## Critical Rules

> **ALWAYS** checkpoint before major context switches

> **COMMIT** changes before checkpointing for best recovery

## Related

- [/status](./status.md) — View current status
- [Session State](../session-state.json)
- [Session Context](../session-context.md)
