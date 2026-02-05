---
description: Improve existing code through refactoring and optimization
---

# /enhance Workflow

> **Purpose**: Systematically improve existing code quality, performance, or maintainability  
> **Triggers**: Code review feedback, performance issues, technical debt reduction

---

## Workflow Steps

### Step 1: Scope Definition

Define what needs enhancement:

```markdown
## Enhancement Scope

**Target**: [File/Module/Feature to enhance]
**Type**: [ ] Refactor [ ] Performance [ ] Security [ ] Accessibility
**Goal**: [What improvement is expected]
**Constraints**: [What should NOT change]
```

### Step 2: Current State Analysis

Analyze the current implementation:

```markdown
## Current State

**Lines of Code**: [Approximate]
**Test Coverage**: [X%]
**Known Issues**:

- [ ] [Issue 1]
- [ ] [Issue 2]

**Performance Baseline** (if applicable):

- Response time: X ms
- Bundle size: X KB
- Memory usage: X MB
```

### Step 3: Enhancement Plan

Create a plan before making changes:

```markdown
## Enhancement Plan

### Changes

1. [ ] [Change 1 - e.g., Extract X into separate function]
2. [ ] [Change 2 - e.g., Add memoization to Y]
3. [ ] [Change 3 - e.g., Replace Z with more efficient algorithm]

### Expected Outcomes

- [ ] Improved readability
- [ ] Better performance (X% faster)
- [ ] Reduced complexity (lower cyclomatic complexity)
- [ ] Higher test coverage
```

### Step 4: Safety Checks

Ensure tests pass before making changes:

```bash
# Run all tests first
pnpm test

# Check types
pnpm typecheck

# Check lint
pnpm lint
```

**Baseline Captured**: All tests passing: [Yes/No]

### Step 5: Incremental Enhancement

Make changes incrementally, testing after each:

```markdown
## Progress Log

### Change 1: [Description]

- [ ] Implementation
- [ ] Tests updated
- [ ] All tests pass

### Change 2: [Description]

- [ ] Implementation
- [ ] Tests updated
- [ ] All tests pass
```

### Step 6: Performance Comparison (if applicable)

Compare before/after metrics:

```markdown
## Performance Comparison

| Metric        | Before | After | Change |
| :------------ | :----- | :---- | :----- |
| Response time | X ms   | Y ms  | -Z%    |
| Bundle size   | X KB   | Y KB  | -Z%    |
| Test coverage | X%     | Y%    | +Z%    |
```

### Step 7: Review & Commit

Final review and commit:

```bash
# Final test run
pnpm test

# Commit with clear message
git commit -m "refactor(scope): description of enhancement

- Change 1
- Change 2
- Change 3

Performance: X% improvement in [metric]"
```

---

## Enhancement Patterns

### Extract Function

```typescript
// Before: Long function with multiple responsibilities
function processData(data) {
  // 50 lines of code
}

// After: Extracted into focused functions
function processData(data) {
  const validated = validateData(data);
  const transformed = transformData(validated);
  return saveData(transformed);
}
```

### Memoization

```typescript
// Before: Recomputes on every render
const result = expensiveCalculation(input);

// After: Cached result
const result = useMemo(() => expensiveCalculation(input), [input]);
```

### Early Returns

```typescript
// Before: Nested conditionals
if (user) {
  if (user.isActive) {
    if (user.hasPermission) {
      return allow();
    }
  }
}
return deny();

// After: Guard clauses
if (!user) return deny();
if (!user.isActive) return deny();
if (!user.hasPermission) return deny();
return allow();
```

---

## Related Resources

- Load skill: `.agent/skills/clean-code/SKILL.md`
- Load skill: `.agent/skills/architecture/SKILL.md`
- See also: `/code-review` command

---

## Quick Reference

```bash
# Measure function complexity
npx escomplex src/file.ts

# Find duplicate code
npx jscpd src/

# Check bundle size
npx source-map-explorer dist/main.js
```
