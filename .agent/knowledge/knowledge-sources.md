# Antigravity AI Kit — Knowledge Sources

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Define what content is indexed and their relative importance  
> **Updated**: February 4, 2026

---

## 📚 Source Categories

### 1. Source Code (Collection: `codebase`)

| Content              | Priority | Indexed Fields                 |
| -------------------- | -------- | ------------------------------ |
| Service classes      | HIGH     | Full implementation, JSDoc     |
| Controller endpoints | HIGH     | Route definitions, handlers    |
| DTOs and schemas     | HIGH     | Type definitions, validation   |
| Utility functions    | MEDIUM   | Implementation, usage patterns |
| Configuration        | MEDIUM   | Settings, environment vars     |
| Test files           | LOW      | Test patterns, edge cases      |

**BeSync-Specific Priorities**:

- `services/core-api/` — Core business logic (HIGH)
- `services/alignment-engine-ai/` — AI service (HIGH)
- `apps/mobile/` — React Native app (MEDIUM)

---

### 2. Documentation (Collection: `documentation`)

| Content              | Priority | Source Path                    |
| -------------------- | -------- | ------------------------------ |
| Product Requirements | CRITICAL | `docs/product_requirements.md` |
| Database Schema      | HIGH     | `docs/database-schema.md`      |
| Infrastructure Plan  | HIGH     | `docs/infrastructure_plan.md`  |
| API Documentation    | HIGH     | `docs/api/*.md`                |
| Design System        | MEDIUM   | `.agent/design-system.md`      |
| Code Standards       | MEDIUM   | `.agent/code-standards.md`     |

---

### 3. Architecture Decisions (Collection: `decisions`)

| Content               | Priority | Source Path             |
| --------------------- | -------- | ----------------------- |
| Active ADRs           | CRITICAL | `.agent/decisions/*.md` |
| Operating Constraints | CRITICAL | `.agent/rules.md`       |
| Policy Documents      | HIGH     | `.agent/policies/*.md`  |
| Agent Specifications  | MEDIUM   | `.agent/agents/*.md`    |

---

### 4. Session History (Collection: `sessions`)

| Content                   | Priority | Source Path                 |
| ------------------------- | -------- | --------------------------- |
| Recent sessions (last 30) | HIGH     | `.agent/session-context.md` |
| Progress log              | MEDIUM   | `PROGRESS.md`               |
| Learned patterns          | HIGH     | `skills/learned/*.md`       |

---

## 🎯 BeSync Domain Knowledge

### Core Concepts to Index

| Concept                     | Source                 | Priority |
| --------------------------- | ---------------------- | -------- |
| Alignment Engine            | AI service code + docs | CRITICAL |
| Sync/Connection (not Match) | Terminology guide      | CRITICAL |
| Core Promises               | rules.md               | CRITICAL |
| Anti-Dopamine Engineering   | design-system.md       | HIGH     |
| Photo Verification Flow     | PRD + auth service     | HIGH     |
| Subscription/Flex Premium   | payment service        | HIGH     |

### Domain-Specific Metadata

```yaml
domain_tags:
  - identity
  - connection
  - communication
  - reputation
  - subscription
  - safety
```

---

## 📊 Source Authority Hierarchy

When multiple sources contradict, use this priority:

```
1. Operating Constraints (rules.md)     ← IMMUTABLE
2. Core Promises (rules.md §2)          ← IMMUTABLE
3. ADRs (decisions/*.md)                ← Authoritative
4. Product Requirements (PRD)           ← Authoritative
5. Source Code (actual implementation)  ← Current truth
6. Session notes                        ← Context only
```

---

## 🔄 Update Frequency

| Source Type     | Index Frequency |
| --------------- | --------------- |
| Source code     | On commit       |
| Documentation   | On change       |
| ADRs            | On change       |
| Session history | On session end  |

---

## 📁 Recommended Index Coverage

### Must Index ✅

```
src/**/*.ts
src/**/*.tsx
docs/**/*.md
.agent/**/*.md
```

### Should Index 🟡

```
package.json (dependencies section)
prisma/schema.prisma
tsconfig.json
```

### Skip ❌

```
node_modules/**
dist/**
.next/**
*.spec.ts (test files - optional)
```

---

## 🔐 Sensitive Content Handling

### Never Index

- `.env` files
- API keys or secrets
- User PII (even in comments)
- Internal passwords

### Redact Before Indexing

- Database connection strings → `[DATABASE_URL]`
- API endpoints with keys → `[API_KEY]`
- Personal identifiers → `[REDACTED]`
