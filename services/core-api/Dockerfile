# Multi-stage Dockerfile for BeSync Core API
# Optimized for pnpm monorepo, development, testing, and production

# ============================================
# BASE STAGE
# ============================================
FROM node:20-alpine AS base

WORKDIR /app

# Install pnpm and dependencies for node-gyp (native modules)
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
RUN apk add --no-cache python3 make g++

# Copy package files
COPY package.json pnpm-lock.yaml ./

# ============================================
# DEVELOPMENT STAGE
# ============================================
FROM base AS development

# Install all dependencies (including devDependencies)
# core-api has its own pnpm-lock.yaml (see CLAUDE.md), so the install is reproducible.
RUN pnpm install --frozen-lockfile --ignore-scripts

# Copy source code
COPY . .
RUN pnpm prisma:generate

# Expose ports
EXPOSE 3000 9229

# Start in development mode with hot reload
CMD ["pnpm", "run", "start:dev"]

# ============================================
# TEST STAGE
# ============================================
FROM base AS test

# Install all dependencies
RUN pnpm install --frozen-lockfile --ignore-scripts

# Copy source code
COPY . .
RUN pnpm prisma:generate

# Run tests with coverage
CMD ["pnpm", "run", "test:cov"]

# ============================================
# BUILD STAGE
# ============================================
FROM base AS build

# Install all dependencies
RUN pnpm install --frozen-lockfile --ignore-scripts

# Copy source code
COPY . .

# Build the application
RUN pnpm prisma:generate && pnpm run build

# Prune dev dependencies
RUN pnpm prune --prod

# ============================================
# MIGRATE STAGE (one-off job: docker build --target migrate)
# The production image has no Prisma CLI or migrations; this stage does.
# ============================================
FROM base AS migrate

RUN pnpm install --frozen-lockfile --ignore-scripts

COPY prisma ./prisma
COPY prisma.config.ts ./
COPY src/common/config/load-env-files.ts ./src/common/config/load-env-files.ts

# Needs DATABASE_URL in the environment
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ============================================
# PRODUCTION STAGE
# ============================================
FROM node:20-alpine AS production

WORKDIR /app

# Production behaviour: Swagger off, CSP on, strict CORS, no Ethereal mail fallback.
# (The app also treats a missing/unknown NODE_ENV as production.)
ENV NODE_ENV=production

# Install curl for health check
RUN apk add --no-cache curl

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy built application
COPY --from=build --chown=nestjs:nodejs /app/dist ./dist
COPY --from=build --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=build --chown=nestjs:nodejs /app/package.json ./

# Switch to non-root user
USER nestjs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/api/v1/health || exit 1

# Start the application
CMD ["node", "dist/src/main.js"]
