# BeSync

> **A high-frequency social connection protocol.**
> Don't just match. Be Sync.

---

## Status

BeSync is in **Faz 0–1 (November 2026)**. The core backend and the Expo mobile app are built and merged: CI, safety (report, block, moderation queue), chat, photo and phone verification, push notifications, Premium via RevenueCat, Sentry, and The Vault. Open work before a closed beta: auth and session hardening (T-015), GDPR deletion and export (T-017b), consent-based analytics (T-011), and Redis for multi-instance deployments (T-012). Launch plan: Amsterdam first, for people seeking a serious relationship aged 25–40.

Task status lives in [docs/tasks/LEDGER.md](./docs/tasks/LEDGER.md). The phase log and remaining human prerequisites live in [PROGRESS.md](./PROGRESS.md).

| | |
| --- | --- |
| **Product** | [besync.app](https://besync.app) |
| **Community** | [besync.club](https://besync.club) |
| **Platforms** | iOS + Android (Expo), web landing page |

---

## What is BeSync?

BeSync is a dating app built around intention rather than endless swiping:

- **The Vault** — encrypted dealbreaker preferences (AES-256-GCM)
- **Intention badge** — members show what they are looking for
- **No auto-renewal** — Premium is sold as fixed 1- or 3-month passes, not a subscription
- **Flex Premium** — pause your pass at any time (enforced on the server)
- **No ads, ever** — no banners, no sponsored profiles, no data selling

---

## Stack

| Layer | Technology |
| --- | --- |
| **Mobile** | Expo SDK 54, React Native, TypeScript |
| **API** | NestJS 11, Fastify 5, Prisma 7, Socket.IO |
| **Data** | PostgreSQL (PostGIS image), Redis |
| **AI** | Python alignment service (`services/ai-service`) |
| **Services** | Cloudflare R2 (photos), AWS Rekognition (selfie check), MessageBird (phone OTP), RevenueCat (purchases), Expo push, Sentry (EU) |
| **Hosting** | Google Cloud, europe-west4 (Netherlands) |

---

## Monorepo Layout

```
besync/
├── apps/
│   ├── mobile/        # Expo React Native app
│   ├── web/           # Landing page (apps/web/landing)
│   └── api/           # README only; the backend is services/core-api
├── services/
│   ├── core-api/      # NestJS API (domains: identity, connection, communication,
│   │                  #   reputation, safety, subscription, notifications)
│   └── ai-service/    # Python alignment engine
├── infrastructure/    # Docker Compose and deployment files
└── docs/              # Product, design and task docs
```

---

## Quick Start

### Prerequisites

- Node.js 20+
- pnpm 9 (the repo pins `pnpm@9.15.0`)
- Docker Desktop (optional, for local PostgreSQL and Redis)
- Git

### Install

Each package has its own lockfile, so install in all three places:

```bash
git clone https://github.com/emredursun/besync.git
cd besync

pnpm install                              # root workspace
cd apps/mobile && pnpm install && cd ../..
cd services/core-api && pnpm install && cd ../..
```

### Core API

```bash
cd services/core-api
cp .env.example .env                      # fill in values; see docs/ENVIRONMENT.md
pnpm prisma:generate                      # generates prisma/generated/ (gitignored)

pnpm typecheck
pnpm lint:check
pnpm test                                 # one file: pnpm test -- src/domains/<path>.spec.ts

# needs infrastructure/docker/.env (copy .env.example and set the passwords; compose has no defaults)
docker compose -f ../../infrastructure/docker/docker-compose.yml --env-file ../../infrastructure/docker/.env up -d postgres redis
pnpm prisma:migrate                       # applies migrations to DATABASE_URL
pnpm start:dev                            # http://localhost:3000/api/v1, Swagger at /docs
```

### Mobile

```bash
cd apps/mobile
cp .env.example .env                      # optional: Sentry and RevenueCat keys
npx tsc --noEmit                          # typecheck; the app has no test suite
pnpm start                                # Expo dev server
```

### AI service

```bash
cd services/ai-service
pytest                                    # uses the local venv/
```

---

## Documentation

| Document | Purpose |
| --- | --- |
| [Task ledger](./docs/tasks/LEDGER.md) | Task status and decisions |
| [Progress](./PROGRESS.md) | Phase status, prerequisites before closed beta |
| [Environment variables](./docs/ENVIRONMENT.md) | Every `.env` variable, production requirements, defaults |
| [Product Requirements](./docs/product_requirements.md) | Full PRD with features |
| [Implementation Plan](./docs/implementation_plan.md) | Technical architecture |
| [Feature Encyclopedia](./docs/feature-encyclopedia.md) | All feature specs |
| [Focus Pulse Design](./docs/feature_focus_pulse_design.md) | Post-launch feature spec |

---

## Contact

- **Support:** admin@besync.app
- **Location:** Netherlands

---

**Last Updated**: November 26, 2026  
**License**: Proprietary - See [LICENSE](./LICENSE)
