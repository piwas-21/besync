# Testing Requirements

> **Priority**: HIGH  
> **Enforcement**: Must fix before commit/merge

---

## 📊 Coverage Requirements

### Minimum: 80% Overall

| Path                 | Minimum Coverage |
| -------------------- | ---------------- |
| Auth/Security        | 90%              |
| Payment/Subscription | 90%              |
| Alignment Engine     | 85%              |
| Business Logic       | 80%              |
| Overall              | 80%              |

---

## 🔄 Test-Driven Development (TDD)

### MANDATORY for Critical Paths

| Category             | TDD Required?  |
| -------------------- | -------------- |
| Authentication       | ✅ MANDATORY   |
| Payment/Subscription | ✅ MANDATORY   |
| Alignment Engine     | ✅ MANDATORY   |
| Safety Agent logic   | ✅ MANDATORY   |
| Business Logic       | ✅ YES         |
| UI Components        | ⚠️ Recommended |

### TDD Workflow

```
1. RED    → Write failing test first
2. GREEN  → Write minimal implementation
3. REFACTOR → Improve while keeping tests green
4. VERIFY → Check coverage (80%+)
```

---

## 🧪 Test Types Required

### 1. Unit Tests (MANDATORY)

Test individual functions and classes in isolation.

```typescript
describe('AlignmentService', () => {
  describe('calculateAlignment', () => {
    it('should return score between 0 and 1', async () => {
      const score = await service.calculateAlignment(user1, user2);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1);
    });
  });
});
```

### 2. Integration Tests (MANDATORY)

Test API endpoints and database operations.

```typescript
describe('AuthController (e2e)', () => {
  it('POST /auth/register should create user', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send(validRegistrationData)
      .expect(201);

    expect(response.body).toHaveProperty('accessToken');
  });
});
```

### 3. E2E Tests (For Critical Flows)

Test complete user journeys with Playwright.

```typescript
test('user can register and login', async ({ page }) => {
  await page.goto('/register');
  await page.fill('[name="email"]', 'test@example.com');
  // ...
  await expect(page).toHaveURL('/dashboard');
});
```

---

## 🎭 Mocking Guidelines

### Mock External Dependencies

```typescript
// Mock Prisma
const mockPrismaService = {
  user: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
};

// Mock HTTP (for Alignment Engine)
const mockHttpService = {
  post: jest.fn().mockReturnValue(
    of({
      data: { alignment_score: 0.85 },
      status: 200,
    })
  ),
};

// Mock Redis
const mockRedisService = {
  get: jest.fn(),
  set: jest.fn(),
};
```

---

## 🚨 Edge Cases You MUST Test

| Category           | Examples                          |
| ------------------ | --------------------------------- |
| **Null/Undefined** | Null input, undefined fields      |
| **Empty**          | Empty string, empty array         |
| **Boundaries**     | Min/max values, exactly at limits |
| **Invalid**        | Wrong type, malformed input       |
| **Failure**        | Network errors, timeouts          |

---

## ❌ Test Anti-Patterns

### ❌ Testing Implementation Details

```typescript
// BAD - Testing internals
expect(repository.save).toHaveBeenCalled();
```

### ✅ Test Observable Behavior

```typescript
// GOOD - Testing outcomes
const user = await userService.findByEmail(dto.email);
expect(user).toBeDefined();
```

### ❌ Tests Depend on Each Other

```typescript
// BAD - Test order matters
it('creates user', () => { ... })  // Must run first
it('finds created user', () => { ... })  // Depends on first
```

### ✅ Independent Tests

```typescript
// GOOD - Each test stands alone
it('finds user', async () => {
  const user = await createTestUser(); // Own setup
  expect(await userService.findById(user.id)).toBeDefined();
});
```

---

## 📋 Test Commands

```bash
# Run all tests
npm run test

# Run with coverage
npm run test -- --coverage

# Watch mode
npm run test -- --watch

# Run specific file
npm run test -- auth.service.spec.ts

# E2E tests
npm run test:e2e
```

---

## ✅ Test Checklist

Before committing:

- [ ] All tests pass
- [ ] Coverage ≥ 80%
- [ ] New code has tests
- [ ] Edge cases covered
- [ ] No flaky tests
- [ ] Tests are independent
