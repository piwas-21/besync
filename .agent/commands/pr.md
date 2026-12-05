---
description: Create pull request with auto-generated description from commits and changes. Follows conventional commit standards.
agent: system
---

# /pr Command

> **Platform**: Antigravity AI Kit\
> **Origin**: BeSync Trust-Grade AI Governance\
> **Purpose**: Automated pull request creation with intelligent descriptions\
> **Updated**: February 4, 2026

Create a pull request description based on commits, changes, and context. Submit through the [reviewed BeSync workflow](../../docs/AI-WORKFLOW.md#before-any-push-or-pr) against `piwas-21/besync`. Ordinary changes target `develop`. Only release PRs promote `develop` into `main`.

## Usage

```
/pr [optional title or description]
/pr Create PR for authentication feature
/pr --draft Create draft PR
/pr --target develop Target the integration branch
```

## Examples

```
/pr                                    # Auto-generate from commits
/pr Add phone verification             # With custom title
/pr --draft WIP: Database refactor     # Create draft PR
/pr --target develop                   # Target the integration branch
```

## What This Command Does

1. **Analyze Changes** — Review all commits and file changes since branch divergence
2. **Generate Title** — Create conventional commit-compliant title
3. **Build Description** — Summarize changes, breaking changes, and test coverage
4. **Link Issues** — Auto-link related issues from commit messages
5. **Add Labels** — Suggest appropriate labels based on change type
6. **Create PR** — Submit through the reviewed PR command for `piwas-21/besync`

## Output Format

```markdown
# Pull Request Created

**Title**: feat(auth): implement phone verification with MessageBird

**Description**:

## Summary

- Added phone verification service with MessageBird integration
- Implemented OTP validation with 6-digit codes
- Added rate limiting (3 attempts per hour)

## Changes

- `src/services/PhoneVerificationService.ts` [NEW]
- `src/controllers/AuthController.ts` [MODIFIED]
- `prisma/schema.prisma` [MODIFIED]

## Testing

- ✅ 12 unit tests added
- ✅ 3 integration tests added
- ✅ All tests passing

## Breaking Changes

None

**URL**: https://github.com/piwas-21/besync/pulls
```

## Architectural Principles

| Principle                        | Application                                |
| :------------------------------- | :----------------------------------------- |
| **Trust > Optimization**         | Never force-push without user confirmation |
| **Explainability > Performance** | Clear description of all changes           |
| **Consistency > Speed**          | Follows conventional commit format         |

## When to Use

| Scenario                           | Use /pr? |
| :--------------------------------- | :------- |
| Feature complete, ready for review | ✅ Yes   |
| Bug fix ready for merge            | ✅ Yes   |
| Work in progress (use --draft)     | ✅ Yes   |
| Incomplete work without --draft    | ❌ No    |

## Configuration

Configure in `.agent/config.json`:

```json
{
  "pr": {
    "defaultTarget": "develop",
    "requireTests": true,
    "labelMapping": {
      "feat": ["enhancement"],
      "fix": ["bug"],
      "docs": ["documentation"]
    }
  }
}
```

## Related

- [/git](./git.md) — Smart git operations
- [/review-pr](./review-pr.md) — Review existing PR
- [/code-review](./code-review.md) — Pre-PR code review
