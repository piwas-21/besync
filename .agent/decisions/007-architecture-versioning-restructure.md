# ADR-007: Architecture Versioning Restructure

> **Status**: ✅ Approved  
> **Date**: January 25, 2026  
> **Supersedes**: [ADR-006](./006-hybrid-architecture-v3.md) (Deferred)  
> **Decision Makers**: Emre Dursun (Founder)  
> **Category**: Platform Architecture — MVP Simplification

---

## Context

During Session #38, a critical clarification was made regarding BeSync's architecture:

1. **Development AI** (`.agent/` folder) = Framework for AI-assisted development — FREE, not deployed
2. **Product AI** (`ai-service/`) = User-facing alignment engine — deployed, ~$30/mo
3. **Governance Layer** (v3.0) = Enterprise audit infrastructure — ~$200/mo, NOT needed for MVP

The v3.0 Governance Layer (BigQuery, Pub/Sub, Model Registry, AI Decision Contracts) was over-engineered for a startup MVP. This ADR establishes a clearer versioning scheme.

---

## Decision

**Restructure architecture versioning for clarity and cost efficiency:**

| Version  | Name                           | Scope                          | Monthly Cost | Target      |
| -------- | ------------------------------ | ------------------------------ | ------------ | ----------- |
| **v1.0** | Trust-Grade Lite (MVP Edition) | Core platform + simple logging | ~$30         | Launch      |
| **v2.0** | Trust-Grade Certified          | Full governance layer          | ~$200+       | 100K+ users |

**v2.0 is DEFERRED, not cancelled.** The design remains in documentation for future activation.

---

## v1.0 "Trust-Grade Lite" Scope

### Included Components

| Component   | Technology             | Purpose                  |
| ----------- | ---------------------- | ------------------------ |
| Backend API | NestJS + Fastify       | Control plane            |
| Database    | PostgreSQL + Prisma    | Primary data store       |
| Cache       | Redis                  | Sessions, ephemeral data |
| AI Service  | Python FastAPI         | Alignment scoring        |
| Auth        | Supabase Auth          | User authentication      |
| Hosting     | GCP Cloud Run / Vercel | Serverless deployment    |

### Explainability (MVP Approach)

```typescript
// Simple JSON logging in PostgreSQL
interface AlignmentDecision {
  requesterId: string;
  targetId: string;
  alignmentScore: number;
  factors: {
    name: string; // "shared_values"
    weight: number; // 0.35
    contribution: number; // 0.28
    explanation: string; // "Both value family and honesty"
  }[];
  timestamp: Date;
}

// Stored in PostgreSQL, queryable via SQL
// No BigQuery needed for MVP scale
```

### Trust-Grade Properties (MVP)

| Capability        | v1.0 Status | How Achieved                  |
| ----------------- | ----------- | ----------------------------- |
| Explainable AI    | ✅          | JSON factors in response      |
| Policy-controlled | ✅          | Hardcoded rules in code       |
| Basic audit trail | ✅          | PostgreSQL decision logs      |
| AI isolation      | ✅          | Separate ai-service           |
| GDPR compliance   | ✅          | Data minimization, EU hosting |

---

## v2.0 "Trust-Grade Certified" Scope (Deferred)

### Deferred Components

| Component             | Technology         | Why Deferred                                 |
| --------------------- | ------------------ | -------------------------------------------- |
| Event Bus             | GCP Pub/Sub        | Async processing not needed at MVP scale     |
| Audit Store           | BigQuery           | SQL on PostgreSQL sufficient for <100K users |
| Model Registry        | Custom             | Git tags sufficient for MVP                  |
| Policy Engine         | Versioned YAML     | Hardcoded policies sufficient for MVP        |
| AI Decision Contracts | TypeScript schemas | Informal contracts sufficient for MVP        |

### Activation Criteria

Activate v2.0 when ANY of these conditions are met:

1. **Scale**: 100,000+ registered users
2. **Regulatory**: EU AI Act enforcement begins (2026 H2)
3. **Enterprise**: B2B/partnership requiring formal audit capabilities
4. **Incident**: AI-related incident requiring forensic analysis

---

## Cost Comparison

| Scenario           | Components                            | Monthly Cost |
| ------------------ | ------------------------------------- | ------------ |
| **v1.0 Lite**      | Cloud Run + Cloud SQL + Redis         | ~$30         |
| **v2.0 Certified** | + BigQuery + Pub/Sub + Model Registry | ~$200+       |

**Savings**: ~$170/month (~85% reduction) during MVP phase

---

## Migration Path: v1.0 → v2.0

When activation criteria are met:

1. Deploy GCP Pub/Sub topics (ADR-006 spec)
2. Create BigQuery audit tables (governance-v2.0-design.md)
3. Implement Model Registry (ADR-006 spec)
4. Migrate decision logging from PostgreSQL to Pub/Sub
5. Backfill historical decisions to BigQuery (optional)

**Estimated effort**: 2-3 sprints when needed

---

## Consequences

### Positive

- 85% cost reduction for MVP phase
- Faster time-to-market
- Clearer architecture communication
- Focus on user-facing features instead of infrastructure

### Negative

- Limited forensic capability if AI incident occurs pre-v2.0
- Manual audit queries instead of dashboard

### Neutral

- v2.0 design documentation maintained for future activation
- Architecture maturity rating updated from "10/10" to "MVP-Ready"

---

## Validation

This decision was validated against industry best practices:

| Standard                             | Alignment |
| ------------------------------------ | --------- |
| Google DeepMind: Start Simple        | ✅        |
| OpenAI: Minimize burn rate           | ✅        |
| Anthropic: Ship core value first     | ✅        |
| Claude Code: Incremental development | ✅        |

**Trust-Grade Certification**: All three roles (Architect, Visionary, QA) approved.

---

## References

- [ADR-006: Hybrid Architecture v3.0](./006-hybrid-architecture-v3.md) — Deferred
- [ADR-005: Hybrid Architecture v2.0](./005-hybrid-architecture-v2.md) — Historical
- [governance-v2.0-design.md](../../docs/architecture/governance-v2.0-design.md) — Future spec
- [governance-v1.0-lite.md](../../docs/architecture/governance-v1.0-lite.md) — MVP spec
