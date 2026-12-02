---
description: Safe rollback procedures with state verification, database migration reversal, and team notification.
agent: system
---

# /rollback Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Safe deployment rollback with verification and recovery  
> **Updated**: February 4, 2026

Execute safe rollback to a previous known-good state with verification, database migration reversal, and team notifications.

## Usage

```
/rollback [environment]
/rollback production            # Rollback production to previous
/rollback staging --version v2.3.0  # Rollback to specific version
/rollback --preview             # Show rollback plan without executing
/rollback --emergency           # Skip confirmations (audit logged)
```

## What This Command Does

1. **Identify Target** — Determine rollback destination
2. **Verify Rollback Point** — Confirm state is restorable
3. **Check Database** — Ensure migrations are reversible
4. **Request Confirmation** — Require explicit approval
5. **Execute Rollback** — Revert to previous state
6. **Verify Recovery** — Run health checks
7. **Notify Team** — Alert on rollback completion
8. **Create Incident** — Log for post-mortem

## Output Format

````markdown
# 🔙 Rollback: Production

## Current State

| Aspect          | Value                   |
| :-------------- | :---------------------- |
| Current Version | v2.3.1                  |
| Deploy Time     | 2026-02-04 15:30 UTC    |
| Uptime          | 2h 15m                  |
| Error Rate      | 5.2% ⚠️ (threshold: 1%) |

## Rollback Target

| Aspect         | Value                |
| :------------- | :------------------- |
| Target Version | v2.3.0               |
| Last Stable    | 2026-02-03 10:00 UTC |
| Stability      | 99.9% uptime         |

## Rollback Plan

### Step 1: Database Migration Reversal

```sql
-- Reverting migration: 20260204_add_mfa_fields
ALTER TABLE "User" DROP COLUMN "mfaEnabled";
ALTER TABLE "User" DROP COLUMN "mfaSecret";
```
````

**Reversible**: ✅ Yes (no data loss)

### Step 2: Application Rollback

- Stop current deployment
- Restore from tag: `rollback/v2.3.0-2026-02-04`
- Restart application servers

### Step 3: Cache Invalidation

- Clear CDN cache
- Invalidate session tokens (optional)

### Step 4: Verification

- Health check endpoint
- Smoke tests
- Error rate monitoring

---

## ⚠️ Confirmation Required

**Impact Assessment**:

- ❌ MFA feature will be unavailable
- ✅ No user data loss
- ✅ Session tokens remain valid

**Type "ROLLBACK PRODUCTION" to confirm:**

````

## Post-Rollback

```markdown
# ✅ Rollback Complete

## Summary

| Aspect | Value |
|:-------|:------|
| From Version | v2.3.1 |
| To Version | v2.3.0 |
| Duration | 3m 45s |
| Status | ✅ Success |

## Health Check

| Check | Result |
|:------|:-------|
| Health endpoint | ✅ 200 OK |
| Error rate | ✅ 0.1% |
| Response time | ✅ 95ms |

## Incident Created

**ID**: INC-2026-02-04-001
**Severity**: P2
**Status**: Investigating
**Link**: [View Incident](...)

## Next Steps

1. 🔍 Investigate root cause of v2.3.1 issues
2. 📋 Create post-mortem document
3. 🔧 Fix issues before re-deployment
````

## Architectural Principles

| Principle                        | Application                                  |
| :------------------------------- | :------------------------------------------- |
| **Trust > Optimization**         | Always verify before rollback                |
| **Safety > Growth**              | Prefer data safety over feature availability |
| **Explainability > Performance** | Full audit trail                             |
| **Consistency > Speed**          | Follow established rollback procedure        |

## Rollback Eligibility

| Condition                       | Eligible   | Notes                  |
| :------------------------------ | :--------- | :--------------------- |
| Within rollback window          | ✅ Yes     | Auto-available         |
| Database migrations reversible  | ✅ Yes     | Safe to proceed        |
| Database migrations destructive | ⚠️ Careful | Data loss warning      |
| No rollback tag available       | ❌ No      | Manual recovery needed |

## Emergency Rollback

For critical outages:

```
/rollback production --emergency
```

- Skips confirmation prompts
- Logs emergency access
- Triggers P1 incident automatically
- Notifies on-call team

## Rollback Window

| Environment | Window | Extension         |
| :---------- | :----- | :---------------- |
| Development | 24h    | Automatic         |
| Staging     | 24h    | On request        |
| Production  | 72h    | Requires approval |

## Related

- [/deploy](./deploy.md) — Deployment command
- [/notify](./notify.md) — Team notifications
- [/metrics](./metrics.md) — Health monitoring
