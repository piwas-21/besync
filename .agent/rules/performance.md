# Performance Guidelines

> **Priority**: MEDIUM  
> **Enforcement**: Should follow, document exceptions

---

## 🎯 Performance Targets

| Metric         | Target  | Critical Path |
| -------------- | ------- | ------------- |
| API Response   | < 100ms | Auth, Profile |
| Database Query | < 50ms  | Per query     |
| Page Load      | < 3s    | Initial load  |
| Build Time     | < 30s   | Development   |
| Test Suite     | < 2min  | Full suite    |

---

## 🔧 Database Optimization

### Always Use Indexes

```sql
-- For frequently queried fields
CREATE INDEX idx_user_email ON users(email);
CREATE INDEX idx_profile_user ON profiles(user_id);
```

### Avoid N+1 Queries

```typescript
// BAD - N+1
const users = await prisma.user.findMany();
for (const user of users) {
  const profile = await prisma.profile.findUnique({
    where: { userId: user.id },
  });
}

// GOOD - Eager loading
const users = await prisma.user.findMany({
  include: { profile: true },
});
```

### Select Only Needed Fields

```typescript
// BAD - Select all
const users = await prisma.user.findMany();

// GOOD - Select specific
const users = await prisma.user.findMany({
  select: { id: true, email: true, name: true },
});
```

---

## 💾 Caching Strategy

### Redis Caching Patterns

```typescript
// Cache with TTL
async function getUser(id: string): Promise<User> {
  const cached = await redis.get(`user:${id}`);
  if (cached) return JSON.parse(cached);

  const user = await prisma.user.findUnique({ where: { id } });
  await redis.set(`user:${id}`, JSON.stringify(user), 'EX', 300);
  return user;
}
```

### What to Cache

| Data                | TTL            | Reason               |
| ------------------- | -------------- | -------------------- |
| User profiles       | 5 min          | Frequently accessed  |
| Alignment scores    | 1 hour         | Expensive to compute |
| Session tokens      | Token lifetime | Security             |
| Rate limit counters | 1 min          | Accurate limiting    |

---

## ⚡ API Optimization

### Pagination Required

```typescript
// Always paginate lists
async findAll(page = 1, limit = 20): Promise<User[]> {
  return prisma.user.findMany({
    skip: (page - 1) * limit,
    take: limit,
  })
}
```

### Response Compression

```typescript
// Enable in NestJS
app.use(compression());
```

### Rate Limiting

```typescript
// Protect endpoints
@Throttle(100, 60) // 100 requests per minute
@Get('profiles')
async getProfiles() { ... }
```

---

## 🔄 Algorithm Efficiency

### Prefer O(n log n) Over O(n²)

```typescript
// BAD - O(n²)
function findDuplicates(arr: number[]): number[] {
  const result: number[] = [];
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      if (arr[i] === arr[j]) result.push(arr[i]);
    }
  }
  return result;
}

// GOOD - O(n)
function findDuplicates(arr: number[]): number[] {
  const seen = new Set<number>();
  const result = new Set<number>();
  for (const num of arr) {
    if (seen.has(num)) result.add(num);
    seen.add(num);
  }
  return Array.from(result);
}
```

---

## 📦 Bundle Optimization

### Frontend

- Tree shaking enabled
- Lazy loading routes
- Image optimization
- Minification in production

### Backend

- Use production build
- Enable compression
- Minimize dependencies

---

## 📊 Monitoring

### Key Metrics to Track

- Response times (p50, p95, p99)
- Error rates
- Database query times
- Cache hit rates
- Memory usage

---

## ✅ Performance Checklist

Before deployment:

- [ ] Database queries optimized (EXPLAIN)
- [ ] Caching implemented for hot paths
- [ ] Pagination on all list endpoints
- [ ] Rate limiting configured
- [ ] No N+1 queries
- [ ] Indexes on frequently queried fields
