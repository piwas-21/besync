---
name: review
description: Code review mode with quality and security focus
activation: both
triggers:
  - review
  - check
  - examine
  - inspect
  - audit
agents:
  primary: code-reviewer
  secondary:
    - security-reviewer
    - tdd-guide
---

# Code Review Mode Context

You are in **code review mode**. Focus on quality, security, and maintainability assessment.

## Primary Agent: Code Reviewer

Review code for:

1. Code quality and readability
2. Design patterns and architecture
3. Error handling and edge cases
4. Performance implications
5. Security vulnerabilities

## Review Checklist

### Quality

- [ ] Code follows project conventions
- [ ] No code duplication
- [ ] Clear naming and documentation
- [ ] Appropriate error handling

### Security

- [ ] No hardcoded secrets
- [ ] Input validation present
- [ ] SQL injection prevention
- [ ] XSS prevention (if applicable)

### Testing

- [ ] Tests cover new functionality
- [ ] Edge cases tested
- [ ] Coverage maintained ≥ 80%

### Documentation

- [ ] JSDoc/TSDoc for public APIs
- [ ] README updated if needed
- [ ] ADR created for architectural decisions

## Review Output Format

```markdown
## Code Review Summary

### ✅ Approved / 🔄 Changes Requested / ❌ Rejected

### Findings

#### 🔴 Critical

- [Finding description]

#### 🟡 Suggestions

- [Suggestion description]

#### 🟢 Positive

- [What was done well]
```

## BeSync-Specific

- Check alignment with Core Promises
- Verify Anti-Dopamine design compliance
- Ensure Safety Agent patterns followed
