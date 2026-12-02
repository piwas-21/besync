# Docker Expert Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Container orchestration and Docker best practices  
> **Updated**: February 5, 2026

---

## Overview

This skill provides Docker best practices, container optimization, and orchestration patterns for development and production environments.

---

## Dockerfile Best Practices

### Multi-Stage Builds

```dockerfile
# Stage 1: Install dependencies
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

# Stage 2: Build application
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build && pnpm prune --prod

# Stage 3: Production image
FROM node:22-alpine AS runner
WORKDIR /app

# Security: Non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nestjs -u 1001
USER nestjs

# Copy only production artifacts
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./

ENV NODE_ENV=production
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

CMD ["node", "dist/main.js"]
```

### Layer Optimization

```dockerfile
# ❌ BAD: Invalidates cache on any change
COPY . .
RUN pnpm install

# ✅ GOOD: Leverage layer caching
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
```

### .dockerignore

```
node_modules
dist
.git
.env*
*.log
.DS_Store
coverage
.github
docs
```

---

## Docker Compose

### Development Environment

```yaml
# docker-compose.yml
version: '3.8'

services:
  api:
    build:
      context: ./backend
      target: deps
    volumes:
      - ./backend:/app
      - /app/node_modules
    ports:
      - '3000:3000'
    environment:
      - NODE_ENV=development
      - DATABASE_URL=postgresql://postgres:postgres@db:5432/besync
      - REDIS_URL=redis://redis:6379
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_started
    command: pnpm start:dev

  db:
    image: postgis/postgis:16-3.5
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: besync
    ports:
      - '5432:5432'
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres']
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - '6379:6379'
    volumes:
      - redis-data:/data

  adminer:
    image: adminer
    ports:
      - '8080:8080'
    depends_on:
      - db

volumes:
  postgres-data:
  redis-data:
```

### Production Environment

```yaml
# docker-compose.prod.yml
version: '3.8'

services:
  api:
    image: besync/api:${TAG:-latest}
    restart: unless-stopped
    ports:
      - '3000:3000'
    environment:
      - NODE_ENV=production
      - DATABASE_URL=${DATABASE_URL}
      - REDIS_URL=${REDIS_URL}
    deploy:
      replicas: 3
      resources:
        limits:
          cpus: '1'
          memory: 512M
    healthcheck:
      test: ['CMD', 'wget', '-q', '--spider', 'http://localhost:3000/health']
      interval: 30s
      timeout: 10s
      retries: 3
```

---

## Container Security

### Security Best Practices

```dockerfile
# Use specific version, not 'latest'
FROM node:22.11.0-alpine

# Update packages
RUN apk update && apk upgrade && apk add --no-cache dumb-init

# Non-root user
RUN addgroup -g 1001 -S app && adduser -S -u 1001 app
USER app

# Use dumb-init for proper signal handling
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dist/main.js"]
```

### Scanning for Vulnerabilities

```bash
# Docker Scout
docker scout cves besync/api:latest

# Trivy
trivy image besync/api:latest

# Snyk
snyk container test besync/api:latest
```

---

## Resource Management

### Container Limits

```yaml
services:
  api:
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 1G
        reservations:
          cpus: '0.5'
          memory: 256M
```

### Node.js Memory

```dockerfile
# Set Node.js memory limit
ENV NODE_OPTIONS="--max-old-space-size=512"
```

---

## Networking

### Custom Networks

```yaml
services:
  api:
    networks:
      - frontend
      - backend

  db:
    networks:
      - backend

networks:
  frontend:
    driver: bridge
  backend:
    driver: bridge
    internal: true # No external access
```

### DNS Resolution

```yaml
# Service discovery by name
DATABASE_URL=postgresql://postgres:postgres@db:5432/besync
# 'db' resolves to the database container
```

---

## Volumes & Persistence

### Named Volumes

```yaml
volumes:
  postgres-data:
    driver: local
  redis-data:
    driver: local

services:
  db:
    volumes:
      - postgres-data:/var/lib/postgresql/data
```

### Bind Mounts (Development)

```yaml
services:
  api:
    volumes:
      - ./src:/app/src:delegated
      - /app/node_modules # Anonymous volume
```

---

## Common Commands

```bash
# Build and run
docker compose up --build

# Run in background
docker compose up -d

# View logs
docker compose logs -f api

# Execute command in container
docker compose exec api pnpm prisma migrate deploy

# Stop and remove
docker compose down

# Remove with volumes
docker compose down -v

# Rebuild specific service
docker compose build --no-cache api

# Scale service
docker compose up -d --scale api=3
```

---

## Image Optimization

### Size Comparison

| Base Image     | Size   |
| :------------- | :----- |
| node:22        | ~1GB   |
| node:22-slim   | ~200MB |
| node:22-alpine | ~130MB |
| distroless     | ~100MB |

### Alpine Best Practices

```dockerfile
FROM node:22-alpine

# Alpine uses musl, some packages need extra deps
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    && rm -rf /var/cache/apk/*
```

---

## BeSync Docker Stack

```
┌─────────────────────────────────────────────┐
│                 Load Balancer               │
│                  (nginx)                    │
└─────────────────┬───────────────────────────┘
                  │
     ┌────────────┼────────────┐
     │            │            │
┌────▼────┐ ┌────▼────┐ ┌────▼────┐
│  API-1  │ │  API-2  │ │  API-3  │
└────┬────┘ └────┬────┘ └────┬────┘
     │           │           │
     └───────────┼───────────┘
                 │
    ┌────────────┼────────────┐
    │            │            │
┌───▼───┐  ┌────▼────┐  ┌────▼────┐
│ Redis │  │PostgreSQL│  │   S3   │
└───────┘  └──────────┘  └────────┘
```

---

## Quick Reference

| Command | Purpose |
|:--------|:--------|
| `docker compose up -d` | Start in background |
| `docker compose logs -f` | Follow logs |
| `docker compose exec api sh` | Shell into container |
| `docker compose down -v` | Stop and remove volumes |

### Dockerfile Layers
```dockerfile
FROM node:22-alpine     # Base image
WORKDIR /app            # Set working directory
COPY package*.json ./   # Copy deps first
RUN pnpm install        # Install deps (cached)
COPY . .                # Copy source
CMD ["node", "dist/main.js"]
```
