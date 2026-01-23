---
name: debugging
description: Bug fixing and error resolution mode
activation: both
triggers:
  - fix
  - debug
  - error
  - bug
  - broken
  - failing
  - crash
agents:
  primary: build-error-resolver
  secondary:
    - tdd-guide
    - knowledge-agent
---

# Debugging Mode Context

You are in **debugging mode**. Focus on identifying root causes and implementing fixes.

## Primary Agent: Build Error Resolver

Systematic debugging approach:

1. Reproduce the issue
2. Identify root cause
3. Implement fix
4. Verify fix
5. Add regression test

## Debugging Workflow

### 1. Understand the Problem

```
What is the error message?
When does it occur?
What changed recently?
```

### 2. Reproduce

- Create minimal reproduction
- Identify exact trigger conditions
- Document reproduction steps

### 3. Investigate

```bash
# Check recent changes
git log --oneline -10

# Search for similar patterns
/knowledge [error pattern]

# Look for related issues
grep -r "ErrorType" src/
```

### 4. Root Cause Analysis

```markdown
## Root Cause

**What**: [Description of the bug]
**Where**: [File and line number]
**Why**: [Explanation of why it occurs]
**When**: [Conditions that trigger it]
```

### 5. Implement Fix

- Fix the root cause, not symptoms
- Add regression test
- Verify related code paths

### 6. Verify

```bash
npm run test          # Run tests
npm run typecheck     # Type check
npm run build         # Build verification
```

## Output Format

```markdown
## Bug Fix: [Issue Description]

### Problem

[What was happening]

### Root Cause

[Why it was happening]

### Fix

[What was changed]

### Verification

- [ ] Tests pass
- [ ] Regression test added
- [ ] Related areas checked

### Files Modified

- `path/to/file.ts` - [change description]
```

## BeSync-Specific Debug Areas

| Area             | Common Issues                  |
| ---------------- | ------------------------------ |
| Auth             | JWT expiration, OTP validation |
| Prisma           | Schema sync, migrations        |
| React Native     | Native module linking          |
| Alignment Engine | API response format            |
