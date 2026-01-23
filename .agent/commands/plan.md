---
description: Create comprehensive implementation plan. Restates requirements, assesses risks, creates step-by-step plan. WAIT for user CONFIRM before any code.
agent: planner
---

# /plan Command

Invoke the **Planner Agent** to create a comprehensive implementation plan before writing any code.

## Usage

```
/plan [feature or task description]
```

## Examples

```
/plan Add phone verification with MessageBird
/plan Refactor AlignmentService for better performance
/plan Implement SyncSpot venue-based meetup feature
```

## What This Command Does

1. **Restate Requirements** — Clarify what needs to be built
2. **BeSync Alignment Check** — Verify against Core Promises
3. **Architecture Review** — Analyze existing codebase
4. **Step Breakdown** — Create detailed implementation phases
5. **Risk Assessment** — Identify potential blockers
6. **Wait for Confirmation** — MUST receive approval before proceeding

## When to Use

| Scenario                   | Use /plan? |
| -------------------------- | ---------- |
| New feature implementation | ✅ Yes     |
| Complex refactoring        | ✅ Yes     |
| Architectural changes      | ✅ Yes     |
| Multiple files affected    | ✅ Yes     |
| Simple bug fix             | ❌ No      |
| Typo correction            | ❌ No      |

## Output Format

The Planner Agent will produce:

```markdown
# Implementation Plan: [Feature Name]

## BeSync Alignment Check

- Core Promises: ✅/❌
- Operating Constraints: ✅/❌

## Implementation Steps

### Phase 1: [Name]

1. **[Step]** (File: path)
   - Action: ...
   - Risk: Low/Medium/High

## Testing Strategy

- Unit tests: [...]
- Integration tests: [...]

## Success Criteria

- [ ] Criterion 1

**⏸️ WAITING FOR CONFIRMATION**: Proceed? (yes/no/modify)
```

## Critical Rules

> **NEVER** proceeds with code until explicit user approval

> **ALWAYS** checks BeSync alignment before planning

## After Planning

Once the plan is approved:

- Use `/tdd` for test-driven implementation
- Use `/code-review` after completing code

## Related

- [Planner Agent](../agents/planner.md)
- [/tdd](./tdd.md) — For implementation
