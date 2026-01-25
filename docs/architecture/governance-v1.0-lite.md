# BeSync v1.0 "Trust-Grade Lite" Architecture (MVP Edition)

> **Status**: ✅ Active (MVP)  
> **Date**: January 25, 2026  
> **Version**: 1.0 (MVP-Ready)  
> **ADR**: [ADR-007](../../.agent/decisions/007-architecture-versioning-restructure.md)

---

## Overview

This document defines the **MVP architecture** for BeSync. It provides full functionality for user-facing features while deferring enterprise governance infrastructure to v2.0.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                    BESYNC v1.0 "TRUST-GRADE LITE"                   │
│                         MVP Architecture                             │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│   ┌───────────────────────────────────────────────────────────────┐ │
│   │                    🌐 FRONTEND LAYER                           │ │
│   │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐│ │
│   │  │ Landing     │  │ Mobile App  │  │ Web App (Future)        ││ │
│   │  │ (Vercel CDN)│  │ (Expo)      │  │ (React 19 + Vite)       ││ │
│   │  └─────────────┘  └─────────────┘  └─────────────────────────┘│ │
│   └───────────────────────────────────────────────────────────────┘ │
│                              │                                       │
│                              ▼                                       │
│   ┌───────────────────────────────────────────────────────────────┐ │
│   │                    🔐 CONTROL PLANE                            │ │
│   │  ┌─────────────────────────────────────────────────────────┐  │ │
│   │  │              Backend API (NestJS + Fastify)              │  │ │
│   │  │                                                          │  │ │
│   │  │  • Auth Guard (JWT validation)                           │  │ │
│   │  │  • Rate Limiter                                          │  │ │
│   │  │  • Decision Logger (PostgreSQL)                          │  │ │
│   │  └─────────────────────────────────────────────────────────┘  │ │
│   └───────────────────────────────────────────────────────────────┘ │
│                              │                                       │
│          ┌───────────────────┼───────────────────┐                  │
│          ▼                   ▼                   ▼                  │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐            │
│   │ PostgreSQL  │    │ Redis       │    │ AI Service  │            │
│   │ (Primary DB)│    │ (Cache)     │    │ (Python)    │            │
│   │             │    │             │    │             │            │
│   │ • Users     │    │ • Sessions  │    │ • Alignment │            │
│   │ • Profiles  │    │ • Rate Lim  │    │ • Matching  │            │
│   │ • Decisions │    │ • Ephemeral │    │ • Safety    │            │
│   └─────────────┘    └─────────────┘    └─────────────┘            │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Components

### Backend API (NestJS + Fastify)

| Module             | Purpose                      | Status         |
| ------------------ | ---------------------------- | -------------- |
| AuthModule         | JWT auth, email verification | ✅ Implemented |
| ProfileModule      | User profiles, photos        | ✅ Implemented |
| AlignmentModule    | AI service integration       | ✅ Implemented |
| PhoneModule        | MessageBird SMS/WhatsApp     | ✅ Implemented |
| VerificationModule | Soul Verification (AWS)      | ✅ Implemented |
| SyncSignalModule   | Super-like feature           | ✅ Implemented |
| ChatModule         | Real-time messaging          | ✅ Foundation  |

### AI Service (Python FastAPI)

| Endpoint             | Purpose                   |
| -------------------- | ------------------------- |
| `/alignment`         | Calculate alignment score |
| `/alignment/mutual`  | Bidirectional alignment   |
| `/alignment/factors` | Factor breakdown for UI   |
| `/health`            | Service health check      |

### Data Layer

| Store        | Technology        | Purpose                            |
| ------------ | ----------------- | ---------------------------------- |
| Primary DB   | PostgreSQL 16     | User data, profiles, decisions     |
| Cache        | Redis             | Sessions, rate limiting, ephemeral |
| File Storage | GCP Cloud Storage | User photos, verification images   |

---

## Explainability (MVP Approach)

AI decisions are logged to PostgreSQL with full factor breakdown:

```typescript
// Decision stored in PostgreSQL
interface AlignmentDecisionLog {
  id: string;
  requesterId: string;
  targetId: string;
  score: number;
  factors: {
    name: string;
    weight: number;
    contribution: number;
    explanation: string;
  }[];
  createdAt: Date;
}
```

**User-facing output**:

> "You and Ayşe are 78% aligned based on shared values in family, travel, and honesty."

---

## Cost Estimate

| Service                | Monthly Cost   |
| ---------------------- | -------------- |
| Cloud Run (API + AI)   | ~$15           |
| Cloud SQL (PostgreSQL) | ~$10           |
| Redis (Memorystore)    | ~$5            |
| **Total**              | **~$30/month** |

---

## Trust-Grade Properties

| Capability      | Status | Implementation                |
| --------------- | ------ | ----------------------------- |
| Explainable AI  | ✅     | Factor breakdown in responses |
| Basic auditing  | ✅     | PostgreSQL decision logs      |
| GDPR compliance | ✅     | EU hosting, data minimization |
| AI isolation    | ✅     | Separate ai-service           |
| Rate limiting   | ✅     | Redis-backed                  |
| Policy control  | ✅     | Hardcoded rules               |

---

## Upgrade Path to v2.0

When activation criteria are met (100K users, regulatory pressure):

1. Deploy Pub/Sub event bus
2. Create BigQuery audit tables
3. Migrate decision logging to event-driven
4. Implement Model Registry

See: [governance-v2.0-design.md](./governance-v2.0-design.md)

---

## References

- [ADR-007: Architecture Versioning](../../.agent/decisions/007-architecture-versioning-restructure.md)
- [BeSync Development Workflow](../../.agent/workflows/besync-development.md)
