# Clean Code Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Coding standards and clean code principles  
> **Updated**: February 5, 2026

---

## Overview

This skill provides coding standards and clean code principles for TypeScript/JavaScript development. These guidelines ensure code is readable, maintainable, and aligned with professional software engineering practices.

---

## Core Principles

### 1. Readability First

> "Code is read 10x more than it is written."

```typescript
// ❌ Clever but unclear
const r = u.filter((x) => x.a && !x.d).map((x) => x.n);

// ✅ Clear and readable
const activeUserNames = users
  .filter((user) => user.isActive && !user.isDeleted)
  .map((user) => user.name);
```

### 2. Single Responsibility

Each function/class does ONE thing well.

```typescript
// ❌ Too many responsibilities
async function processUser(userData) {
  validate(userData);
  const user = await saveToDatabase(userData);
  await sendEmail(user.email);
  await updateAnalytics(user.id);
  return user;
}

// ✅ Single responsibility per function
async function createUser(userData: CreateUserDto): Promise<User> {
  const validatedData = this.validateUserData(userData);
  return this.userRepository.create(validatedData);
}

async function onUserCreated(user: User) {
  await this.emailService.sendWelcome(user.email);
  await this.analyticsService.track('user.created', user.id);
}
```

### 3. Don't Repeat Yourself (DRY)

Abstract common patterns.

```typescript
// ❌ Repeated logic
if (user) {
  return { success: true, data: user };
} else {
  return { success: false, error: 'User not found' };
}

if (profile) {
  return { success: true, data: profile };
} else {
  return { success: false, error: 'Profile not found' };
}

// ✅ Abstracted
function wrapResponse<T>(data: T | null, errorMessage: string): ApiResponse<T> {
  if (data) {
    return { success: true, data };
  }
  return { success: false, error: errorMessage };
}

return wrapResponse(user, 'User not found');
return wrapResponse(profile, 'Profile not found');
```

---

## Naming Conventions

### Variables and Constants

```typescript
// Variables: camelCase, descriptive
const userEmail = 'test@example.com';
const isAuthenticated = true;
const maxRetryAttempts = 3;

// Constants: UPPER_SNAKE_CASE
const MAX_PASSWORD_LENGTH = 128;
const API_BASE_URL = 'https://api.besync.app';
const JWT_EXPIRY_SECONDS = 3600;

// Boolean: start with is/has/can/should
const isActive = true;
const hasVerifiedEmail = false;
const canEdit = user.role === 'admin';
const shouldNotify = preferences.notifications;
```

### Functions

```typescript
// Verbs for actions
function createUser() {}
function validatePassword() {}
function sendNotification() {}
function calculateAlignmentScore() {}

// get/set for accessors
function getActiveUsers() {}
function setPreferences() {}

// is/has/can for booleans
function isValid(): boolean {}
function hasPermission(): boolean {}
function canAccessResource(): boolean {}
```

### Classes and Interfaces

```typescript
// PascalCase for classes
class UserService {}
class AuthController {}
class ProfileRepository {}

// Prefix interfaces with 'I' (optional, project-dependent)
interface IUserRepository {}
interface IEmailService {}

// Or use descriptive names without prefix
interface UserRepository {}
interface EmailService {}

// Types: PascalCase
type UserId = string;
type AlignmentScore = number;
type UserRole = 'user' | 'admin' | 'moderator';
```

---

## Function Design

### Small Functions (< 20 lines)

```typescript
// ✅ Small, focused function
function calculateAge(birthDate: Date): number {
  const today = new Date();
  const age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    return age - 1;
  }

  return age;
}
```

### Limited Parameters (Max 3-4)

```typescript
// ❌ Too many parameters
function createUser(email, password, name, age, city, country, interests) {}

// ✅ Use object parameter
interface CreateUserParams {
  email: string;
  password: string;
  name: string;
  age: number;
  location: { city: string; country: string };
  interests?: string[];
}

function createUser(params: CreateUserParams): User {}
```

### Early Returns

```typescript
// ❌ Nested conditionals
function processUser(user) {
  if (user) {
    if (user.isActive) {
      if (user.hasVerifiedEmail) {
        return doSomething(user);
      }
    }
  }
  return null;
}

// ✅ Early returns (Guard clauses)
function processUser(user: User | null) {
  if (!user) return null;
  if (!user.isActive) return null;
  if (!user.hasVerifiedEmail) return null;

  return doSomething(user);
}
```

---

## Error Handling

### Use Specific Exceptions

```typescript
// ❌ Generic error
throw new Error('Failed');

// ✅ Specific, informative exceptions
throw new NotFoundException(`User with ID ${id} not found`);
throw new ValidationException('Email format is invalid');
throw new UnauthorizedException('Token has expired');
```

### Handle Errors at the Right Level

```typescript
// Service layer: throw domain exceptions
class UserService {
  async findById(id: string): Promise<User> {
    const user = await this.repository.findById(id);
    if (!user) {
      throw new UserNotFoundException(id);
    }
    return user;
  }
}

// Controller layer: catch and format
@Get(':id')
async getUser(@Param('id') id: string) {
  try {
    return await this.userService.findById(id);
  } catch (error) {
    if (error instanceof UserNotFoundException) {
      throw new HttpException(error.message, HttpStatus.NOT_FOUND);
    }
    throw error;
  }
}
```

### Async/Await Error Handling

```typescript
// ✅ Proper async error handling
async function fetchUserData(userId: string) {
  try {
    const user = await userService.findById(userId);
    const profile = await profileService.findByUserId(userId);
    return { user, profile };
  } catch (error) {
    logger.error('Failed to fetch user data', { userId, error });
    throw new DataFetchException('Unable to retrieve user data');
  }
}
```

---

## Comments and Documentation

### When to Comment

```typescript
// ✅ Comment WHY, not WHAT
// Using retry with exponential backoff because the external API
// has rate limiting that causes occasional 429 errors
const result = await retryWithBackoff(() => externalApi.call());

// ✅ Complex business logic
// Alignment score is capped at 95 for new users (< 30 days)
// to encourage profile completion. See: ADR-015
if (user.isNew && alignmentScore > 95) {
  alignmentScore = 95;
}

// ❌ Obvious comments (remove these)
// Increment counter by 1
counter++;

// Get user by ID
const user = await getUserById(id);
```

### JSDoc for Public APIs

```typescript
/**
 * Calculates the alignment score between two users based on
 * their profile data and interaction history.
 *
 * @param user1 - First user
 * @param user2 - Second user
 * @returns Alignment score between 0 and 100
 * @throws {InsufficientDataException} If either user lacks required profile data
 */
function calculateAlignmentScore(user1: User, user2: User): number {
  // Implementation
}
```

---

## Code Organization

### File Structure

```typescript
// 1. Imports (grouped by type)
import { Injectable } from '@nestjs/common'; // Framework
import { PrismaService } from '../prisma.service'; // Internal
import type { User, Profile } from '@prisma/client'; // Types

// 2. Constants
const MAX_RESULTS = 50;

// 3. Types/Interfaces
interface UserWithProfile extends User {
  profile: Profile;
}

// 4. Class/Functions
@Injectable()
export class UserService {
  // ...
}
```

### Import Order

```typescript
// 1. Node.js built-ins
import { randomUUID } from 'crypto';
import path from 'path';

// 2. External dependencies
import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

// 3. Internal modules (absolute paths)
import { PrismaService } from '@/infrastructure/database';
import { ConfigService } from '@/config';

// 4. Relative imports
import { UserDto } from './dto/user.dto';
import { USER_EVENTS } from './constants';
```

---

## TypeScript Best Practices

### Use Strict Types

```typescript
// ✅ Strict typing
function processItems(items: ReadonlyArray<Item>): ProcessedItem[] {
  return items.map((item) => process(item));
}

// ❌ Avoid `any`
function processItems(items: any): any {}

// ⚠️ If needed, use `unknown` and type guard
function processUnknown(data: unknown): User {
  if (!isUser(data)) {
    throw new TypeError('Invalid user data');
  }
  return data;
}
```

### Type Guards

```typescript
// Custom type guard
function isUser(value: unknown): value is User {
  return typeof value === 'object' && value !== null && 'id' in value && 'email' in value;
}

// Usage
if (isUser(data)) {
  console.log(data.email); // TypeScript knows data is User
}
```

### Prefer Interfaces for Objects

```typescript
// ✅ Use interface for object shapes
interface UserProfile {
  id: string;
  name: string;
  email: string;
}

// ✅ Use type for unions, primitives, utilities
type UserId = string;
type UserRole = 'admin' | 'user' | 'moderator';
type RequiredUserFields = Pick<User, 'id' | 'email'>;
```

---

## BeSync-Specific Standards

### Trust-Grade Code Requirements

- [ ] All user input validated with Zod/class-validator
- [ ] Sensitive data never logged
- [ ] Error messages don't leak internal details
- [ ] All async operations have proper error handling

### Anti-Dopamine Engineering in Code

```typescript
// ✅ Enforce limits in code
const MAX_CONNECTIONS_PER_DAY = 10;
const MAX_MESSAGES_PER_HOUR = 50;

// ✅ No infinite loops or scroll
function getMatches(userId: string, page: number, limit: number = 20) {
  const maxLimit = Math.min(limit, MAX_RESULTS_PER_PAGE);
  // ...
}
```

---

## Quick Reference

| Principle | Apply |
|:----------|:------|
| Naming | Descriptive, intention-revealing |
| Functions | Single responsibility, < 20 lines |
| Comments | Why, not what |
| DRY | Extract common patterns |
| KISS | Simplest solution first |

### Code Smells to Avoid
- Magic numbers/strings
- Deep nesting (> 3 levels)
- Long parameter lists (> 3)
- God classes
- Premature optimization
