---
description: Comprehensive testing workflow covering unit, integration, and E2E tests
---

# /test Workflow

> **Purpose**: Structured testing workflow for quality assurance  
> **Trigger**: `/test [scope]`  
> **Agents**: tdd-guide, code-reviewer

---

## Overview

This workflow provides a structured approach to testing, covering unit tests, integration tests, and end-to-end tests with the testing-patterns skill.

---

## Workflow Steps

### Step 1: Test Scope Selection

```markdown
## What would you like to test?

1. **Unit Tests** - Test individual functions/classes
2. **Integration Tests** - Test module interactions
3. **E2E Tests** - Test full user flows
4. **All Tests** - Run complete test suite
5. **Coverage Report** - Generate coverage analysis
6. **Specific File** - Test a particular file

Selection: [user input]
```

---

## Unit Testing

### Step 2a: Unit Test Execution

```bash
# Run all unit tests
pnpm test

# Run in watch mode
pnpm test:watch

# Run specific file
pnpm test src/modules/auth/auth.service.spec.ts

# Run tests matching pattern
pnpm test --testNamePattern="should authenticate"
```

### Unit Test Checklist

```markdown
## Unit Test Quality Checklist

### Test Structure

- [ ] Tests organized by describe blocks
- [ ] Clear test names (should + behavior)
- [ ] One assertion per test (when possible)
- [ ] Proper setup/teardown

### Coverage

- [ ] Happy path tested
- [ ] Error cases tested
- [ ] Edge cases tested
- [ ] Boundary conditions tested

### Mocking

- [ ] External dependencies mocked
- [ ] Database calls mocked
- [ ] API calls mocked
- [ ] Time-dependent code mocked
```

---

## Integration Testing

### Step 2b: Integration Test Execution

```bash
# Start test database
docker compose -f docker-compose.test.yml up -d

# Run integration tests
pnpm test:integration

# Run with verbose output
pnpm test:integration --verbose
```

### Integration Test Checklist

```markdown
## Integration Test Checklist

### Database Tests

- [ ] Real database connection used
- [ ] Test data properly seeded
- [ ] Cleanup after each test
- [ ] Transaction rollback working

### API Tests

- [ ] HTTP endpoints tested
- [ ] Request validation tested
- [ ] Response format verified
- [ ] Error responses correct

### Module Integration

- [ ] Service to service calls work
- [ ] Event handlers triggered
- [ ] Queue processing works
```

---

## E2E Testing

### Step 2c: E2E Test Execution

```bash
# Start all services
pnpm docker:up

# Run E2E tests
pnpm test:e2e

# Run E2E with UI (Playwright)
pnpm test:e2e -- --ui

# Run specific E2E file
pnpm test:e2e tests/auth.e2e.spec.ts
```

### E2E Test Checklist

```markdown
## E2E Test Checklist

### User Flows

- [ ] Registration flow works
- [ ] Login flow works
- [ ] Core features work
- [ ] Error handling visible

### Cross-Browser (Web)

- [ ] Chrome tested
- [ ] Firefox tested
- [ ] Safari tested (if applicable)

### Mobile (React Native)

- [ ] iOS tested
- [ ] Android tested
```

---

## Coverage Analysis

### Step 2d: Generate Coverage Report

```bash
# Run tests with coverage
pnpm test:cov

# Open coverage report
open coverage/lcov-report/index.html

# Check coverage thresholds
# Configured in jest.config.ts
```

### Coverage Requirements

```markdown
## BeSync Coverage Standards

| Metric     | Minimum | Target |
| :--------- | :------ | :----- |
| Statements | 70%     | 85%    |
| Branches   | 65%     | 80%    |
| Functions  | 70%     | 85%    |
| Lines      | 70%     | 85%    |

### Priority Areas (90%+ coverage)

- Authentication services
- Payment processing
- Data validation
- Security-related code
```

---

## Writing New Tests

### TDD Workflow

```markdown
## Test-Driven Development Steps

1. **Write failing test**
   \`\`\`typescript
   it('should create user with valid data', async () => {
   const result = await service.createUser(validData);
   expect(result.id).toBeDefined();
   });
   \`\`\`

2. **Run test - confirm failure**
   \`\`\`bash
   pnpm test --testNamePattern="should create user"
   \`\`\`

3. **Write minimal implementation**

4. **Run test - confirm pass**

5. **Refactor**

6. **Run tests again - confirm still passing**
```

### Test Templates

```typescript
// Service test template
describe('AuthService', () => {
  let service: AuthService;
  let mockPrisma: MockPrismaService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [AuthService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get(AuthService);
  });

  describe('login', () => {
    it('should return tokens for valid credentials', async () => {
      // Arrange
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);

      // Act
      const result = await service.login(validCredentials);

      // Assert
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    it('should throw for invalid credentials', async () => {
      // Arrange
      mockPrisma.user.findUnique.mockResolvedValue(null);

      // Act & Assert
      await expect(service.login(invalidCredentials)).rejects.toThrow(UnauthorizedException);
    });
  });
});
```

---

## Debugging Failed Tests

```markdown
## Troubleshooting Test Failures

### Common Issues

**Timeout errors**

- Increase timeout: `jest.setTimeout(30000)`
- Check for unresolved promises
- Verify mock implementations

**Database errors**

- Check connection string
- Verify migrations applied
- Check for race conditions

**Flaky tests**

- Add retry logic
- Check for timing dependencies
- Isolate test data

### Debug Commands

\`\`\`bash

# Run with debugging

node --inspect-brk node_modules/.bin/jest --runInBand

# Verbose output

pnpm test --verbose

# Run single test

pnpm test -t "test name"
\`\`\`
```

---

## BeSync Test Requirements

### Trust-Grade Testing

- All authentication flows must have tests
- All data validation must have tests
- All error handling must have tests
- Security-related code requires 90%+ coverage
