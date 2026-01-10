# Feature Implementation Template

> **Feature Name**: [Name]  
> **Domain**: [identity | connection | communication | reputation | subscription | safety]  
> **Priority**: [P0 | P1 | P2]  
> **Estimated Hours**: [X]

---

## Pre-Implementation Checklist

### Requirements
- [ ] PRD section reviewed: `docs/product_requirements.md`
- [ ] Database schema reviewed: `docs/database-schema.md`
- [ ] Design system reviewed: `.agent/design-system.md` (if UI)
- [ ] Core Promises verified (no violations)

### Domain Identification
- [ ] Primary domain identified
- [ ] Cross-domain dependencies identified
- [ ] API contracts defined

---

## Implementation Plan

### Database Changes
- [ ] Prisma schema updated
- [ ] Migration created
- [ ] Seed data updated (if needed)

### Backend (NestJS)
- [ ] DTOs created (Zod validation)
- [ ] Service layer implemented
- [ ] Controller endpoints created
- [ ] Guards/decorators applied
- [ ] Error handling implemented

### Frontend (React)
- [ ] Components created
- [ ] State management (Zustand) updated
- [ ] API hooks (TanStack Query) created
- [ ] UI matches design system

### Tests
- [ ] Unit tests written
- [ ] Integration tests written
- [ ] E2E scenario defined

---

## Verification Checklist

### Code Quality
- [ ] TypeScript strict mode passes
- [ ] Linting passes
- [ ] No `any` types
- [ ] JSDoc comments added

### Security
- [ ] Input validation implemented
- [ ] Auth/authz checks in place
- [ ] No secrets in code
- [ ] Rate limiting considered

### Performance
- [ ] Database queries optimized
- [ ] Pagination implemented (if list)
- [ ] Caching considered

### Documentation
- [ ] API documentation updated
- [ ] PROGRESS.md updated
- [ ] ADR created (if significant decision)

---

## Commit Message Template

```
feat(<domain>): <description>

- <bullet point 1>
- <bullet point 2>

Closes: #<issue>
```

---

## Post-Implementation

- [ ] PR created to develop
- [ ] Code review requested
- [ ] Tests pass in CI
- [ ] Documentation complete
