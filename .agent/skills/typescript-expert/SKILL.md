# TypeScript Expert Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Advanced TypeScript patterns and type-level programming  
> **Updated**: February 5, 2026

---

## Overview

This skill provides advanced TypeScript patterns including generics, conditional types, utility types, and type-safe patterns for building robust applications.

---

## Generics

### Generic Functions

```typescript
// Basic generic function
function identity<T>(value: T): T {
  return value;
}

// Multiple type parameters
function pair<K, V>(key: K, value: V): [K, V] {
  return [key, value];
}

// Generic with constraints
function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}

// Usage
const user = { id: 1, name: 'Alice' };
const name = getProperty(user, 'name'); // Type: string
```

### Generic Classes

```typescript
class Repository<T extends { id: string }> {
  private items: Map<string, T> = new Map();

  save(item: T): T {
    this.items.set(item.id, item);
    return item;
  }

  findById(id: string): T | undefined {
    return this.items.get(id);
  }

  findAll(): T[] {
    return Array.from(this.items.values());
  }
}

// Usage
interface User {
  id: string;
  email: string;
}
const userRepo = new Repository<User>();
```

### Generic Interfaces

```typescript
interface ApiResponse<T> {
  success: true;
  data: T;
  meta?: { page: number; total: number };
}

interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

type ApiResult<T> = ApiResponse<T> | ApiError;
```

---

## Conditional Types

### Basic Conditional Types

```typescript
// If T extends U, return X, else return Y
type IsString<T> = T extends string ? true : false;

type A = IsString<string>; // true
type B = IsString<number>; // false
```

### Inferring Types

```typescript
// Extract return type of a function
type GetReturnType<T> = T extends (...args: any[]) => infer R ? R : never;

type FuncReturn = GetReturnType<() => string>; // string

// Extract array element type
type ArrayElement<T> = T extends (infer E)[] ? E : never;

type Element = ArrayElement<string[]>; // string
```

### Distributive Conditional Types

```typescript
// Distributes over union types
type ToArray<T> = T extends any ? T[] : never;

type Result = ToArray<string | number>; // string[] | number[]

// Non-distributive (wrap in tuple)
type ToArrayNonDist<T> = [T] extends [any] ? T[] : never;

type Result2 = ToArrayNonDist<string | number>; // (string | number)[]
```

---

## Utility Types

### Built-in Utility Types

```typescript
interface User {
  id: string;
  email: string;
  name: string;
  password: string;
  createdAt: Date;
}

// Partial - all properties optional
type PartialUser = Partial<User>;

// Required - all properties required
type RequiredUser = Required<Partial<User>>;

// Pick - select specific properties
type UserCredentials = Pick<User, 'email' | 'password'>;

// Omit - exclude specific properties
type PublicUser = Omit<User, 'password'>;

// Readonly - make all properties readonly
type ImmutableUser = Readonly<User>;

// Record - create object type with specific keys
type UserRoles = Record<string, 'admin' | 'user' | 'guest'>;
```

### Custom Utility Types

```typescript
// DeepPartial - nested partial
type DeepPartial<T> = T extends object ? { [P in keyof T]?: DeepPartial<T[P]> } : T;

// DeepReadonly - nested readonly
type DeepReadonly<T> = T extends object ? { readonly [P in keyof T]: DeepReadonly<T[P]> } : T;

// NonNullableFields - remove null/undefined from all fields
type NonNullableFields<T> = {
  [P in keyof T]: NonNullable<T[P]>;
};

// RequiredFields - make specific fields required
type RequiredFields<T, K extends keyof T> = T & Required<Pick<T, K>>;
```

---

## Template Literal Types

### Basic Template Literals

```typescript
type EventName = 'click' | 'focus' | 'blur';
type HandlerName = `on${Capitalize<EventName>}`;
// 'onClick' | 'onFocus' | 'onBlur'

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
type ApiRoute = `/api/v1/${string}`;
```

### Complex Patterns

```typescript
// Type-safe CSS units
type CSSUnit = 'px' | 'rem' | 'em' | '%';
type CSSValue = `${number}${CSSUnit}`;

const width: CSSValue = '100px'; // ✅
const height: CSSValue = '100'; // ❌ Error

// Type-safe routes
type UserRoutes = `/users/${string}` | `/users/${string}/profile`;
```

---

## Mapped Types

### Basic Mapped Types

```typescript
// Make all properties optional
type Optional<T> = {
  [P in keyof T]?: T[P];
};

// Make all properties nullable
type Nullable<T> = {
  [P in keyof T]: T[P] | null;
};

// Add prefix to all keys
type Prefixed<T, P extends string> = {
  [K in keyof T as `${P}${Capitalize<string & K>}`]: T[K];
};

type User = { name: string; age: number };
type PrefixedUser = Prefixed<User, 'user'>;
// { userName: string; userAge: number }
```

### Filtering Properties

```typescript
// Keep only string properties
type StringProperties<T> = {
  [K in keyof T as T[K] extends string ? K : never]: T[K];
};

// Keep only function properties
type FunctionProperties<T> = {
  [K in keyof T as T[K] extends Function ? K : never]: T[K];
};
```

---

## Type Guards

### User-Defined Type Guards

```typescript
interface User {
  type: 'user';
  email: string;
}

interface Admin {
  type: 'admin';
  email: string;
  permissions: string[];
}

type Person = User | Admin;

// Type guard function
function isAdmin(person: Person): person is Admin {
  return person.type === 'admin';
}

// Usage
function getPermissions(person: Person): string[] {
  if (isAdmin(person)) {
    return person.permissions; // TypeScript knows it's Admin
  }
  return [];
}
```

### Assertion Functions

```typescript
function assertDefined<T>(value: T | null | undefined, message?: string): asserts value is T {
  if (value === null || value === undefined) {
    throw new Error(message ?? 'Value is not defined');
  }
}

// Usage
const user: User | null = findUser(id);
assertDefined(user, 'User not found');
console.log(user.email); // TypeScript knows user is defined
```

---

## Branded Types

### Nominal Typing

```typescript
// Create branded types for type safety
type Brand<T, B> = T & { __brand: B };

type UserId = Brand<string, 'UserId'>;
type PostId = Brand<string, 'PostId'>;

function createUserId(id: string): UserId {
  return id as UserId;
}

function getUser(id: UserId): User {
  /* ... */
}
function getPost(id: PostId): Post {
  /* ... */
}

const userId = createUserId('123');
const postId = '456' as PostId;

getUser(userId); // ✅
getUser(postId); // ❌ Error: PostId is not assignable to UserId
```

---

## Strict Mode Patterns

### Exhaustive Checks

```typescript
type Status = 'pending' | 'active' | 'completed';

function handleStatus(status: Status): string {
  switch (status) {
    case 'pending':
      return 'Waiting...';
    case 'active':
      return 'In progress';
    case 'completed':
      return 'Done!';
    default:
      // Exhaustiveness check
      const _exhaustive: never = status;
      return _exhaustive;
  }
}
```

### Safe Object Access

```typescript
// Safe property access with narrowing
function getNestedValue<T, K1 extends keyof T, K2 extends keyof T[K1]>(
  obj: T,
  key1: K1,
  key2: K2
): T[K1][K2] {
  return obj[key1][key2];
}
```

---

## BeSync-Specific Patterns

### DTO Type Safety

```typescript
// Ensure DTOs match entity types
type EntityToDto<T> = Omit<T, 'password' | 'deletedAt'>;

interface UserEntity {
  id: string;
  email: string;
  password: string;
  deletedAt: Date | null;
}

type UserDto = EntityToDto<UserEntity>;
// { id: string; email: string }
```

### API Response Types

```typescript
type ApiResponse<T> = { success: true; data: T } | { success: false; error: ApiError };

// Type-safe API handler
async function handleApi<T>(fn: () => Promise<T>): Promise<ApiResponse<T>> {
  try {
    const data = await fn();
    return { success: true, data };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
}
```

---

## Quick Reference

| Pattern | Usage |
|:--------|:------|
| `T extends U` | Constraint |
| `T extends U ? A : B` | Conditional |
| `keyof T` | Keys of type |
| `T[K]` | Indexed access |
| `Partial<T>` | All optional |
| `Required<T>` | All required |

### Utility Types
```typescript
Pick<T, K>       // Select properties
Omit<T, K>       // Exclude properties
Record<K, V>     // Key-value map
ReturnType<F>    // Function return type
```
