---
name: verification-loop
description: Comprehensive verification system running all quality gates. Includes build, types, lint, tests, coverage, and security checks.
trigger: /verify command
---

# Verification Loop Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Comprehensive quality gate verification system  
> **Updated**: February 5, 2026

---

## Overview

Run all quality gates to ensure code is ready for PR or deployment. Provides a single command to verify build, types, lint, tests, coverage, and security. This skill is MANDATORY before creating PRs or deploying to production.

---

## 🎯 Purpose

Run all quality gates to ensure code is ready for PR or deployment. Provides a single command to verify build, types, lint, tests, coverage, and security.

---

## 📋 When to Use

| Scenario            | Use This Skill? |
| ------------------- | --------------- |
| Before creating PR  | ✅ MANDATORY    |
| Before deployment   | ✅ MANDATORY    |
| After major changes | ✅ Yes          |
| After refactoring   | ✅ Yes          |
| Mid-development     | ⚠️ Optional     |

---

## 🔄 Verification Phases

### Phase 1: Build Verification ⚙️

```bash
# Check if project builds
cd services/core-api
npm run build 2>&1 | tail -20
```

**Pass Criteria**: Zero errors  
**On Failure**: STOP and fix with `/build-fix`

---

### Phase 2: Type Check 📝

```bash
# TypeScript type checking
npx tsc --noEmit 2>&1 | head -50
```

**Pass Criteria**: Zero type errors  
**On Failure**: Fix type annotations

---

### Phase 3: Lint Check 🔍

```bash
# ESLint check
npm run lint 2>&1 | head -30
```

**Pass Criteria**: Zero errors (warnings acceptable)  
**On Failure**: Run `npm run lint:fix` or fix manually

---

### Phase 4: Test Suite 🧪

```bash
# Run tests with coverage
npm run test -- --coverage 2>&1 | tail -50
```

**Pass Criteria**: All tests pass  
**On Failure**: Fix failing tests with `/tdd`

---

### Phase 5: Coverage Check 📊

```bash
# Parse coverage report
# Look for All files summary
```

**Pass Criteria**: ≥80% coverage  
**On Failure**: Add more tests

| Path           | Minimum |
| -------------- | ------- |
| Auth/Security  | 90%     |
| Payment        | 90%     |
| Business Logic | 80%     |
| Overall        | 80%     |

---

### Phase 6: Security Scan 🔐

```bash
# Check for secrets
grep -rn "sk-\|api_key\|password.*=" --include="*.ts" src/ 2>/dev/null | head -10

# Check for console.log
grep -rn "console.log" --include="*.ts" src/ 2>/dev/null | head -10
```

**Pass Criteria**: Zero CRITICAL/HIGH issues  
**On Failure**: Fix security issues with `/security-scan`

---

## 📊 Verification Report Format

```markdown
# VERIFICATION REPORT

=====================

## Phase Results

| Phase    | Status  | Details                  |
| -------- | ------- | ------------------------ |
| Build    | ✅ PASS | Build completed in 12.3s |
| Types    | ✅ PASS | 0 errors                 |
| Lint     | ✅ PASS | 0 errors, 3 warnings     |
| Tests    | ✅ PASS | 72/72 passed             |
| Coverage | ✅ PASS | 85% (target: 80%)        |
| Security | ✅ PASS | 0 issues                 |

## Summary

| Metric          | Value |
| --------------- | ----- |
| Total Tests     | 72    |
| Passed          | 72    |
| Failed          | 0     |
| Coverage        | 85%   |
| Security Issues | 0     |
| Build Time      | 12.3s |

## Overall Status

✅ **READY FOR PR**

## Files Changed

- src/auth/auth.service.ts
- src/identity/profile.service.ts
- [...]

## Diff Summary

- 15 files changed
- 342 insertions(+)
- 45 deletions(-)
```

---

## ❌ Failure Report Format

```markdown
# VERIFICATION REPORT

=====================

## Phase Results

| Phase    | Status  | Details  |
| -------- | ------- | -------- |
| Build    | ✅ PASS |          |
| Types    | ❌ FAIL | 3 errors |
| Lint     | —       | Skipped  |
| Tests    | —       | Skipped  |
| Coverage | —       | Skipped  |
| Security | —       | Skipped  |

## Issues Found

### Type Errors

1. **TS2345** - src/auth/auth.service.ts:42
   Argument of type 'string' is not assignable to parameter of type 'number'

2. **TS2322** - src/identity/profile.dto.ts:15
   Type 'null' is not assignable to type 'string'

## Overall Status

❌ **NOT READY** - Fix issues before proceeding

## Recommended Actions

1. Run `/build-fix` to resolve type errors
2. Re-run `/verify` after fixes
```

---

## 🔄 Continuous Mode

For long sessions, run verification at logical checkpoints:

- After completing each function
- After finishing a component
- Before moving to next task
- Before commits

---

## 🔗 Integration

| Component         | Integration              |
| ----------------- | ------------------------ |
| `/verify` command | Invokes this skill       |
| Code Reviewer     | Uses results for review  |
| Pre-commit        | Can trigger verification |
| CI/CD             | Mirrors these checks     |

---

## 📌 Best Practices

1. **Run early, run often** — Don't wait until the end
2. **Fix as you go** — Address failures immediately
3. **Don't skip phases** — All gates matter
4. **Track trends** — Monitor coverage over time

---

## Quick Reference

| Phase | Pass Criteria |
|:------|:--------------|
| Build | Zero errors |
| Types | Zero TS errors |
| Lint | Zero errors |
| Tests | All pass |
| Coverage |  80% |
| Security | 0 CRITICAL |

### Verification Command
```bash
pnpm test && pnpm lint && pnpm typecheck
```
