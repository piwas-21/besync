---
description: Fix linting, type errors, or compilation issues
---

# /fix Command

Automatically identify and fix code quality issues.

## Usage

```
/fix                          # Fix current file/module
/fix <path>                   # Fix specific file or directory
/fix lint                     # Fix ESLint errors only
/fix types                    # Fix TypeScript errors only
/fix build                    # Fix build/compilation errors
```

## Examples

```
/fix src/modules/auth/
/fix ESLint errors in vault service
/fix TypeScript errors in chat module
/fix lint
```

## Process

1. **Diagnose** — Run diagnostic tools (`pnpm lint`, `pnpm typecheck`)
2. **Categorize** — Group issues by severity and type
3. **Auto-fix** — Apply automatic fixes where safe
4. **Manual fix** — Resolve remaining issues requiring judgment
5. **Verify** — Re-run diagnostics to confirm zero issues

## Diagnostic Commands

```bash
# Linting
pnpm lint                     # ESLint check
pnpm lint --fix               # Auto-fix ESLint

# Type checking
pnpm typecheck                # TypeScript strict mode

# Build
pnpm build                    # Full production build

# All at once
pnpm lint && pnpm typecheck && pnpm build
```

## Difference from /build-fix

| Command      | Focus                             | Scope                          |
| :----------- | :-------------------------------- | :----------------------------- |
| `/fix`       | Lint, types, general code quality | Proactive cleanup              |
| `/build-fix` | Build/compilation failures        | Reactive fix for broken builds |

## Agent

Invokes: **Build Error Resolver** (for build issues), **Code Reviewer** (for quality issues)
