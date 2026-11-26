# BeSync Core API Service
# NestJS Modular Monolith following Domain-Driven Design

## Structure

```
src/
├── domains/           # Domain modules (bounded contexts)
│   ├── identity/      # User, Auth, Soul ID, Profile, Verification
│   ├── connection/    # Matching, Vault, Serendipity, Likes, Blocks
│   ├── communication/ # Chat, Slots, Digital Entropy, Notifications
│   ├── reputation/    # Karma Score, Badges, Reviews, Trust
│   ├── subscription/  # Premium, Freeze, Payments, Packages
│   └── safety/        # Reports, Moderation, Bans
├── common/            # Shared utilities, guards, decorators, pipes
├── config/            # Configuration modules
└── main.ts            # Application entry point
```

## Quick Start

```bash
# Install dependencies
npm install

# Run in development mode
npm run start:dev

# Run tests
npm run test

# Build for production
npm run build
```

## Domain Modules

| Module | Responsibility |
|--------|----------------|
| **Identity** | Authentication, user profiles, Soul ID verification |
| **Connection** | Matching engine, The Vault, Serendipity Engine |
| **Communication** | Real-time chat, Slot System, message expiry |
| **Reputation** | Karma scoring, gentleman/lady badges |
| **Subscription** | Premium management, Flex Freeze |
| **Safety** | Content moderation, reporting, bans |

## Tech Stack

- **Framework**: NestJS 10+
- **Language**: TypeScript (strict mode)
- **ORM**: Prisma
- **Validation**: class-validator, Zod
- **Testing**: Jest, Supertest

## Load test

See [load/README.md](load/README.md): `pnpm load:test` runs an autocannon p95 baseline (health, login, discovery feed, chat history) against a running API. Not part of CI.
