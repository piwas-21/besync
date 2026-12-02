# Antigravity AI Kit — Code Standards

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: TypeScript code quality standards and BeSync-specific conventions  
> **Updated**: February 4, 2026

---

## 🧬 BeSync-Specific Directives (MANDATORY)

### Terminology & Naming

| ❌ Deprecated      | ✅ BeSync Term                     | Semantic Meaning               |
| :----------------- | :--------------------------------- | :----------------------------- |
| `is_match`         | `alignment_score`                  | Float (0.0-1.0), never boolean |
| `matchScore`       | `syncScore` or `alignmentScore`    | Analog, not binary             |
| `MatchingService`  | `AlignmentService` or `SyncEngine` | Core domain service            |
| `getUserMatches()` | `getUserConnections()`             | API method name                |
| `swipe()`          | `pulse()` or `discover()`          | User action                    |

### Core Module Names

These are the **canonical module names** for the BeSync codebase:

| Module             | Domain     | Responsibility             |
| :----------------- | :--------- | :------------------------- |
| `SyncEngine`       | connection | Core alignment algorithm   |
| `PulseManager`     | connection | Focus Pulse decay/state    |
| `ConnectionGraph`  | connection | Neo4j relationship queries |
| `IdentityService`  | identity   | User profiles, auth        |
| `ReputationEngine` | reputation | Loyalty, karma scores      |
| `VaultService`     | safety     | Dealbreaker filtering      |

---

## TypeScript Standards

### Configuration

```json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true
  }
}
```

### Naming Conventions

| Type           | Convention                | Example                                    |
| -------------- | ------------------------- | ------------------------------------------ |
| **Variables**  | camelCase                 | `userProfile`, `syncScore`                 |
| **Constants**  | SCREAMING_SNAKE           | `MAX_DAILY_PULSES`, `API_TIMEOUT`          |
| **Functions**  | camelCase, verb prefix    | `getUserProfile()`, `calculateAlignment()` |
| **Classes**    | PascalCase                | `AlignmentService`, `UserRepository`       |
| **Interfaces** | PascalCase, no "I" prefix | `User`, `SyncResult`                       |
| **Types**      | PascalCase                | `SubscriptionTier`, `ConnectionMode`       |
| **Enums**      | PascalCase, singular      | `UserStatus`, `VerificationType`           |
| **Files**      | kebab-case                | `user-profile.service.ts`                  |
| **Test Files** | `.spec.ts` or `.test.ts`  | `user-profile.service.spec.ts`             |

---

## Code Organization

### Feature Module Structure (NestJS)

```
src/
├── domains/
│   ├── identity/
│   │   ├── controllers/
│   │   │   └── user.controller.ts
│   │   ├── services/
│   │   │   ├── user.service.ts
│   │   │   └── user.service.spec.ts
│   │   ├── repositories/
│   │   │   └── user.repository.ts
│   │   ├── entities/
│   │   │   └── user.entity.ts
│   │   ├── dto/
│   │   │   ├── create-user.dto.ts
│   │   │   └── update-user.dto.ts
│   │   ├── interfaces/
│   │   │   └── user.interface.ts
│   │   ├── guards/
│   │   ├── decorators/
│   │   └── identity.module.ts
```

### React Component Structure

```
src/
├── components/
│   ├── ui/                    # Generic UI components
│   │   ├── Button/
│   │   │   ├── Button.tsx
│   │   │   ├── Button.test.tsx
│   │   │   ├── Button.styles.ts
│   │   │   └── index.ts
│   │   └── Card/
│   ├── features/              # Feature-specific components
│   │   ├── matching/
│   │   │   ├── MatchCard/
│   │   │   └── MatchList/
│   │   └── chat/
├── hooks/
├── stores/
├── services/
└── utils/
```

---

## Function Guidelines

### Size & Complexity

- **Maximum lines**: 30 lines per function (excluding comments)
- **Maximum parameters**: 3 (use object for more)
- **Cyclomatic complexity**: ≤ 10
- **Single responsibility**: One function, one purpose

### Documentation

```typescript
/**
 * Calculates the compatibility score between two users.
 *
 * @param user1 - The first user's profile
 * @param user2 - The second user's profile
 * @returns A score between 0-100 representing compatibility
 *
 * @example
 * const score = calculateCompatibility(user1, user2);
 * // Returns: 85
 *
 * @throws {InvalidProfileError} If either profile is incomplete
 */
export function calculateCompatibility(user1: UserProfile, user2: UserProfile): number {
  // Implementation
}
```

---

## Error Handling

### Custom Error Classes

```typescript
// Base application error
export abstract class AppError extends Error {
  abstract readonly statusCode: number;
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

// Domain-specific errors
export class UserNotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = 'USER_NOT_FOUND';

  constructor(userId: string) {
    super(`User with ID ${userId} was not found`);
  }
}

export class InsufficientPremiumError extends AppError {
  readonly statusCode = 403;
  readonly code = 'INSUFFICIENT_PREMIUM';

  constructor(feature: string) {
    super(`Premium subscription required for: ${feature}`);
  }
}
```

### Error Handling Pattern

```typescript
// Service layer
async function getUser(id: string): Promise<User> {
  const user = await userRepository.findById(id);

  if (!user) {
    throw new UserNotFoundError(id);
  }

  return user;
}

// Controller layer
@Get(':id')
async getUser(@Param('id') id: string): Promise<UserDto> {
  try {
    const user = await this.userService.getUser(id);
    return UserDto.fromEntity(user);
  } catch (error) {
    if (error instanceof UserNotFoundError) {
      throw new NotFoundException(error.message);
    }
    throw error;
  }
}
```

---

## Testing Standards

### Test Structure (AAA Pattern)

```typescript
describe('MatchingService', () => {
  describe('calculateCompatibility', () => {
    it('should return high score for users with matching interests', () => {
      // Arrange
      const user1 = createMockUser({ interests: ['hiking', 'music'] });
      const user2 = createMockUser({ interests: ['hiking', 'cooking'] });

      // Act
      const score = matchingService.calculateCompatibility(user1, user2);

      // Assert
      expect(score).toBeGreaterThan(50);
    });

    it('should throw InvalidProfileError for incomplete profiles', () => {
      // Arrange
      const incompleteUser = createMockUser({ interests: undefined });
      const validUser = createMockUser();

      // Act & Assert
      expect(() => {
        matchingService.calculateCompatibility(incompleteUser, validUser);
      }).toThrow(InvalidProfileError);
    });
  });
});
```

### Test Naming Convention

```
should_[expected behavior]_when_[condition]
```

Examples:

- `should_return_user_when_valid_id_provided`
- `should_throw_error_when_user_not_found`
- `should_calculate_high_score_when_interests_match`

### Coverage Requirements

| Category       | Minimum Coverage |
| -------------- | ---------------- |
| Critical paths | 90%              |
| Business logic | 80%              |
| UI components  | 70%              |
| Utilities      | 90%              |

---

## API Design

### RESTful Conventions

| Operation | Method | Path         | Response     |
| --------- | ------ | ------------ | ------------ |
| List      | GET    | `/users`     | 200 + array  |
| Get one   | GET    | `/users/:id` | 200 + object |
| Create    | POST   | `/users`     | 201 + object |
| Update    | PATCH  | `/users/:id` | 200 + object |
| Replace   | PUT    | `/users/:id` | 200 + object |
| Delete    | DELETE | `/users/:id` | 204          |

### Response Format

```typescript
// Success response
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100
  }
}

// Error response
{
  "success": false,
  "error": {
    "code": "USER_NOT_FOUND",
    "message": "User with ID xyz was not found",
    "details": []
  }
}
```

### Validation (Zod/class-validator)

```typescript
// DTO with validation
export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  @MaxLength(50)
  displayName: string;

  @IsDateString()
  @IsAdult() // Custom validator: must be 18+
  dateOfBirth: string;

  @IsEnum(DatingMode)
  @IsOptional()
  datingMode?: DatingMode;
}
```

---

## Git Commit Standards

### Conventional Commits

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

### Types

| Type       | Description                 |
| ---------- | --------------------------- |
| `feat`     | New feature                 |
| `fix`      | Bug fix                     |
| `docs`     | Documentation only          |
| `style`    | Formatting, no logic change |
| `refactor` | Code restructuring          |
| `test`     | Adding/updating tests       |
| `chore`    | Build, tooling changes      |
| `perf`     | Performance improvement     |
| `security` | Security fix                |

### Examples

```
feat(matching): add compatibility score calculation

Implements multi-dimensional scoring based on:
- Shared interests
- Location proximity
- Dating mode alignment

Closes #123
```

```
fix(auth): prevent token refresh race condition

Multiple concurrent requests were causing token refresh failures.
Added mutex lock to ensure single refresh at a time.

Fixes #456
```

---

## Security Checklist

Before merging any PR, verify:

- [ ] No secrets in code (use environment variables)
- [ ] Input validation on all endpoints
- [ ] Output encoding for XSS prevention
- [ ] SQL injection prevention (parameterized queries)
- [ ] Rate limiting on sensitive endpoints
- [ ] Authentication required where needed
- [ ] Authorization checks for resource access
- [ ] No sensitive data in logs
- [ ] CORS configured correctly
- [ ] Dependencies scanned for vulnerabilities
