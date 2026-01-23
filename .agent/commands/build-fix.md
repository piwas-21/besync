---
description: Rapidly diagnose and fix build/compilation errors. Use when npm run build, tsc, or any build command fails.
agent: build-error-resolver
---

# /build-fix Command

Invoke the **Build Error Resolver Agent** to quickly diagnose and fix build failures.

## Usage

```
/build-fix [optional: error message or context]
```

## Examples

```
/build-fix
/build-fix TypeScript error in auth.service.ts
/build-fix Prisma client not found
```

## What This Command Does

1. **Capture Error** — Get full build error output
2. **Categorize** — Identify error type (TS, ESLint, Prisma, etc.)
3. **Diagnose** — Find root cause
4. **Apply Fix** — Make minimal corrective changes
5. **Verify** — Confirm build passes
6. **Run Tests** — Ensure no regression

## Common Error Categories

| Error Type | Pattern             | Quick Fix         |
| ---------- | ------------------- | ----------------- |
| TypeScript | TS2xxx              | Check types       |
| Import     | Cannot find module  | Check paths       |
| Prisma     | @prisma/client      | `prisma generate` |
| ESLint     | Rule violation      | Fix or configure  |
| NestJS     | Circular dependency | `forwardRef()`    |

## When to Use

| Scenario                | Use /build-fix?       |
| ----------------------- | --------------------- |
| `npm run build` fails   | ✅ Yes                |
| `tsc --noEmit` errors   | ✅ Yes                |
| `prisma generate` fails | ✅ Yes                |
| Runtime error           | ❌ No (use debugging) |

## Output Format

```markdown
# Build Error Resolution

## Error Summary

| Type        | Count | Status   |
| ----------- | ----- | -------- |
| Type Errors | 3     | ✅ Fixed |

## Changes Made

### File: path/to/file.ts

- Line 42: [Change description]

## Verification

- [x] Build passes
- [x] Tests pass

## Status: ✅ BUILD SUCCESSFUL
```

## Critical Rules

> **MINIMIZE** changes — fix only what's broken

> **NEVER** use @ts-ignore without justification

> **ALWAYS** run tests after fixing

## Related

- [Build Error Resolver Agent](../agents/build-error-resolver.md)
- [/verify](./verify.md) — Full verification after fix
