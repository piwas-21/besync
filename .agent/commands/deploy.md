---
description: Deployment orchestration with environment management, verification gates, and rollback preparation.
agent: system
---

# /deploy Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Safe deployment orchestration with verification gates  
> **Updated**: February 4, 2026

Orchestrate deployments with pre-flight checks, verification gates, rollback preparation, and multi-environment support.

## Usage

```
/deploy [environment]
/deploy staging                 # Deploy to staging
/deploy production              # Deploy to production (requires approval)
/deploy --dry-run               # Preview deployment steps
/deploy --skip-tests            # Skip tests (dangerous, requires confirmation)
```

## Environments

| Environment | Auto-Deploy            | Approval Required | Rollback Window |
| :---------- | :--------------------- | :---------------- | :-------------- |
| Development | ✅ On push             | No                | Immediate       |
| Staging     | ✅ On merge to develop | No                | 24 hours        |
| Production  | ❌ Manual              | Yes (2 approvers) | 72 hours        |

## What This Command Does

1. **Pre-flight Checks** — Verify build, tests, security
2. **Prepare Rollback** — Tag current state for recovery
3. **Request Approval** — For production environments
4. **Execute Deployment** — Run deployment pipeline
5. **Health Check** — Verify deployment success
6. **Notify Team** — Send deployment notifications
7. **Monitor** — Watch for errors post-deployment

## Output Format

```markdown
# 🚀 Deployment: Production

## Pre-flight Checks

| Check       | Status  | Details           |
| :---------- | :------ | :---------------- |
| Build       | ✅ Pass | v2.3.1 (abc1234)  |
| Tests       | ✅ Pass | 247/247 passing   |
| Coverage    | ✅ Pass | 87.3% (≥80%)      |
| Security    | ✅ Pass | 0 vulnerabilities |
| Lint        | ✅ Pass | 0 errors          |
| Bundle Size | ✅ Pass | 245KB (≤300KB)    |

## Rollback Preparation

- **Current Version**: v2.3.0
- **Rollback Tag**: `rollback/v2.3.0-2026-02-04`
- **Database Migration**: Reversible ✅

## Approval Status

| Approver       | Status      | Time      |
| :------------- | :---------- | :-------- |
| @emredursun    | ✅ Approved | 15:30 UTC |
| CI/CD Pipeline | ✅ Approved | 15:31 UTC |

## Deployment Progress
```

[████████████████████░░░░░░░░░░] 65%

✅ Build artifacts uploaded
✅ Database migrations applied
⏳ Deploying to production servers...
⬚ Running health checks
⬚ Updating CDN cache
⬚ Sending notifications

```

## Post-Deployment

| Check | Result |
|:------|:-------|
| Health endpoint | ✅ 200 OK |
| API response time | ✅ 120ms (< 500ms) |
| Error rate | ✅ 0% (< 1%) |
| Active connections | ✅ 1,234 |

## Deployment Complete

**Version**: v2.3.1
**Environment**: Production
**Duration**: 4m 32s
**Status**: ✅ **Success**

Rollback available for 72 hours via `/rollback production`
```

## Architectural Principles

| Principle                        | Application                        |
| :------------------------------- | :--------------------------------- |
| **Trust > Optimization**         | Never skip verification for speed  |
| **Safety > Growth**              | Rollback always prepared first     |
| **Explainability > Performance** | Clear progress and status          |
| **Consistency > Speed**          | Same pipeline for all environments |

## Pre-flight Requirements

All checks must pass before deployment:

| Check    | Requirement     | Override               |
| :------- | :-------------- | :--------------------- |
| Build    | Must succeed    | Never                  |
| Tests    | All passing     | Never                  |
| Coverage | ≥ 80%           | Requires justification |
| Security | 0 critical/high | Never                  |
| Lint     | 0 errors        | Warnings allowed       |

## Deployment Pipeline

```
┌─────────────────────────────────────────────────────────┐
│                   DEPLOYMENT PIPELINE                    │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────┐    ┌──────────┐    ┌──────────────────┐   │
│  │ Pre-flight│───▶│ Approval │───▶│ Rollback Prep   │   │
│  │ Checks   │    │ (if prod)│    │ (tag + backup)  │   │
│  └──────────┘    └──────────┘    └────────┬─────────┘   │
│                                           │              │
│  ┌──────────┐    ┌──────────┐    ┌───────▼──────────┐   │
│  │ Notify   │◀───│ Health   │◀───│ Deploy          │   │
│  │ Team     │    │ Check    │    │ (blue/green)    │   │
│  └──────────┘    └──────────┘    └──────────────────┘   │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

## Rollback Triggers

Automatic rollback if:

- Health check fails 3 times
- Error rate > 5% within 5 minutes
- Memory usage > 90%
- Manual trigger via `/rollback`

## Configuration

```json
{
  "deploy": {
    "environments": {
      "staging": {
        "branch": "develop",
        "autoApprove": true,
        "healthEndpoint": "/api/health"
      },
      "production": {
        "branch": "main",
        "autoApprove": false,
        "requiredApprovers": 2,
        "healthEndpoint": "/api/health"
      }
    },
    "rollbackWindow": {
      "staging": "24h",
      "production": "72h"
    }
  }
}
```

## Related

- [/rollback](./rollback.md) — Revert deployment
- [/notify](./notify.md) — Deployment notifications
- [/metrics](./metrics.md) — Post-deployment monitoring
- [/verify](./verify.md) — Pre-deployment verification
