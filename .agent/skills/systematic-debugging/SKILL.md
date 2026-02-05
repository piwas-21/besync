# Systematic Debugging Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Structured approach to debugging and troubleshooting  
> **Updated**: February 5, 2026

---

## Overview

This skill provides a systematic, scientific approach to debugging software issues. It replaces ad-hoc debugging with a structured methodology that reduces time-to-resolution and prevents regression.

---

## Core Philosophy

> **"Debugging is not guessing—it's hypothesis testing."**

### The Scientific Method for Debugging

```
1. OBSERVE    → Reproduce the issue, collect data
2. HYPOTHESIZE → Form theory about root cause
3. PREDICT    → What would confirm/refute the theory?
4. TEST       → Execute minimal test
5. ANALYZE    → Was hypothesis correct?
6. ITERATE    → Refine or form new hypothesis
```

---

## The 5-Step Debugging Protocol

### Step 1: REPRODUCE ✅

**Goal**: Reliably reproduce the issue before attempting any fix.

```markdown
## Issue Reproduction Checklist

- [ ] Can reproduce issue locally
- [ ] Documented exact steps to reproduce
- [ ] Identified minimum reproduction case
- [ ] Captured error logs/stack traces
- [ ] Noted environment details (Node version, OS, etc.)
```

**Reproduction Template**:

```markdown
### Steps to Reproduce

1. [Exact action 1]
2. [Exact action 2]
3. [Exact action 3]

### Expected Behavior

[What should happen]

### Actual Behavior

[What actually happens]

### Environment

- Node.js: v22.x
- OS: Windows 11
- Browser: Chrome 121
- Branch: develop
- Commit: abc1234
```

### Step 2: ISOLATE 🔍

**Goal**: Narrow down the problem space.

#### Binary Search Debugging

```typescript
// If issue is in a large function, use binary search
async function processData(data: Data[]) {
  // --- CHECKPOINT A ---
  console.log('[DEBUG] Checkpoint A:', { dataLength: data.length });

  const validated = await validateData(data);

  // --- CHECKPOINT B ---
  console.log('[DEBUG] Checkpoint B:', { validatedLength: validated.length });

  const transformed = transformData(validated);

  // --- CHECKPOINT C ---
  console.log('[DEBUG] Checkpoint C:', { transformedLength: transformed.length });

  return await saveData(transformed);
}
```

#### Divide and Conquer

1. Add logging at midpoint
2. Determine which half contains the bug
3. Repeat until isolated to single function/line

### Step 3: DIAGNOSE 🧪

**Goal**: Understand WHY the bug occurs.

#### Common Bug Categories

| Category           | Symptoms                              | Investigation                                    |
| :----------------- | :------------------------------------ | :----------------------------------------------- |
| **Null/Undefined** | `Cannot read property X of undefined` | Check data flow, optional chaining               |
| **Type Mismatch**  | Silent failures, wrong output         | Enable strict TypeScript, add runtime validation |
| **Race Condition** | Intermittent failures                 | Add logging with timestamps, check async flow    |
| **State Mutation** | Unexpected side effects               | Check for shared state, use immutable patterns   |
| **Off-by-One**     | Wrong counts, missing items           | Check loop boundaries, array indices             |
| **Configuration**  | Works locally, fails in prod          | Compare env vars, check config loading           |

#### Diagnostic Questions

```markdown
1. WHEN did this start happening?
   → Check recent commits, deployments

2. WHERE does it happen?
   → Specific endpoint? Browser only? Mobile only?

3. WHO is affected?
   → All users? Specific accounts? Specific roles?

4. WHAT changed?
   → Dependencies? Configuration? Data?

5. HOW often does it occur?
   → Always? Intermittently? Under load?
```

### Step 4: FIX 🔧

**Goal**: Implement minimal, targeted fix.

#### Fix Guidelines

```typescript
// ❌ BAD: Shotgun fix (changing multiple things)
function processUser(user) {
  if (!user) return null; // Added
  if (!user.id) return null; // Added
  if (typeof user.name !== 'string') {
    // Added
    user.name = String(user.name); // Added
  }
  return saveUser(user);
}

// ✅ GOOD: Targeted fix with explanation
function processUser(user: User) {
  // FIX: user.name could be null from legacy migration
  // See: https://github.com/org/repo/issues/123
  const normalizedName = user.name ?? 'Unknown';

  return saveUser({ ...user, name: normalizedName });
}
```

#### Fix Checklist

- [ ] Fix addresses root cause, not just symptoms
- [ ] Fix is minimal and targeted
- [ ] Added regression test for this case
- [ ] Checked for similar issues elsewhere
- [ ] Updated documentation if needed

### Step 5: VERIFY 📋

**Goal**: Confirm fix works and doesn't break anything else.

```bash
# Verification steps
1. pnpm test                    # All tests pass
2. pnpm test:e2e                # E2E tests pass
3. Manual reproduction attempt  # Issue no longer occurs
4. pnpm lint && pnpm typecheck  # No new errors
5. Deploy to staging            # Works in staging
```

---

## Debugging Tools Reference

### Node.js / NestJS

```bash
# Enable debug logging
DEBUG=* pnpm start:dev

# Node inspector
node --inspect src/main.js

# Memory profiling
node --inspect --expose-gc src/main.js
```

### Database Debugging

```typescript
// Enable Prisma query logging
const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
});

// Log slow queries
prisma.$on('query', (e) => {
  if (e.duration > 100) {
    console.warn(`Slow query (${e.duration}ms):`, e.query);
  }
});
```

### Network Debugging

```typescript
// Log all HTTP requests (Axios)
axios.interceptors.request.use((config) => {
  console.log('[HTTP Request]', config.method?.toUpperCase(), config.url);
  return config;
});

axios.interceptors.response.use(
  (response) => {
    console.log('[HTTP Response]', response.status, response.config.url);
    return response;
  },
  (error) => {
    console.error('[HTTP Error]', error.response?.status, error.config.url);
    throw error;
  }
);
```

### Memory Leak Detection

```typescript
// Track object creation
const createdObjects = new WeakSet();
const createUser = (data: UserData) => {
  const user = new User(data);
  createdObjects.add(user);
  console.log('[DEBUG] User created, total tracked:' /* count */);
  return user;
};
```

---

## Common Debugging Scenarios

### Scenario 1: API Returns 500 Error

```markdown
1. CHECK error logs
   → Look for stack trace in server logs

2. REPRODUCE with curl
   → curl -X POST http://localhost:3000/api/users -d '{"email":"test@test.com"}'

3. ADD request logging
   → Log request body, headers, params

4. CHECK database connection
   → Is PostgreSQL running? Connection string correct?

5. VALIDATE input
   → Is the payload in expected format?
```

### Scenario 2: Intermittent Test Failures

```markdown
1. RUN test in isolation
   → pnpm test -- specific-test.spec.ts

2. CHECK for shared state
   → Are tests properly isolated?

3. CHECK for race conditions
   → Add explicit waits, check async handling

4. RUN multiple times
   → pnpm test -- --repeat 10

5. CHECK for time-dependent logic
   → Mock Date.now() in tests
```

### Scenario 3: Works Locally, Fails in Production

```markdown
1. COMPARE environments
   → Node version, environment variables

2. CHECK dependencies
   → Same versions? Any platform-specific deps?

3. CHECK configuration
   → Are all env vars set in production?

4. CHECK database
   → Schema migrations applied? Data differences?

5. CHECK network
   → Firewall? CORS? DNS?
```

---

## Debugging Anti-Patterns

| ❌ Anti-Pattern                       | ✅ Better Approach                     |
| :------------------------------------ | :------------------------------------- |
| Random changes hoping something works | Form hypothesis, test systematically   |
| Debugging in production               | Reproduce locally first                |
| Removing code to "see what happens"   | Add logging to understand flow         |
| Blaming "it worked yesterday"         | Use git bisect to find breaking commit |
| Ignoring warnings                     | Treat warnings as potential bugs       |

---

## Git Bisect for Regression Debugging

```bash
# Start bisect
git bisect start

# Mark current (broken) commit as bad
git bisect bad

# Mark known good commit
git bisect good <commit-sha>

# Git checks out middle commit
# Test if bug exists, then mark:
git bisect good  # or
git bisect bad

# Repeat until git identifies the breaking commit
# When done:
git bisect reset
```

---

## BeSync-Specific Debugging

### Trust-Grade Debugging Checklist

- [ ] Check token validity and blacklist status
- [ ] Verify user permissions for the operation
- [ ] Check rate limiting wasn't triggered
- [ ] Verify email verification status if required
- [ ] Check Redis connection for session data

### Common BeSync Issues

| Issue                | First Check                                 |
| :------------------- | :------------------------------------------ |
| Auth fails           | Token expiry, blacklist, user.emailVerified |
| Matching fails       | User visibility settings, distance filters  |
| Messages not sending | Rate limits, user block status              |
| Photos not loading   | S3 permissions, CDN cache                   |

---

## Quick Reference

| Step | Action |
|:-----|:-------|
| 1 | Reproduce the issue |
| 2 | Isolate the problem |
| 3 | Form hypothesis |
| 4 | Test hypothesis |
| 5 | Apply fix & verify |

### Debugging Commands
```bash
node --inspect src/main.js     # Debug mode
console.log(JSON.stringify(x)) # Deep inspect
git bisect start               # Find bad commit
```
