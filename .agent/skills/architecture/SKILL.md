# Architecture Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: System design patterns and architectural principles  
> **Updated**: February 5, 2026

---

## Overview

This skill provides architectural patterns and system design principles for building scalable, maintainable, and secure applications. Aligned with BeSync's Trust-Grade governance model.

---

## Core Architectural Principles

### 1. Separation of Concerns (SoC)

```
┌─────────────────────────────────────────────────┐
│                 Presentation Layer               │
│         (React, React Native, REST API)          │
├─────────────────────────────────────────────────┤
│                Application Layer                 │
│       (Use Cases, Business Logic, DTOs)          │
├─────────────────────────────────────────────────┤
│                  Domain Layer                    │
│       (Entities, Value Objects, Services)        │
├─────────────────────────────────────────────────┤
│              Infrastructure Layer                │
│    (Database, Cache, External Services, Queue)   │
└─────────────────────────────────────────────────┘
```

### 2. Dependency Inversion

- High-level modules don't depend on low-level modules
- Both depend on abstractions (interfaces)
- Details depend on abstractions, not vice versa

```typescript
// ✅ CORRECT: Depend on abstraction
interface IUserRepository {
  findById(id: string): Promise<User | null>;
  save(user: User): Promise<User>;
}

class UserService {
  constructor(private readonly userRepository: IUserRepository) {}
}

// ❌ WRONG: Direct dependency on implementation
class UserService {
  constructor(private readonly prisma: PrismaClient) {}
}
```

### 3. Single Responsibility

Each module/class should have one reason to change.

```typescript
// ❌ WRONG: Mixed responsibilities
class UserController {
  async register(dto: RegisterDto) {
    // Validation
    // Password hashing
    // Database save
    // Email sending
    // Analytics tracking
  }
}

// ✅ CORRECT: Separated responsibilities
class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly emailService: EmailService,
    private readonly analyticsService: AnalyticsService
  ) {}

  async register(dto: RegisterDto) {
    const user = await this.userService.create(dto);
    await this.emailService.sendVerification(user.email);
    await this.analyticsService.track('user.registered', user.id);
    return user;
  }
}
```

---

## Domain-Driven Design (DDD)

### Strategic Design

```
┌─────────────────────────────────────────────────┐
│               BeSync Domain Model                │
├─────────────────┬─────────────────┬─────────────┤
│ Identity Context│Connection Context│Communication│
├─────────────────┼─────────────────┼─────────────┤
│ - User          │ - Match         │ - Message   │
│ - Profile       │ - Alignment     │ - Chat      │
│ - Verification  │ - Preference    │ - Notify    │
│ - Authentication│ - Discovery     │ - Block     │
└─────────────────┴─────────────────┴─────────────┘
```

### Bounded Contexts

- Each context has its own ubiquitous language
- Contexts communicate through well-defined interfaces
- Shared Kernel for common concepts

### Aggregate Design Rules

1. Design small aggregates
2. Reference other aggregates by identity
3. Update only one aggregate per transaction
4. Use eventual consistency across aggregates

```typescript
// User aggregate
class User {
  private readonly id: UserId;
  private email: Email;
  private profile: Profile; // Part of aggregate

  // ✅ Reference by ID, not by object
  private matchIds: MatchId[];
}
```

---

## Module Architecture (NestJS)

### Feature Module Structure

```
src/domains/identity/
├── identity.module.ts           # Module definition
├── controllers/
│   ├── auth.controller.ts       # HTTP layer
│   └── users.controller.ts
├── services/
│   ├── auth.service.ts          # Business logic
│   ├── users.service.ts
│   └── token.service.ts
├── repositories/
│   └── users.repository.ts      # Data access
├── dto/
│   ├── register.dto.ts          # Input validation
│   └── login.dto.ts
├── entities/
│   └── user.entity.ts           # Domain model
├── guards/
│   └── jwt-auth.guard.ts        # Security
└── events/
    └── user-registered.event.ts # Domain events
```

### Module Dependencies

```typescript
@Module({
  imports: [
    // Infrastructure
    CacheModule.register(),

    // Shared
    CommonModule,

    // Domain dependencies
    forwardRef(() => ProfileModule), // Circular reference
  ],
  controllers: [AuthController, UsersController],
  providers: [
    AuthService,
    UsersService,
    TokenService,
    UsersRepository,
    // Event handlers
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
  exports: [UsersService], // Public API
})
export class IdentityModule {}
```

---

## API Architecture

### RESTful Design

```
/api/v1
├── /auth
│   ├── POST /register
│   ├── POST /login
│   ├── POST /refresh
│   └── POST /logout
├── /users
│   ├── GET /{id}
│   └── PATCH /{id}
├── /profiles
│   ├── GET /me
│   ├── PATCH /me
│   └── POST /me/photos
└── /matches
    ├── GET /
    ├── POST /{id}/like
    └── DELETE /{id}
```

### Response Contracts

```typescript
// Standard response wrapper
interface ApiResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

// Error response
interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ValidationError[];
    requestId: string;
  };
}
```

---

## Data Architecture

### Database Schema Design

```
┌─────────────────┐     ┌─────────────────┐
│     users       │     │    profiles     │
├─────────────────┤     ├─────────────────┤
│ id (PK)         │────<│ userId (FK)     │
│ email           │     │ displayName     │
│ passwordHash    │     │ bio             │
│ emailVerified   │     │ birthDate       │
│ createdAt       │     │ location (GIS)  │
└─────────────────┘     └─────────────────┘
         │
         │ 1:n
         ▼
┌─────────────────┐     ┌─────────────────┐
│    sessions     │     │     photos      │
├─────────────────┤     ├─────────────────┤
│ id (PK)         │     │ id (PK)         │
│ userId (FK)     │     │ profileId (FK)  │
│ deviceInfo      │     │ url             │
│ expiresAt       │     │ isPrimary       │
│ createdAt       │     │ order           │
└─────────────────┘     └─────────────────┘
```

### Caching Strategy

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Client    │────>│    Redis    │────>│  PostgreSQL │
│             │<────│   (Cache)   │<────│  (Source)   │
└─────────────┘     └─────────────┘     └─────────────┘

Cache Patterns:
- Cache-Aside: App manages cache
- Write-Through: Write to cache first
- Time-Based Invalidation: TTL
```

---

## Event-Driven Architecture

### Domain Events

```typescript
// Event definition
class UserRegisteredEvent {
  constructor(
    public readonly userId: string,
    public readonly email: string,
    public readonly timestamp: Date
  ) {}
}

// Event handler
@EventsHandler(UserRegisteredEvent)
class UserRegisteredHandler {
  async handle(event: UserRegisteredEvent) {
    await this.emailService.sendWelcome(event.email);
    await this.analyticsService.track('user.registered', event.userId);
  }
}
```

### Message Queue Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Producer   │────>│    Queue    │────>│  Consumer   │
│  (Service)  │     │   (Redis)   │     │  (Worker)   │
└─────────────┘     └─────────────┘     └─────────────┘

Queues:
- email:send        → Email worker
- notification:push → Push worker
- alignment:calc    → Alignment worker
```

---

## Security Architecture

### Authentication Flow

```
┌────────┐     ┌────────┐     ┌────────┐     ┌────────┐
│ Client │────>│  API   │────>│  Auth  │────>│  Redis │
│        │<────│Gateway │<────│Service │<────│(Tokens)│
└────────┘     └────────┘     └────────┘     └────────┘
                   │
                   ▼
              ┌────────┐
              │   DB   │
              │(Users) │
              └────────┘
```

### Security Layers

1. **Transport**: HTTPS/TLS 1.3
2. **Authentication**: JWT + Refresh Token
3. **Authorization**: RBAC + Resource ownership
4. **Input Validation**: Zod/class-validator
5. **Output Encoding**: Response sanitization
6. **Rate Limiting**: Per endpoint, per user

---

## Deployment Architecture

### Environment Tiers

```
┌─────────────────────────────────────────────────┐
│               Production (main)                  │
│  - Auto-scaling, CDN, Multi-region              │
├─────────────────────────────────────────────────┤
│               Staging (develop)                  │
│  - Production copy, E2E tests                   │
├─────────────────────────────────────────────────┤
│               Development (local)                │
│  - Docker Compose, Hot reload                   │
└─────────────────────────────────────────────────┘
```

### Container Architecture

```yaml
services:
  api:
    image: besync/api:latest
    replicas: 3
    ports: ['3000:3000']
    depends_on: [postgres, redis]

  postgres:
    image: postgis/postgis:16-3.5
    volumes: ['db-data:/var/lib/postgresql/data']

  redis:
    image: redis:7-alpine
    volumes: ['redis-data:/data']
```

---

## BeSync-Specific Architecture

### Trust-Grade Requirements

- [ ] All user actions are auditable
- [ ] Sensitive data encrypted at rest
- [ ] PII accessible only via secure APIs
- [ ] Deletion cascades must be complete
- [ ] No data sold or shared with third parties

### Anti-Dopamine Engineering

- Fixed pagination (no infinite scroll)
- Connection quality over quantity
- Mindful notification frequency
- Session boundaries enforced

---

## Quick Reference

| Pattern | Example |
|:--------|:--------|
| DDD Module | `@Module()` with domain folder structure |
| Hexagonal | Adapters  Ports  Core |
| CQRS | Command/Query separation |
| Event Sourcing | Events as source of truth |
| Repository | Data access abstraction |

### File Structure
```
src/modules/{module}/
 domain/          # Entities, value objects
 application/     # Use cases, DTOs
 infrastructure/  # Repositories, adapters
 presentation/    # Controllers, resolvers
```
