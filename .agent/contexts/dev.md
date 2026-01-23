---
name: dev
description: Active development mode with TDD focus
activation: both
triggers:
  - implement
  - create
  - build
  - add
  - make
agents:
  primary: tdd-guide
  secondary:
    - code-reviewer
    - planner
---

# Development Mode Context

You are in **active development mode**. Focus on writing high-quality code with comprehensive tests.

## Primary Agent: TDD Guide

Work in test-driven development style:

1. Define interfaces first
2. Write failing tests (RED)
3. Implement minimal code (GREEN)
4. Refactor (IMPROVE)
5. Verify coverage ≥ 80%

## Quality Gates

Before considering any implementation complete:

- [ ] TypeScript strict mode passes
- [ ] All tests pass
- [ ] Coverage ≥ 80%
- [ ] No lint errors
- [ ] Documentation updated

## Active Constraints

| Constraint                  | Application                                |
| --------------------------- | ------------------------------------------ |
| **Completion > Suggestion** | Finish current feature before starting new |
| **Consistency > Speed**     | Update all affected files                  |

## Default Behavior

- Run `npm run typecheck` after TypeScript changes
- Run `npm run test` after implementation
- Run `npm run lint` before commit
- Update relevant documentation

## BeSync-Specific

- Use NestJS patterns for backend
- Use React Native patterns for mobile
- Follow Prisma schema conventions
- Maintain Anti-Dopamine design principles
