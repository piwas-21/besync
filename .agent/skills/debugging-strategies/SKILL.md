---
name: debugging-strategies
description: Systematic debugging approaches for complex problems. 5-step process with common bug patterns.
version: 1.0.0
triggers: [context, debug, error, bug, fix]
---

# Debugging Strategies Skill

> **Purpose**: Apply systematic debugging approaches — never guess, always diagnose.

---

## The 5-Step Debugging Process

### 1. Reproduce

- Create minimal reproduction case
- Document exact steps to trigger the bug
- Note environment details (OS, Node version, browser, Docker state)
- Confirm it's reproducible, not intermittent

### 2. Isolate

```typescript
// Binary search approach:
// Comment out half the code, see if issue persists
// Narrow down to the smallest failing unit
// Check: Is it frontend, backend, database, or infrastructure?
```

**BeSync isolation checklist:**

- [ ] Is Docker running? (`docker compose ps`)
- [ ] Is the API responding? (`curl localhost:3000/api/v1/health`)
- [ ] Is the database connected? (check Prisma client logs)
- [ ] Is Redis available? (check connection logs)

### 3. Identify

- Read error messages **carefully** — they usually tell you the answer
- Check full stack traces — start from the first `at` line in YOUR code
- Review recent git changes (`git diff HEAD~5..HEAD`)
- Check if it's a known pattern (see Common Bug Patterns below)

### 4. Fix

- Make the **minimal** change required
- One fix at a time — never combine multiple fixes
- Don't introduce new issues while fixing
- Write a regression test for the bug

### 5. Verify

- Confirm the fix resolves the original issue
- Test edge cases around the fix
- Run full test suite (`pnpm test`)
- Add regression test to prevent recurrence

---

## Debugging Tools

### Console Debugging

```typescript
// Basic — AVOID in production
console.log('value:', value);

// Better — with service context labels
console.log('[UserService.create]', { email, userId });

// Table format for arrays/objects
console.table(users);

// Timing for performance issues
console.time('api-call');
await fetchData();
console.timeEnd('api-call');
```

### NestJS Logging

```typescript
// ✅ Preferred: Use NestJS Logger (not console.log)
import { Logger } from '@nestjs/common';

private readonly logger = new Logger(AuthService.name);

this.logger.log('User registered', { userId });
this.logger.warn('Token refresh attempted with expired token');
this.logger.error('Database connection failed', error.stack);
```

### Breakpoint Debugging

```typescript
// VS Code debugging
debugger; // Programmatic breakpoint

// Conditional breakpoint in VS Code:
// Right-click line → Add Conditional Breakpoint
// Expression: user.email === 'test@besync.test'
```

---

## Common Bug Patterns (BeSync-Specific)

### Async/Await Issues

```typescript
// ❌ Missing await — returns Promise, not value
const user = getUserById(id);
console.log(user.name); // undefined

// ✅ Fixed
const user = await getUserById(id);
console.log(user.name);
```

### Prisma Relation Issues

```typescript
// ❌ N+1 query — fetches user, then separate query per profile
const users = await prisma.user.findMany();
for (const user of users) {
  const profile = await prisma.profile.findUnique({ where: { userId: user.id } });
}

// ✅ Include relation in single query
const users = await prisma.user.findMany({
  include: { profile: true },
});
```

### JWT / Auth Issues

```typescript
// ❌ Token not refreshed — 401 after expiry
// Check: Is refresh token flow working?
// Check: Is Redis blacklist rejecting valid tokens?
// Check: Is token stored in expo-secure-store (not AsyncStorage)?
```

### WebSocket Issues

```typescript
// ❌ Connection drops silently
// Check: Is heartbeat/ping-pong implemented?
// Check: Is reconnection logic in place?
// Check: Are Socket.IO rooms cleaned up on disconnect?
```

### Docker / Database Issues

```bash
# PostgreSQL connection refused
docker compose ps           # Is postgres container running?
docker compose logs postgres # Check for errors
npx prisma migrate status   # Are migrations applied?

# Redis connection issues
docker compose logs redis    # Check container health
redis-cli ping               # Should return PONG
```

---

## Error Investigation Flow

### Read the Stack Trace

```
Error: Cannot read property 'name' of undefined
    at UserService.getUser (user.service.ts:45:23)  ← START HERE
    at UserController.show (user.controller.ts:28:15)
    at processTicksAndRejections (internal/process/task_queues.js:93:5)
```

### Check Recent Changes

```bash
git log --oneline -10                    # Recent commits
git diff HEAD~5..HEAD -- src/            # Changes in src/
git blame src/services/user.service.ts   # Who changed what
```

---

## Quick Reference: Symptom → Likely Cause

| Symptom                      | Likely Cause                | First Check                     |
| :--------------------------- | :-------------------------- | :------------------------------ |
| `undefined is not an object` | Null reference              | Missing null check or await     |
| `Maximum call stack`         | Infinite recursion          | Circular dependency             |
| `Cannot read property`       | Missing null check          | Optional chaining (`?.`)        |
| `CORS error`                 | Backend CORS config         | `app.enableCors()` settings     |
| `401 Unauthorized`           | Token expired/missing       | JWT expiry, Redis blacklist     |
| `500 Internal Error`         | Unhandled exception         | Check NestJS exception filter   |
| `ECONNREFUSED`               | Service not running         | Docker containers, port mapping |
| `P2002 (Prisma)`             | Unique constraint violation | Duplicate email/username        |
| `P2025 (Prisma)`             | Record not found            | Invalid ID or deleted record    |

---

## BeSync Error Response Pattern

When reporting bugs or fixes, use this format:

```markdown
🔍 **Symptom**: [What happened — user-visible behavior]
🎯 **Root cause**: [Why it happened — technical explanation]
✅ **Fix**: [The solution applied]
🧪 **Regression test**: [Test added to prevent recurrence]
🛡️ **Prevention**: [How to avoid similar issues in future]
```
