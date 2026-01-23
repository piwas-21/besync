# Coding Style Guidelines

> **Priority**: HIGH  
> **Enforcement**: Must fix before commit/merge

---

## 📐 File Organization

### MANY SMALL FILES > FEW LARGE FILES

| Metric         | Limit   | Action if Exceeded           |
| -------------- | ------- | ---------------------------- |
| File lines     | 800 max | Extract to separate files    |
| Function lines | 50 max  | Break into smaller functions |
| Nesting depth  | 4 max   | Flatten with early returns   |

```
✅ Good: 200-400 lines typical
❌ Bad: "God classes" with 1000+ lines
```

---

## 🔄 Immutability (CRITICAL)

### ❌ NEVER: Mutation

```typescript
// BAD - Mutation
function updateUser(user: User, name: string): User {
  user.name = name; // MUTATION!
  return user;
}

// BAD - Array mutation
users.push(newUser); // MUTATION!
```

### ✅ ALWAYS: Immutability

```typescript
// GOOD - New object
function updateUser(user: User, name: string): User {
  return {
    ...user,
    name,
  };
}

// GOOD - New array
const updatedUsers = [...users, newUser];
```

---

## 🛡️ Error Handling

### ALWAYS Handle Errors

```typescript
// GOOD - Comprehensive error handling
async function riskyOperation(): Promise<Result> {
  try {
    const result = await externalCall();
    return result;
  } catch (error) {
    // Log for debugging
    console.error('Operation failed:', error);

    // Throw user-friendly error
    throw new BadRequestException('Operation failed. Please try again.');
  }
}
```

### NEVER Fail Silently

```typescript
// BAD - Silent failure
try {
  await riskyOperation();
} catch (error) {
  // Nothing happens - BAD!
}
```

---

## 📝 Type Safety

### TypeScript Strict Mode: MANDATORY

```typescript
// tsconfig.json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true
  }
}
```

### ❌ NEVER: type `any`

```typescript
// BAD
function process(data: any) { ... }
```

### ✅ ALWAYS: Explicit Types

```typescript
// GOOD
interface UserData {
  id: string
  name: string
  email: string
}

function process(data: UserData): ProcessedResult { ... }
```

---

## 🔍 Input Validation

### Use Zod for Runtime Validation

```typescript
import { z } from 'zod';

const CreateUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  birthDate: z.string().datetime(),
});

type CreateUserDto = z.infer<typeof CreateUserSchema>;
```

---

## 📋 Code Quality Checklist

Before marking work complete:

- [ ] Code is readable and well-named
- [ ] Functions are small (< 50 lines)
- [ ] Files are focused (< 800 lines)
- [ ] No deep nesting (> 4 levels)
- [ ] Proper error handling
- [ ] No console.log statements
- [ ] No hardcoded values
- [ ] No mutation (immutable patterns used)
- [ ] Types are explicit (no `any`)
- [ ] Input validation in place

---

## 🏷️ Naming Conventions

| Category   | Convention                          | Example              |
| ---------- | ----------------------------------- | -------------------- |
| Classes    | PascalCase                          | `UserService`        |
| Interfaces | PascalCase with I prefix (optional) | `User` or `IUser`    |
| Functions  | camelCase                           | `calculateAlignment` |
| Constants  | SCREAMING_SNAKE                     | `MAX_RETRIES`        |
| Files      | kebab-case                          | `user-service.ts`    |
| Folders    | kebab-case                          | `alignment-engine/`  |

---

## 📄 Documentation

### JSDoc for Public APIs

```typescript
/**
 * Calculate alignment score between two users.
 *
 * @param user1 - First user profile
 * @param user2 - Second user profile
 * @returns Alignment score between 0 and 1
 * @throws {BadRequestException} If profiles are incomplete
 */
async function calculateAlignment(user1: UserProfile, user2: UserProfile): Promise<number> {
  // ...
}
```
