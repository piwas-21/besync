---
description: Strategic context window management. Suggests optimal points for context compaction. Preserves important context.
agent: system
skill: strategic-compact
---

# /compact Command

Strategic context compaction at logical workflow boundaries.

## Usage

```
/compact [optional: what to preserve]
```

## Examples

```
/compact
/compact preserve: implementation plan
/compact after planning phase
```

## What This Command Does

1. **Analyze Context** — Assess current context window usage
2. **Identify Boundaries** — Find logical compaction points
3. **Preserve Critical** — Ensure important context is kept
4. **Suggest Action** — Recommend if compaction is beneficial
5. **Execute** — If approved, compact strategically

## When to Compact

| Scenario                              | Compact? |
| ------------------------------------- | -------- |
| After planning, before implementation | ✅ Yes   |
| After completing a milestone          | ✅ Yes   |
| Before major context shift            | ✅ Yes   |
| Mid-implementation                    | ❌ No    |
| During debugging                      | ❌ No    |

## Strategic Timing

```
┌─────────────────────────────────────────────────┐
│                IDEAL COMPACTION POINTS           │
│                                                  │
│   Planning ──────► COMPACT ──────► Implementation│
│                       ↑                          │
│   Milestone ─────────►│                          │
│                       │                          │
│   Context Switch ────►│                          │
└─────────────────────────────────────────────────┘
```

## What Gets Preserved

| Always Preserved      | Reason          |
| --------------------- | --------------- |
| Operating Constraints | Core identity   |
| Current task context  | Active work     |
| Implementation plan   | Execution guide |
| Key decisions         | History         |

| May Be Compacted        | Reason                  |
| ----------------------- | ----------------------- |
| Exploration context     | Already incorporated    |
| Error resolution        | Fixed, no longer needed |
| Alternative discussions | Decision made           |

## Output Format

```markdown
# Context Analysis

## Current Usage

- **Estimated Context**: ~65,000 tokens
- **Tool Calls This Session**: 47

## Recommendation

**Action**: ⚠️ Consider compacting

## Suggested Compaction Point

- After: Planning phase complete
- Preserve: Implementation plan, key decisions

## If You Compact Now

### Will Preserve

- Operating Constraints
- Implementation plan
- Current task state

### Will Lose

- Exploration alternatives
- Resolved error context

## Proceed with compaction? (yes/no)
```

## Critical Rules

> **NEVER** compact mid-implementation

> **ALWAYS** checkpoint before compacting

> **PRESERVE** session-state.json content

## Related

- [Strategic Compact Skill](../skills/strategic-compact/SKILL.md)
- [/checkpoint](./checkpoint.md) — Save state before compact
- [/status](./status.md) — Check current state
