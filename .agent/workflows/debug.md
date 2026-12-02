---
description: Systematic debugging workflow for investigating and resolving issues
---

# /debug Workflow

> **Purpose**: Structured approach to debugging issues using the systematic-debugging skill  
> **Triggers**: Bug reports, error investigation, issue resolution

---

## Workflow Steps

### Step 1: Issue Identification

Gather information about the issue:

- [ ] What is the expected behavior?
- [ ] What is the actual behavior?
- [ ] When did it start happening?
- [ ] Who is affected?

```markdown
## Issue Summary

**Expected**: [What should happen]
**Actual**: [What is happening]
**Environment**: [Dev/Staging/Prod, browser, device]
**First Observed**: [Date/time]
```

### Step 2: Reproduction

Attempt to reproduce the issue locally:

```bash
# Pull latest code
git pull origin develop

# Check for related logs
# Check browser console, server logs, etc.
```

**Minimum Reproduction Case**:

1. [Step 1]
2. [Step 2]
3. [Step 3]
   → Error occurs

### Step 3: Isolation

Narrow down the problem using binary search:

```markdown
## Isolation Checkpoints

- [ ] Is it frontend or backend?
- [ ] Is it data-related or logic-related?
- [ ] Is it environment-specific?
- [ ] Does it occur with all users or specific ones?
```

### Step 4: Hypothesis Formation

Form a theory about the root cause:

```markdown
## Hypothesis

**Theory**: [What you think is causing the issue]
**Evidence**: [What supports this theory]
**Test**: [How to confirm/refute this theory]
```

### Step 5: Fix Implementation

Implement a targeted fix:

```markdown
## Fix Details

**Root Cause**: [What was actually wrong]
**Fix**: [What was changed]
**Files Modified**: [List of files]
```

### Step 6: Verification

Verify the fix:

```bash
# Run relevant tests
pnpm test

# Run E2E if applicable
pnpm test:e2e

# Manual verification
# [Steps to manually verify fix]
```

### Step 7: Regression Prevention

Add test to prevent regression:

```typescript
it('should [expected behavior] (regression test for #123)', () => {
  // Test the specific case that was fixed
});
```

---

## Related Resources

- Load skill: `.agent/skills/systematic-debugging/SKILL.md`
- See also: `/verify` command
- Reference: Git bisect for regression debugging

---

## Quick Commands

```bash
# Check git history for recent changes
git log --oneline -20

# Find breaking commit
git bisect start
git bisect bad HEAD
git bisect good <known-good-commit>

# View error logs
pnpm dev 2>&1 | tee debug.log
```
