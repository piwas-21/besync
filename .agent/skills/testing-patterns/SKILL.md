# Testing Patterns Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Comprehensive testing strategies and patterns  
> **Updated**: February 5, 2026

---

## Overview

This skill provides testing patterns and strategies for Jest/Vitest, covering unit tests, integration tests, E2E tests, and test-driven development (TDD) workflows. Aligned with BeSync's Trust-Grade testing requirements.

---

## Testing Philosophy

### Trust-Grade Testing Pyramid

```
         ╱╲
        ╱  ╲       E2E Tests (5-10%)
       ╱────╲      ↳ Critical user flows
      ╱      ╲
     ╱  Int.  ╲    Integration Tests (20-30%)
    ╱──────────╲   ↳ API, database, services
   ╱            ╲
  ╱  Unit Tests  ╲  Unit Tests (60-70%)
 ╱────────────────╲ ↳ Functions, classes, modules
```

### BeSync Testing Priority

| Category                      | Approach      | Minimum Coverage |
| :---------------------------- | :------------ | :--------------- |
| **Auth, Payments, Alignment** | TDD ✅        | 90%+             |
| **Business Logic**            | Test-First ✅ | 80%+             |
| **UI Components**             | Test-After    | 60%+             |
| **E2E Flows**                 | Per Sprint ✅ | Critical paths   |

---

## Unit Testing Patterns

### AAA Pattern (Arrange, Act, Assert)

```typescript
describe('AuthService', () => {
  describe('validatePassword', () => {
    it('should return true for valid password with all requirements', () => {
      // ARRANGE
      const authService = new AuthService();
      const validPassword = 'SecurePass123!';

      // ACT
      const result = authService.validatePassword(validPassword);

      // ASSERT
      expect(result).toBe(true);
    });

    it('should return false for password without special character', () => {
      // ARRANGE
      const authService = new AuthService();
      const invalidPassword = 'NoSpecialChar123';

      // ACT
      const result = authService.validatePassword(invalidPassword);

      // ASSERT
      expect(result).toBe(false);
    });
  });
});
```

### Mocking Dependencies

```typescript
// Mock external dependencies
jest.mock('../services/email.service');
jest.mock('../repositories/user.repository');

describe('UserService', () => {
  let userService: UserService;
  let mockUserRepository: jest.Mocked<UserRepository>;
  let mockEmailService: jest.Mocked<EmailService>;

  beforeEach(() => {
    mockUserRepository = {
      findById: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
    } as any;

    mockEmailService = {
      sendVerificationEmail: jest.fn(),
    } as any;

    userService = new UserService(mockUserRepository, mockEmailService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should send verification email on registration', async () => {
    // ARRANGE
    const newUser = { id: '1', email: 'test@example.com' };
    mockUserRepository.save.mockResolvedValue(newUser);
    mockEmailService.sendVerificationEmail.mockResolvedValue(undefined);

    // ACT
    await userService.register({ email: 'test@example.com', password: 'Pass123!' });

    // ASSERT
    expect(mockEmailService.sendVerificationEmail).toHaveBeenCalledWith('test@example.com');
    expect(mockEmailService.sendVerificationEmail).toHaveBeenCalledTimes(1);
  });
});
```

### Testing Async Code

```typescript
describe('AlignmentService', () => {
  it('should calculate alignment score asynchronously', async () => {
    const score = await alignmentService.calculateScore(user1, user2);

    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('should handle timeout gracefully', async () => {
    jest.useFakeTimers();

    const scorePromise = alignmentService.calculateScore(user1, user2);

    jest.advanceTimersByTime(5000); // Simulate timeout

    await expect(scorePromise).rejects.toThrow('Calculation timeout');

    jest.useRealTimers();
  });
});
```

---

## Integration Testing

### NestJS Integration Test Setup

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

describe('AuthController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/register', () => {
    it('should register a new user', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'test@example.com',
          password: 'SecurePass123!',
        })
        .expect(201)
        .expect((res) => {
          expect(res.body).toHaveProperty('token');
          expect(res.body.user).toHaveProperty('email', 'test@example.com');
        });
    });

    it('should reject invalid email', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'invalid-email',
          password: 'SecurePass123!',
        })
        .expect(400)
        .expect((res) => {
          expect(res.body.message).toContain('email');
        });
    });
  });
});
```

### Database Integration Tests

```typescript
describe('UserRepository', () => {
  let prisma: PrismaClient;
  let userRepository: UserRepository;

  beforeAll(async () => {
    prisma = new PrismaClient({
      datasources: { db: { url: process.env.TEST_DATABASE_URL } },
    });
    await prisma.$connect();
    userRepository = new UserRepository(prisma);
  });

  beforeEach(async () => {
    // Clean database before each test
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should create and retrieve user', async () => {
    const userData = {
      email: 'test@example.com',
      passwordHash: 'hashed_password',
    };

    const created = await userRepository.create(userData);
    const found = await userRepository.findById(created.id);

    expect(found).not.toBeNull();
    expect(found?.email).toBe(userData.email);
  });
});
```

---

## Test-Driven Development (TDD)

### Red-Green-Refactor Cycle

```
1. RED    → Write failing test first
2. GREEN  → Write minimal code to pass
3. REFACTOR → Improve code, keep tests passing
```

### TDD Example: Password Strength Validator

```typescript
// Step 1: RED - Write failing test
describe('PasswordValidator', () => {
  it('should require minimum 8 characters', () => {
    expect(validatePassword('Short1!')).toBe(false);
    expect(validatePassword('LongEnough1!')).toBe(true);
  });
});

// Step 2: GREEN - Minimal implementation
function validatePassword(password: string): boolean {
  return password.length >= 8;
}

// Step 3: Add more tests, then implement
it('should require uppercase letter', () => {
  expect(validatePassword('nouppercase1!')).toBe(false);
  expect(validatePassword('HasUpper1!')).toBe(true);
});

it('should require number', () => {
  expect(validatePassword('NoNumbers!')).toBe(false);
  expect(validatePassword('HasNumber1!')).toBe(true);
});

it('should require special character', () => {
  expect(validatePassword('NoSpecial1')).toBe(false);
  expect(validatePassword('HasSpecial1!')).toBe(true);
});

// Final implementation
function validatePassword(password: string): boolean {
  if (password.length < 8) return false;
  if (!/[A-Z]/.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  if (!/[!@#$%^&*]/.test(password)) return false;
  return true;
}
```

---

## E2E Testing with Playwright

### Setup

```typescript
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
});
```

### E2E Test Example

```typescript
import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
  test('should register, login, and access profile', async ({ page }) => {
    // Register
    await page.goto('/register');
    await page.fill('[data-testid="email"]', 'e2e@test.com');
    await page.fill('[data-testid="password"]', 'SecurePass123!');
    await page.click('[data-testid="submit"]');

    await expect(page).toHaveURL('/dashboard');

    // Access profile
    await page.click('[data-testid="profile-link"]');
    await expect(page.locator('h1')).toContainText('Profile');

    // Logout
    await page.click('[data-testid="logout"]');
    await expect(page).toHaveURL('/login');
  });
});
```

---

## Test Utilities

### Factory Functions

```typescript
// test/factories/user.factory.ts
import { faker } from '@faker-js/faker';

export function createUserFactory(overrides: Partial<User> = {}): User {
  return {
    id: faker.string.uuid(),
    email: faker.internet.email(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// Usage in tests
const user = createUserFactory({ email: 'specific@email.com' });
```

### Custom Matchers

```typescript
// test/matchers/custom-matchers.ts
expect.extend({
  toBeWithinRange(received: number, floor: number, ceiling: number) {
    const pass = received >= floor && received <= ceiling;
    return {
      pass,
      message: () =>
        `expected ${received} ${pass ? 'not ' : ''}to be within range ${floor} - ${ceiling}`,
    };
  },
});

// Usage
expect(alignmentScore).toBeWithinRange(0, 100);
```

---

## BeSync-Specific Testing Requirements

### Critical Path Coverage

```typescript
// These paths MUST have 100% coverage
const CRITICAL_PATHS = [
  'auth/login',
  'auth/register',
  'auth/refresh-token',
  'verification/phone',
  'verification/photo',
  'payments/subscription',
];
```

### Trust-Grade Test Checklist

- [ ] All auth endpoints have integration tests
- [ ] Token blacklisting tested with Redis
- [ ] Rate limiting tested
- [ ] CORS configuration tested
- [ ] Input validation edge cases covered
- [ ] Error responses documented in tests

---

## Quick Reference Commands

```bash
# Run all tests
pnpm test

# Run with coverage
pnpm test:cov

# Run specific file
pnpm test -- user.service.spec.ts

# Run in watch mode
pnpm test:watch

# Run E2E tests
pnpm test:e2e

# Debug tests
pnpm test:debug
```
