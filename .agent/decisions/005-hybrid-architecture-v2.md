# ADR-005: BeSync Hybrid Architecture v2.0

> **Status**: ⚠️ Superseded by [ADR-006 (v3.0)](./006-hybrid-architecture-v3.md)  
> **Date**: January 25, 2026  
> **Decision Makers**: Emre Dursun (Founder)  
> **Category**: Platform Architecture

---

## Context

BeSync requires a production-ready architecture that balances:

1. **Speed to market** — Landing page deployment this week
2. **Technical maturity** — Scalable from Day 1 to 10M+ users
3. **Trust-Grade AI readiness** — Separation of user systems from AI intelligence
4. **Governance potential** — Audit, explainability, and policy enforcement
5. **Vendor independence** — No single-vendor lock-in (Anthropic pattern)

We evaluated 4 architectural options and scored them against these criteria.

---

## Decision

**Adopt the BeSync Hybrid Architecture v2.0** with the following component allocation:

### Core Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        BESYNC HYBRID ARCHITECTURE v2.0                  │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│   ┌─────────────────┐    ┌──────────────────────┐                      │
│   │  Landing Page   │    │     Mobile App       │                      │
│   │     (Vercel)    │    │ (React Native/Expo)  │                      │
│   │   Edge CDN      │    │   OTA Updates        │                      │
│   └────────┬────────┘    └──────────┬───────────┘                      │
│            │                        │                                   │
│            └────────────┬───────────┘                                   │
│                         ▼                                               │
│   ┌─────────────────────────────────────────────────────────────────┐  │
│   │              BACKEND API (NestJS + Fastify)                     │  │
│   │                    GCP Cloud Run                                │  │
│   │  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐               │  │
│   │  │ Auth Guard  │ │ Rate Limit  │ │ Policy Check│               │  │
│   │  └─────────────┘ └─────────────┘ └─────────────┘               │  │
│   │                 🔐 CONTROL PLANE                                │  │
│   └───────────────────────┬──────────────────────────────────────────┘  │
│                           │                                             │
│         ┌─────────────────┼─────────────────┐                          │
│         ▼                 ▼                 ▼                          │
│   ┌───────────┐    ┌─────────────┐   ┌──────────────┐                  │
│   │ Supabase  │    │  Supabase   │   │  AI Service  │                  │
│   │   Auth    │    │  Realtime   │   │   (Python)   │                  │
│   │           │    │   + Chat    │   │  GCP Cloud   │                  │
│   └─────┬─────┘    └──────┬──────┘   │    Run       │                  │
│         │                 │          │              │                  │
│         ▼                 │          │  🧠 COGNITIVE│                  │
│   ┌───────────────────────▼──────┐   │    ENGINE   │                  │
│   │      PostgreSQL              │   └──────────────┘                  │
│   │   (Supabase Managed)         │                                     │
│   │   EU Region (GDPR)           │                                     │
│   └──────────────────────────────┘                                     │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component         | Technology                       | Responsibility                                 |
| ----------------- | -------------------------------- | ---------------------------------------------- |
| **Landing Page**  | Vercel                           | Edge CDN, instant iteration, investor-ready    |
| **Mobile App**    | React Native + Expo              | One codebase, OTA updates, fast iteration      |
| **Backend API**   | NestJS + Fastify (GCP Cloud Run) | **Control Plane**: Auth, policy, rate limiting |
| **Realtime Chat** | Supabase Realtime                | Human-to-human: presence, typing, messages     |
| **Auth**          | Supabase Auth                    | Social login, secure defaults, JWT issuance    |
| **Database**      | PostgreSQL (Supabase)            | User data, profiles, matches, conversations    |
| **AI Service**    | Python FastAPI (GCP Cloud Run)   | **Cognitive Engine**: alignment, decisions     |

---

## Architectural Boundaries (Critical Rules)

### 🚨 Rule 1: Mobile → AI Isolation

```
Mobile App → Backend API → AI Service ✅
Mobile App → AI Service ❌ FORBIDDEN
```

Mobile NEVER talks directly to AI services. All AI requests go through Backend API.

### 🔐 Rule 2: JWT Verification

```
Supabase issues JWT → Mobile sends JWT → Backend VERIFIES → Trust established
```

Never trust client tokens directly. Always verify in Backend API.

### 💬 Rule 3: Realtime Boundary

```
Human-to-Human realtime → Supabase Realtime ✅
AI-to-System realtime   → GCP Pub/Sub (v2.1) ✅
AI decisions via Supabase ❌ FORBIDDEN
```

### 📊 Rule 4: Data Separation

```
User Database (Supabase):     Users, Profiles, Matches, Conversations
AI Audit Store (v2.1):        Decisions, Explainability, Policy logs
```

---

## v2.1 Governance Upgrade Path

### 1️⃣ Event Bus (GCP Pub/Sub)

**Purpose**: Decouple AI decisions from request-response

**Topics**:

- `besync.ai.decisions` — Alignment scores, match recommendations
- `besync.safety.events` — Policy violations, moderation triggers
- `besync.audit.triggers` — Explainability record generation

**Implementation**: Sprint 5 (Post-MVP)

### 2️⃣ Audit/Explainability Store

**Purpose**: Trust-Grade transparency and compliance

**Options Evaluated**:
| Option | Pros | Cons | Decision |
|--------|------|------|----------|
| BigQuery | Powerful analytics, long retention | Cost at scale | ✅ Primary |
| Cloud Storage (JSONL) | Cheap, simple | Limited queries | ✅ Archive |

**Retention Policy**:

- Critical (safety decisions): Permanent
- Standard (alignment scores): 90 days
- Debug (development): 7 days

**Implementation**: Sprint 5-6

### 3️⃣ Policy Engine (Lightweight)

**Purpose**: Governance backbone for AI decisions

**Initial Design**:

```yaml
# policies/alignment-policy.yaml
version: '1.0'
rules:
  - name: 'minimum-alignment-threshold'
    condition: 'alignment_score < 0.3'
    action: 'reject'
    reason: 'Insufficient compatibility'

  - name: 'safety-override'
    condition: 'safety_flag == true'
    action: 'block'
    priority: 'critical'
```

**Loaded into**: Backend API + AI Service at startup

**Implementation**: Sprint 6

---

## Evaluation Scorecard

| Dimension            | Score  | Rationale                                                |
| -------------------- | ------ | -------------------------------------------------------- |
| Speed to market      | 9/10   | Vercel deploy this week, Supabase accelerates backend    |
| Technical maturity   | 9/10   | NestJS structure, Fastify performance, Cloud Run scaling |
| AI readiness         | 8.5/10 | Isolated cognitive engine, v2.1 adds full governance     |
| Governance potential | 9/10   | Clear upgrade path, policy engine designed               |
| Rewrite risk         | Low    | Clean separation, proven technologies                    |
| Vendor independence  | High   | Can swap any component without full rewrite              |

---

## Alternatives Considered

### Option 1: React Native + Supabase + GCP (Selected)

**Score**: 88.8% — Chosen for optimal balance

### Option 2: Vercel + GCP Only

**Score**: 67.6% — Rejected: Supabase accelerates realtime/auth significantly

### Option 3: Flutter + Firebase

**Score**: 74.2% — Rejected: Vendor lock-in to Google ecosystem

### Option 4: Native + AWS

**Score**: 56.4% — Rejected: Slower iteration, higher complexity

---

## Consequences

### Positive

- Landing page deployable this week
- Clear separation of concerns
- Investor-ready architecture story
- Trust-Grade governance path defined

### Negative

- Multiple services to maintain (mitigated by clear boundaries)
- Supabase dependency (mitigated by abstraction layer)

### Neutral

- Team needs GCP + Supabase familiarity
- v2.1 governance requires additional sprint

---

## Implementation Timeline

| Phase      | Deliverable                 | Target              |
| ---------- | --------------------------- | ------------------- |
| Week 1     | Landing page on Vercel      | January 25-31, 2026 |
| Sprint 3-4 | Mobile + Backend foundation | February 2026       |
| Sprint 5   | Event Bus + Audit Store     | March 2026          |
| Sprint 6   | Policy Engine               | March 2026          |

---

## References

- Architecture review session (Session #36-37)
- [Trust-Grade AI Agent Architecture KI](../../knowledge/)
- [BeSync Platform Architecture KI](../../knowledge/)
