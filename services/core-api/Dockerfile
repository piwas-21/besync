# Multi-stage Dockerfile for TrueMatch Core API
# Optimized for development, testing, and production

# ============================================
# BASE STAGE
# ============================================
FROM node:20-alpine AS base

WORKDIR /app

# Install dependencies for node-gyp (native modules)
RUN apk add --no-cache python3 make g++

# Copy package files
COPY package*.json ./

# ============================================
# DEVELOPMENT STAGE
# ============================================
FROM base AS development

# Install all dependencies (including devDependencies)
RUN npm ci

# Copy source code
COPY . .

# Expose ports
EXPOSE 3000 9229

# Start in development mode with hot reload
CMD ["npm", "run", "start:dev"]

# ============================================
# TEST STAGE
# ============================================
FROM base AS test

# Install all dependencies
RUN npm ci

# Copy source code
COPY . .

# Run tests with coverage
CMD ["npm", "run", "test:cov"]

# ============================================
# BUILD STAGE
# ============================================
FROM base AS build

# Install all dependencies
RUN npm ci

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Prune dev dependencies
RUN npm prune --production

# ============================================
# PRODUCTION STAGE
# ============================================
FROM node:20-alpine AS production

WORKDIR /app

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy built application
COPY --from=build --chown=nestjs:nodejs /app/dist ./dist
COPY --from=build --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=build --chown=nestjs:nodejs /app/package*.json ./

# Switch to non-root user
USER nestjs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# Start the application
CMD ["node", "dist/main.js"]
