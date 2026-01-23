---
description: Extract reusable patterns from current session. Saves learnings for future use. Integrates with PAAL continuous learning cycle.
agent: system
skill: continuous-learning
---

# /learn Command

Extract and save reusable patterns from the current session for future use.

## Usage

```
/learn [optional: specific topic]
```

## Examples

```
/learn
/learn prisma-migration-pattern
/learn auth-best-practices
```

## What This Command Does

1. **Analyze Session** — Review actions taken in current session
2. **Detect Patterns** — Identify reusable solutions
3. **Extract Knowledge** — Document learnings
4. **Save to Skills** — Store for future reference
5. **Update PAAL Cycle** — Integrate with continuous learning

## Pattern Types Detected

| Pattern Type     | Example                         |
| ---------------- | ------------------------------- |
| Error Resolution | How specific errors were fixed  |
| User Corrections | Patterns from user feedback     |
| Workarounds      | Solutions to framework quirks   |
| Best Practices   | Effective approaches discovered |
| Project Specific | BeSync-specific conventions     |

## When to Use

| Scenario                      | Use /learn? |
| ----------------------------- | ----------- |
| After solving complex problem | ✅ Yes      |
| After debugging session       | ✅ Yes      |
| After user correction         | ✅ Yes      |
| Before end of session         | ✅ Yes      |
| Routine work                  | ❌ No       |

## Output Format

````markdown
# Learning Extraction Report

## Session Summary

- **Duration**: 2 hours
- **Focus**: Phone verification implementation
- **Actions Analyzed**: 45

## Patterns Extracted

### Pattern 1: MessageBird Error Handling

**Type**: Error Resolution
**Context**: MessageBird API returns specific errors
**Solution**:

```typescript
try {
  await messagebird.verify.create(...)
} catch (error) {
  if (error.errors?.[0]?.code === 21) {
    // Invalid phone number format
  }
}
```
````

**Saved to**: `skills/backend-patterns/messagebird.md`

### Pattern 2: Rate Limiting Pattern

**Type**: Best Practice
**Context**: Prevent OTP abuse
**Solution**: Use @Throttle(5, 60) on verification endpoints
**Saved to**: `skills/security/rate-limiting.md`

## No Patterns Extracted

- [Reasons if none found]

## PAAL Cycle Updated

- [x] Perceive: Session analyzed
- [x] Adapt: Patterns identified
- [x] Apply: Skills saved
- [x] Learn: Knowledge base updated

```

## Integration with PAAL

This command is part of the PAAL continuous learning cycle:

```

Perceive → Adapt → Apply → Learn
▲ │
└────────────────────────┘

```

## Critical Rules

> **QUALITY** over quantity — only save valuable patterns

> **VERIFY** patterns work before saving

> **DON'T** save one-time fixes as patterns

## Related

- [Continuous Learning Skill](../skills/continuous-learning/SKILL.md)
- [Intelligence Layer](../intelligence/learning-loops.md)
- [/checkpoint](./checkpoint.md) — Save session state
```
