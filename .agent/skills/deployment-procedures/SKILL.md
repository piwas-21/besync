# Deployment Procedures Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: CI/CD, deployment strategies, and DevOps patterns  
> **Updated**: February 5, 2026

---

## Overview

This skill provides deployment procedures, CI/CD patterns, and DevOps best practices for containerized applications. Covers Docker, GitHub Actions, Vercel, and cloud deployment strategies.

---

## Deployment Environments

### Environment Matrix

| Environment | Branch      | URL                | Purpose   |
| :---------- | :---------- | :----------------- | :-------- |
| Development | `feature/*` | localhost:3000     | Local dev |
| Preview     | `develop`   | preview.besync.app | Staging   |
| Production  | `main`      | besync.app         | Live      |

### Environment Variables

```bash
# .env.example
NODE_ENV=development|staging|production
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
JWT_SECRET=<secret>
JWT_REFRESH_SECRET=<secret>

# Feature flags
FEATURE_PHONE_VERIFICATION=true
FEATURE_PHOTO_VERIFICATION=true
```

---

## Docker Configuration

### Multi-Stage Dockerfile

```dockerfile
# Stage 1: Dependencies
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

# Stage 2: Builder
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Stage 3: Production
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Security: Run as non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nestjs
USER nestjs

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

EXPOSE 3000
CMD ["node", "dist/main.js"]
```

### Docker Compose (Development)

```yaml
version: '3.8'
services:
  api:
    build:
      context: .
      target: deps
    volumes:
      - .:/app
      - /app/node_modules
    ports:
      - '3000:3000'
    environment:
      - NODE_ENV=development
      - DATABASE_URL=postgresql://postgres:postgres@db:5432/besync
      - REDIS_URL=redis://redis:6379
    depends_on:
      - db
      - redis
    command: pnpm start:dev

  db:
    image: postgis/postgis:16-3.5
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: besync
    volumes:
      - postgres-data:/var/lib/postgresql/data
    ports:
      - '5432:5432'

  redis:
    image: redis:7-alpine
    ports:
      - '6379:6379'
    volumes:
      - redis-data:/data

volumes:
  postgres-data:
  redis-data:
```

---

## GitHub Actions CI/CD

### CI Pipeline

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [develop, main]
  pull_request:
    branches: [develop]

jobs:
  test:
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgis/postgis:16-3.5
        env:
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: besync_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379

    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v2
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'pnpm'

      - run: pnpm install --frozen-lockfile

      - run: pnpm lint
      - run: pnpm typecheck
      - run: pnpm test:cov

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/lcov.info
```

### CD Pipeline

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production

    steps:
      - uses: actions/checkout@v4

      - name: Deploy to Production
        uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: '--prod'
```

---

## Deployment Checklist

### Pre-Deployment

- [ ] All tests pass (`pnpm test`)
- [ ] TypeScript compiles (`pnpm typecheck`)
- [ ] No lint errors (`pnpm lint`)
- [ ] Database migrations tested locally
- [ ] Environment variables documented
- [ ] Feature flags configured

### Deployment

- [ ] Create PR to `main` from `develop`
- [ ] Review CI results
- [ ] Get approval from reviewer
- [ ] Merge PR
- [ ] Monitor deployment logs

### Post-Deployment

- [ ] Verify health endpoint responds
- [ ] Check error monitoring (Sentry)
- [ ] Verify critical paths work
- [ ] Monitor performance metrics
- [ ] Update status page if needed

---

## Rollback Procedures

### Vercel Rollback

```bash
# List recent deployments
vercel ls

# Rollback to previous
vercel rollback <deployment-url>
```

### Database Rollback

```bash
# Revert last migration
pnpm prisma migrate resolve --rolled-back <migration-name>

# Or reset to specific migration
pnpm prisma migrate reset
```

### Git Rollback

```bash
# Revert last commit
git revert HEAD
git push origin main

# Or reset to specific commit (destructive)
git reset --hard <commit-sha>
git push --force-with-lease origin main
```

---

## Monitoring & Alerts

### Health Checks

```typescript
// health.controller.ts
@Get('health')
health() {
  return { status: 'ok', timestamp: new Date().toISOString() };
}

@Get('health/ready')
async readiness() {
  const dbHealthy = await this.checkDatabase();
  const redisHealthy = await this.checkRedis();

  return {
    ready: dbHealthy && redisHealthy,
    checks: { database: dbHealthy, redis: redisHealthy },
  };
}
```

### Error Monitoring (Sentry)

```typescript
// main.ts
import * as Sentry from '@sentry/node';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
});
```

---

## BeSync-Specific Deployment

### Trust-Grade Requirements

- [ ] HTTPS enforced on all endpoints
- [ ] Security headers configured (Helmet)
- [ ] Rate limiting enabled
- [ ] Error messages sanitized
- [ ] Audit logging enabled

### Pre-Production Checklist

- [ ] Remove debug logging
- [ ] Disable Swagger in production
- [ ] Configure CORS whitelist
- [ ] Set secure cookie flags
- [ ] Enable request ID tracking

---

## Quick Reference

| Command | Purpose |
|:--------|:--------|
| `vercel` | Deploy preview |
| `vercel --prod` | Deploy production |
| `docker compose up -d` | Start containers |
| `pnpm prisma migrate deploy` | Run migrations |

### Pre-Deploy Checklist
- [ ] All tests pass
- [ ] Type check passes
- [ ] No lint errors
- [ ] Environment variables set
- [ ] Database migrations ready
