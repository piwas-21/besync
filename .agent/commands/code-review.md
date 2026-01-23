---
description: Comprehensive code review for quality, security, and BeSync compliance. Can BLOCK commits with CRITICAL issues. Run before every commit.
agent: code-reviewer
---

# /code-review Command

Invoke the **Code Reviewer Agent** for comprehensive code quality and security review.

## Usage

```
/code-review [optional: specific files or scope]
```

## Examples

```
/code-review
/code-review src/auth/
/code-review --staged
```

## What This Command Does

1. **Get Changed Files** — Identify what was modified
2. **Security Scan** — Check for vulnerabilities
3. **Quality Check** — Verify code quality standards
4. **BeSync Compliance** — Check terminology and patterns
5. **Generate Report** — Produce detailed findings
6. **Verdict** — APPROVE / WARNING / BLOCK

## Review Categories

| Category         | Severity | Must Fix?       |
| ---------------- | -------- | --------------- |
| Security         | CRITICAL | ✅ Immediately  |
| Code Quality     | HIGH     | ✅ Before merge |
| BeSync Standards | HIGH     | ✅ Before merge |
| Best Practices   | MEDIUM   | ⚠️ Recommended  |
| Suggestions      | LOW      | 💡 Optional     |

## When to Use

| Scenario           | Use /code-review? |
| ------------------ | ----------------- |
| Before commit      | ✅ Yes            |
| Before PR          | ✅ Yes            |
| After TDD session  | ✅ Yes            |
| During development | ⚠️ Optional       |

## Output Format

```markdown
# Code Review Report

## Summary

| Severity | Count |
| -------- | ----- |
| CRITICAL | 0     |
| HIGH     | 2     |
| MEDIUM   | 3     |

## Verdict: [APPROVE ✅ / WARNING ⚠️ / BLOCK ❌]

## Issues Found

### [CRITICAL] Issue Title

**File**: path/to/file.ts:42
**Issue**: Description
**Fix**: How to fix

## Approval Status

- [ ] All CRITICAL resolved
- [ ] All HIGH resolved
```

## Verdict Criteria

| Verdict    | Condition                  |
| ---------- | -------------------------- |
| ✅ APPROVE | No CRITICAL or HIGH issues |
| ⚠️ WARNING | MEDIUM issues only         |
| ❌ BLOCK   | Any CRITICAL or HIGH found |

## Critical Rules

> **NEVER** approve code with security vulnerabilities

> **ALWAYS** check BeSync terminology

> **BLOCK** if Core Promises violated

## Related

- [Code Reviewer Agent](../agents/code-reviewer.md)
- [/security-scan](./security-scan.md) — Deep security review
- [/verify](./verify.md) — Full verification loop
