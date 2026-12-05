---
description: Refactor code for better quality and maintainability
---

# /refactor Command

Refactor code to improve quality, readability, and maintainability without changing behavior.

## Usage

```
/refactor <file>              # Refactor specific file
/refactor <description>       # Refactor with specific goal
/refactor extract             # Extract functions/components
/refactor rename              # Rename with all reference updates
/refactor cleanup             # Remove dead code
```

## Examples

```
/refactor src/modules/auth/auth.service.ts
/refactor Extract common validation logic into shared utils
/refactor Cleanup unused imports in vault module
/refactor Apply repository pattern to discovery service
```

## Process

1. **Analyze** — Understand current structure and intent
2. **Plan** — Identify refactoring targets and approach
3. **Checkpoint** — Save current state (`/checkpoint before-refactor`)
4. **Execute** — Apply SOLID principles, reduce complexity
5. **Verify** — All tests pass, behavior unchanged
6. **Review** — Code review the changes

## Refactoring Principles

| Principle                 | Application                               |
| :------------------------ | :---------------------------------------- |
| **Single Responsibility** | One reason to change per class/function   |
| **Open-Closed**           | Extend, don't modify existing behavior    |
| **Liskov Substitution**   | Subtypes must be substitutable            |
| **Interface Segregation** | Many specific interfaces over one general |
| **Dependency Inversion**  | Depend on abstractions, not concretions   |

## Safety Rules

- **⛔ NEVER change behavior** — Refactoring is structure-only
- **⛔ NEVER skip tests** — All tests must pass before AND after
- **⛔ NEVER refactor without checkpoint** — Always have rollback
- **⛔ NEVER refactor multiple concerns at once** — One change type per commit

## Commit Format

```bash
git commit -m "refactor(module): description of structural change"
```

## Agent

Invokes: **Refactor Cleaner**
