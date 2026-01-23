---
description: Run full verification loop across all quality gates. Includes build, types, lint, tests, coverage, and security. Use before PRs and releases.
agent: all
skill: verification-loop
---

# /verify Command

Run the **Verification Loop Skill** to check all quality gates before PR or release.

## Usage

```
/verify [optional: scope]
```

## Examples

```
/verify
/verify --full
/verify src/auth/
```

## What This Command Does

Runs 6 verification phases:

| Phase       | Check           | Pass Criteria    |
| ----------- | --------------- | ---------------- |
| 1. Build    | `npm run build` | No errors        |
| 2. Types    | `tsc --noEmit`  | No type errors   |
| 3. Lint     | `npm run lint`  | No errors        |
| 4. Tests    | `npm test`      | All pass         |
| 5. Coverage | Coverage report | ≥80%             |
| 6. Security | Security scan   | No CRITICAL/HIGH |

## Verification Flow

```
┌─────────┐   ┌─────────┐   ┌─────────┐
│  BUILD  │──►│  TYPES  │──►│  LINT   │
└─────────┘   └─────────┘   └─────────┘
                                │
                                ▼
┌─────────┐   ┌─────────┐   ┌─────────┐
│SECURITY │◄──│COVERAGE │◄──│  TESTS  │
└─────────┘   └─────────┘   └─────────┘
      │
      ▼
┌─────────────────────────┐
│  VERIFICATION REPORT    │
│  READY / NOT READY      │
└─────────────────────────┘
```

## When to Use

| Scenario            | Use /verify? |
| ------------------- | ------------ |
| Before creating PR  | ✅ MANDATORY |
| Before deployment   | ✅ MANDATORY |
| After major changes | ✅ Yes       |
| During development  | ⚠️ Optional  |

## Output Format

```markdown
# VERIFICATION REPORT

## Summary

| Phase    | Status          |
| -------- | --------------- |
| Build    | ✅ PASS         |
| Types    | ✅ PASS         |
| Lint     | ✅ PASS         |
| Tests    | ✅ PASS (42/42) |
| Coverage | ✅ PASS (85%)   |
| Security | ✅ PASS         |

## Overall: ✅ READY for PR

## Details

- Build time: 12.3s
- Test count: 42
- Coverage: 85%
- Security issues: 0

## Next Steps

- Create PR
- Request review
```

## Failure Response

| Phase Failed | Action                           |
| ------------ | -------------------------------- |
| Build        | Use `/build-fix`                 |
| Types        | Fix type errors                  |
| Lint         | Run `npm run lint:fix`           |
| Tests        | Use `/tdd` to fix                |
| Coverage     | Add more tests                   |
| Security     | Use `/security-scan` for details |

## Critical Rules

> **NEVER** create PR if verification fails

> **ALWAYS** run full verify before deployment

> **FIX** all issues before proceeding

## Related

- [Verification Loop Skill](../skills/verification-loop/SKILL.md)
- [/code-review](./code-review.md) — Detailed code review
- [/security-scan](./security-scan.md) — Detailed security audit
