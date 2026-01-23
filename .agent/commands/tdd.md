---
description: Start Test-Driven Development session. Enforces write-tests-first methodology with RED-GREEN-REFACTOR cycle. 80%+ coverage required.
agent: tdd-guide
---

# /tdd Command

Invoke the **TDD Guide Agent** to start a test-driven development session.

## Usage

```
/tdd [feature or component to implement]
```

## Examples

```
/tdd AlignmentService.calculateAlignment method
/tdd Phone verification endpoint
/tdd User profile age validation
```

## What This Command Does

1. **Understand the Feature** — Clarify what needs to be implemented
2. **Write Failing Test (RED)** — Create test before implementation
3. **Verify Test Fails** — Confirm test fails as expected
4. **Implement Minimally (GREEN)** — Write just enough code
5. **Verify Test Passes** — Confirm implementation works
6. **Refactor (IMPROVE)** — Clean up while keeping tests green
7. **Check Coverage** — Ensure 80%+ coverage

## TDD Cycle

```
    ┌─────────────────────────────────────────────┐
    │                 TDD CYCLE                    │
    │                                              │
    │    ┌───────┐                                 │
    │    │ RED   │ Write failing test              │
    │    └───┬───┘                                 │
    │        │                                     │
    │        ▼                                     │
    │    ┌───────┐                                 │
    │    │ GREEN │ Write minimal implementation    │
    │    └───┬───┘                                 │
    │        │                                     │
    │        ▼                                     │
    │    ┌────────┐                                │
    │    │REFACTOR│ Improve code, keep tests green │
    │    └───┬────┘                                │
    │        │                                     │
    │        └──────────► Repeat                   │
    │                                              │
    └─────────────────────────────────────────────┘
```

## When to Use

| Scenario          | Use /tdd?                              |
| ----------------- | -------------------------------------- |
| New feature       | ✅ Yes                                 |
| Bug fix           | ✅ Yes (reproduce bug with test first) |
| Refactoring       | ✅ Yes (ensure tests exist first)      |
| Auth/Payment code | ✅ MANDATORY                           |
| Quick exploration | ❌ No                                  |

## Coverage Requirements

| Path                 | Minimum Coverage |
| -------------------- | ---------------- |
| Auth/Security        | 90%              |
| Payment/Subscription | 90%              |
| Alignment Engine     | 85%              |
| Business Logic       | 80%              |
| Overall              | 80%              |

## Output Format

````markdown
# TDD Session: [Component]

## Test Created

```typescript
describe('ComponentName', () => {
  it('should do something', () => {
    // ...
  });
});
```
````

## Status

- RED 🔴: Test failing as expected
- GREEN 🟢: Test passing
- Coverage: X%

## Next Step

[What to do next]

```

## Critical Rules

> **ALWAYS** write test BEFORE implementation

> **NEVER** skip the RED phase

> **ALWAYS** run tests after each change

## Related

- [TDD Guide Agent](../agents/tdd-guide.md)
- [/plan](./plan.md) — Plan before TDD
- [/verify](./verify.md) — Verify after TDD
```
