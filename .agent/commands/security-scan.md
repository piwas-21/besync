---
description: Run comprehensive security vulnerability scan. Checks for hardcoded secrets, injection risks, GDPR compliance. Escalates CRITICAL issues to Safety Agent.
agent: security-reviewer
---

# /security-scan Command

Invoke the **Security Reviewer Agent** for comprehensive security vulnerability analysis.

## Usage

```
/security-scan [optional: specific scope]
```

## Examples

```
/security-scan
/security-scan src/auth/
/security-scan --before-deploy
```

## What This Command Does

1. **Scan for Secrets** — Hardcoded API keys, passwords
2. **Check Injection Risks** — SQL, XSS, CSRF
3. **Validate Auth** — JWT, rate limiting, session management
4. **GDPR Compliance** — Data protection requirements
5. **BeSync Specific** — Photo/phone verification security
6. **Generate Report** — Severity-classified findings
7. **Escalate** — Report CRITICAL issues to Safety Agent

## Security Categories

| Category            | Examples           | Severity |
| ------------------- | ------------------ | -------- |
| Exposed Credentials | API keys in code   | CRITICAL |
| Injection           | SQL, XSS, CSRF     | HIGH     |
| Auth Bypass         | Missing validation | HIGH     |
| Data Exposure       | PII logging        | HIGH     |
| Missing Protection  | No rate limit      | MEDIUM   |

## When to Use

| Scenario              | Use /security-scan? |
| --------------------- | ------------------- |
| Before deployment     | ✅ MANDATORY        |
| Before PR (auth code) | ✅ Yes              |
| After adding env vars | ✅ Yes              |
| Regular audit         | ✅ Weekly           |
| UI-only changes       | ⚠️ Optional         |

## Output Format

```markdown
# Security Audit Report

## Summary

| Severity | Count |
| -------- | ----- |
| CRITICAL | 0     |
| HIGH     | 1     |
| MEDIUM   | 3     |

## Findings

### [CRITICAL] Exposed API Key

**File**: src/config.ts:15
**Issue**: OpenAI key hardcoded
**Fix**: Move to environment variable
**Status**: 🔴 IMMEDIATE ACTION

## GDPR Compliance

- [x] Data deletion endpoint
- [x] Consent tracking

## Escalated to Safety Agent

- [Issue if any]
```

## Response Protocol

| Severity | Response                     |
| -------- | ---------------------------- |
| CRITICAL | STOP work, fix immediately   |
| HIGH     | Block deployment, fix in 24h |
| MEDIUM   | Schedule fix                 |
| LOW      | Add to backlog               |

## Critical Rules

> **ALWAYS** escalate CRITICAL to Safety Agent

> **NEVER** deploy with HIGH+ issues

> **ROTATE** any exposed credentials immediately

## Related

- [Security Reviewer Agent](../agents/security-reviewer.md)
- [Safety Agent](../agents/safety-agent.md)
- [/verify](./verify.md) — Includes security check
