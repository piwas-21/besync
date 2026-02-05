# Performance Profiling Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Performance optimization, bottleneck detection, and monitoring  
> **Updated**: February 5, 2026

---

## Overview

This skill provides performance profiling techniques, bottleneck detection patterns, and optimization strategies for Node.js and React applications.

---

## Node.js Profiling

### CPU Profiling

```bash
# Start with profiling enabled
node --prof src/main.js

# Generate readable output
node --prof-process isolate-*.log > profile.txt
```

### Memory Profiling

```typescript
// Track memory usage
const used = process.memoryUsage();
console.log({
  rss: `${Math.round(used.rss / 1024 / 1024)} MB`,
  heapTotal: `${Math.round(used.heapTotal / 1024 / 1024)} MB`,
  heapUsed: `${Math.round(used.heapUsed / 1024 / 1024)} MB`,
  external: `${Math.round(used.external / 1024 / 1024)} MB`,
});
```

### Heap Snapshots

```typescript
import v8 from 'v8';
import fs from 'fs';

// Take heap snapshot
function takeHeapSnapshot(filename: string) {
  const snapshotStream = v8.writeHeapSnapshot(filename);
  console.log(`Heap snapshot written to ${snapshotStream}`);
}

// Trigger with signal
process.on('SIGUSR2', () => {
  takeHeapSnapshot(`heap-${Date.now()}.heapsnapshot`);
});
```

---

## API Performance

### Response Time Monitoring

```typescript
// Performance interceptor
@Injectable()
export class PerformanceInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Performance');

  intercept(context: ExecutionContext, next: CallHandler) {
    const start = performance.now();
    const request = context.switchToHttp().getRequest();

    return next.handle().pipe(
      tap(() => {
        const duration = performance.now() - start;
        const status = context.switchToHttp().getResponse().statusCode;

        this.logger.log({
          method: request.method,
          url: request.url,
          status,
          duration: `${duration.toFixed(2)}ms`,
        });

        // Alert on slow responses
        if (duration > 1000) {
          this.logger.warn(`Slow response: ${request.url} took ${duration}ms`);
        }
      })
    );
  }
}
```

### Database Query Performance

```typescript
// Prisma query logging
const prisma = new PrismaClient({
  log: [
    { emit: 'event', level: 'query' },
    { emit: 'stdout', level: 'error' },
  ],
});

prisma.$on('query', (e) => {
  if (e.duration > 100) {
    console.warn(`Slow query (${e.duration}ms): ${e.query}`);
  }
});
```

---

## Memory Leak Detection

### Common Leak Patterns

```typescript
// ❌ LEAK: Event listeners not removed
class LeakyService {
  constructor() {
    // This listener is never removed
    process.on('message', this.handleMessage);
  }
}

// ✅ FIXED: Clean up listeners
class FixedService implements OnModuleDestroy {
  private messageHandler = this.handleMessage.bind(this);

  constructor() {
    process.on('message', this.messageHandler);
  }

  onModuleDestroy() {
    process.off('message', this.messageHandler);
  }
}
```

### Detecting Leaks

```bash
# Run with memory inspection
node --inspect src/main.js

# Use Chrome DevTools
# 1. Open chrome://inspect
# 2. Take heap snapshots before/after
# 3. Compare allocations
```

---

## Frontend Performance

### React Profiling

```tsx
import { Profiler } from 'react';

function onRenderCallback(
  id: string,
  phase: 'mount' | 'update',
  actualDuration: number,
  baseDuration: number,
  startTime: number,
  commitTime: number
) {
  console.log({
    component: id,
    phase,
    actualDuration: `${actualDuration.toFixed(2)}ms`,
    baseDuration: `${baseDuration.toFixed(2)}ms`,
  });
}

// Wrap components to profile
<Profiler id="MatchList" onRender={onRenderCallback}>
  <MatchList />
</Profiler>;
```

### Bundle Analysis

```bash
# Analyze bundle size
npx source-map-explorer dist/*.js

# Webpack bundle analyzer
npx webpack-bundle-analyzer stats.json

# Vite bundle visualization
npx vite-bundle-visualizer
```

### Core Web Vitals

```typescript
import { getCLS, getFID, getLCP, getFCP, getTTFB } from 'web-vitals';

// Report to analytics
function sendToAnalytics(metric) {
  const body = JSON.stringify({
    name: metric.name,
    value: metric.value,
    delta: metric.delta,
    id: metric.id,
  });
  navigator.sendBeacon('/analytics', body);
}

getCLS(sendToAnalytics); // Cumulative Layout Shift
getFID(sendToAnalytics); // First Input Delay
getLCP(sendToAnalytics); // Largest Contentful Paint
getFCP(sendToAnalytics); // First Contentful Paint
getTTFB(sendToAnalytics); // Time to First Byte
```

---

## Optimization Techniques

### Caching Strategies

```typescript
// In-memory cache with TTL
const cache = new Map<string, { value: any; expires: number }>();

function getOrSet<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) {
    return Promise.resolve(cached.value);
  }

  return fn().then((value) => {
    cache.set(key, { value, expires: Date.now() + ttlMs });
    return value;
  });
}

// Redis cache decorator
@Injectable()
export class CacheService {
  async getOrSet<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
    const cached = await this.redis.get(key);
    if (cached) return JSON.parse(cached);

    const value = await fn();
    await this.redis.setex(key, ttl, JSON.stringify(value));
    return value;
  }
}
```

### Database Optimization

```typescript
// Pagination for large datasets
const users = await prisma.user.findMany({
  take: 20,
  skip: (page - 1) * 20,
  select: {
    id: true,
    name: true,
    email: true,
    // Don't select fields you don't need
  },
});

// Batch operations
await prisma.user.updateMany({
  where: { lastActiveAt: { lt: thirtyDaysAgo } },
  data: { isActive: false },
});
```

---

## Performance Budgets

### Recommended Limits

| Metric            | Target  | Max   |
| :---------------- | :------ | :---- |
| API Response Time | < 100ms | 500ms |
| Database Query    | < 50ms  | 200ms |
| LCP               | < 2.5s  | 4s    |
| FID               | < 100ms | 300ms |
| CLS               | < 0.1   | 0.25  |
| Bundle Size (JS)  | < 200KB | 500KB |

### Monitoring

```typescript
// Alert on budget violations
const BUDGETS = {
  apiResponse: 500,
  dbQuery: 200,
};

function checkBudget(metric: string, value: number) {
  const budget = BUDGETS[metric];
  if (budget && value > budget) {
    alerting.send(`Performance budget exceeded: ${metric} = ${value}ms`);
  }
}
```

---

## BeSync-Specific Performance

### Anti-Dopamine Performance

- No lazy loading for infinite scroll (we don't use it)
- Intentional loading states (not instant, not slow)
- Connection quality over speed

### Critical Paths

| Path              | Target  |
| :---------------- | :------ |
| `/api/auth/login` | < 200ms |
| `/api/matches`    | < 300ms |
| `/api/profile`    | < 150ms |

---

## Quick Reference

| Metric | Target | Max |
|:-------|:-------|:----|
| API Response | < 100ms | 500ms |
| DB Query | < 50ms | 200ms |
| LCP | < 2.5s | 4s |
| Bundle Size | < 200KB | 500KB |

### Profiling Commands
```bash
node --prof app.js              # CPU profile
node --inspect app.js           # Debug mode
npx source-map-explorer dist/*  # Bundle analysis
```
