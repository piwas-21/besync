---
description: Review existing pull request with comprehensive code analysis, security checks, and improvement suggestions.
agent: code-reviewer
---

# /review-pr Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Comprehensive pull request review and analysis  
> **Updated**: February 4, 2026

Review an existing pull request with comprehensive code analysis, security checks, and actionable improvement suggestions.

## Usage

```
/review-pr [PR number or URL]
/review-pr 42                              # Review PR #42
/review-pr https://github.com/.../pull/42  # Review by URL
/review-pr --focus security                # Focus on security
/review-pr --focus performance             # Focus on performance
```

## Examples

```
/review-pr 42                    # Full review of PR #42
/review-pr 42 --focus security   # Security-focused review
/review-pr 42 --quick            # Quick summary only
/review-pr 42 --approve          # Review and approve if passing
```

## What This Command Does

1. **Fetch PR Details** — Get all commits, changes, and comments
2. **Code Analysis** — Review code quality, patterns, and standards
3. **Security Scan** — Check for vulnerabilities and secrets
4. **Test Coverage** — Verify test coverage for new code
5. **Architecture Review** — Ensure alignment with system architecture
6. **Generate Report** — Produce actionable review summary

## Review Categories

### Code Quality

- Code style and formatting
- Naming conventions
- Code duplication
- Complexity metrics
- Error handling

### Security

- Input validation
- SQL injection risks
- XSS vulnerabilities
- Secrets in code
- Authentication/authorization

### Performance

- N+1 queries
- Memory leaks
- Unnecessary re-renders
- Bundle size impact
- API response times

### Architecture

- SOLID principles
- Design patterns
- Module boundaries
- Dependency management

## Output Format

````markdown
# PR Review: #42 - Add phone verification

## Summary

| Category     | Status     | Issues |
| :----------- | :--------- | :----- |
| Code Quality | ✅ Pass    | 0      |
| Security     | ⚠️ Warning | 2      |
| Performance  | ✅ Pass    | 0      |
| Architecture | ✅ Pass    | 0      |
| Tests        | ✅ Pass    | 0      |

## Security Warnings

### 1. Missing rate limiting (Medium)

**File**: `src/controllers/AuthController.ts:45`

```typescript
// Current: No rate limiting
async verifyOtp(req, res) { ... }

// Suggested: Add rate limiting
@RateLimit({ window: '1h', max: 3 })
async verifyOtp(req, res) { ... }
```
````

### 2. OTP not hashed (Low)

**File**: `src/services/OtpService.ts:23`
Consider hashing OTP before storage.

## Recommendations

1. ✅ Add rate limiting to verification endpoint
2. ✅ Hash OTP before database storage
3. 💡 Consider adding audit logging

## Verdict

**Approve with suggestions** — Security issues are low risk but should be addressed before production.

````

## Architectural Principles

| Principle | Application |
|:----------|:------------|
| **Trust > Optimization** | Never auto-approve without user consent |
| **Safety > Growth** | Security issues always flagged prominently |
| **Explainability > Performance** | Clear explanations for all findings |

## Review Severity Levels

| Level | Description | Action |
|:------|:------------|:-------|
| 🔴 Critical | Security vulnerability, data loss risk | Block merge |
| 🟠 High | Bug likely, poor practice | Request changes |
| 🟡 Medium | Could cause issues | Suggest fix |
| 🟢 Low | Minor improvement | Optional |
| 💡 Info | Best practice suggestion | Consider |

## Configuration

```json
{
  "reviewPr": {
    "autoFetch": true,
    "checkSecurity": true,
    "checkPerformance": true,
    "checkTests": true,
    "minCoverage": 80
  }
}
````

## Related

- [/pr](./pr.md) — Create pull request
- [/git](./git.md) — Git operations
- [/code-review](./code-review.md) — Local code review
- [/security-scan](./security-scan.md) — Deep security analysis
