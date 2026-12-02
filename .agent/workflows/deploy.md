---
description: Structured deployment checklist for staging and production releases
---

# /deploy Workflow

> **Purpose**: Structured deployment workflow for staging and production releases  
> **Trigger**: `/deploy [environment]`  
> **Agents**: devops, security-reviewer, code-reviewer

---

## Overview

This workflow provides a structured checklist for deploying to staging and production environments with appropriate verification gates.

---

## Workflow Steps

### Step 1: Pre-Deployment Verification

```markdown
## Pre-Deployment Checklist

### Code Quality

- [ ] All tests pass (`pnpm test`)
- [ ] TypeScript compiles (`pnpm typecheck`)
- [ ] No lint errors (`pnpm lint`)
- [ ] No security vulnerabilities (`pnpm audit`)

### Git Status

- [ ] Feature branch merged to develop
- [ ] Develop branch up to date
- [ ] No uncommitted changes

### Documentation

- [ ] CHANGELOG updated
- [ ] API docs updated
- [ ] Breaking changes documented
```

### Step 2: Environment Selection

```markdown
## Deployment Target

Select environment:

1. **Preview** - From any branch for testing
2. **Staging** - From develop branch
3. **Production** - From main branch

Environment: [user selection]
```

### Step 3: Database Migrations

```markdown
## Database Migrations

### Check for pending migrations

\`\`\`bash
pnpm prisma migrate status
\`\`\`

### Migration Checklist

- [ ] Migrations reviewed for backward compatibility
- [ ] Migrations tested locally
- [ ] Rollback plan documented
- [ ] Data backup taken (if destructive)
```

### Step 4: Environment Variables

```markdown
## Environment Variables

### Verify all required variables are set:

- [ ] DATABASE_URL
- [ ] REDIS_URL
- [ ] JWT_SECRET
- [ ] JWT_REFRESH_SECRET
- [ ] SENTRY_DSN (production only)

### Check for new variables:

Compare .env.example with environment config.
Any missing? Add them before deploying.
```

### Step 5: Build and Deploy

```markdown
## Deployment Execution

### For Vercel:

\`\`\`bash

# Preview deployment

vercel

# Production deployment

vercel --prod
\`\`\`

### For Docker:

\`\`\`bash

# Build image

docker build -t besync/api:${TAG} .

# Push to registry

docker push besync/api:${TAG}

# Deploy to environment

docker compose -f docker-compose.prod.yml up -d
\`\`\`

### Monitor deployment logs for errors
```

### Step 6: Post-Deployment Verification

```markdown
## Post-Deployment Checks

### Health Checks

- [ ] Health endpoint responds: `GET /health`
- [ ] Readiness endpoint responds: `GET /health/ready`
- [ ] API version correct: `GET /api/version`

### Smoke Tests

- [ ] Authentication works (login/register)
- [ ] Core API endpoints respond
- [ ] Database connections healthy
- [ ] Redis connections healthy

### Monitoring

- [ ] No errors in Sentry
- [ ] Response times normal
- [ ] No memory/CPU spikes
```

### Step 7: Rollback Plan

```markdown
## Rollback Procedure (if needed)

### Vercel Rollback:

\`\`\`bash
vercel rollback [deployment-url]
\`\`\`

### Database Rollback:

\`\`\`bash

# If migration failed

pnpm prisma migrate resolve --rolled-back [migration-name]
\`\`\`

### Git Rollback:

\`\`\`bash
git revert HEAD
git push origin main
\`\`\`

### Verify rollback successful:

- [ ] Previous version running
- [ ] All health checks pass
- [ ] Users can access service
```

---

## Environment-Specific Notes

### Staging Deployment

- Automatic from develop branch
- Use for integration testing
- Can have debug logging enabled
- Safe to test new features

### Production Deployment

- Manual approval required
- Only from main branch
- All logging sanitized
- Feature flags reviewed

---

## Deployment Commands

```bash
# Full deployment sequence
pnpm deploy:staging   # Deploy to staging
pnpm deploy:prod      # Deploy to production

# Individual steps
pnpm db:migrate       # Run migrations
pnpm build            # Build application
pnpm test:e2e         # Run E2E tests
```

---

## BeSync Deployment Requirements

### Trust-Grade Compliance

- [ ] Security headers verified
- [ ] Rate limiting enabled
- [ ] Audit logging enabled
- [ ] Error messages sanitized
- [ ] HTTPS enforced

### Pre-Production Checklist

- [ ] Swagger disabled in production
- [ ] Debug endpoints removed
- [ ] Source maps not exposed
- [ ] All secrets rotated
