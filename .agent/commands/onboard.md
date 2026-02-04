# /onboard Command

> **Version**: 11.0 (Full Industry Parity)  
> **Purpose**: New team member onboarding workflow  
> **Agent**: System + Knowledge Agent  
> **Goal**: Rapid context acquisition for new contributors

---

## Overview

The `/onboard` command provides a structured introduction to the BeSync project for new team members (human or AI). It ensures consistent understanding of:

- Project architecture
- Core principles and constraints
- Development workflow
- Code standards
- BeSync differentiators

---

## Command Syntax

### `/onboard`

Full onboarding experience:

```
/onboard
```

### `/onboard --quick`

Abbreviated onboarding (essentials only):

```
/onboard --quick
```

### `/onboard --focus [area]`

Focus on specific area:

```
/onboard --focus backend
/onboard --focus frontend
/onboard --focus mobile
/onboard --focus ai
```

---

## Onboarding Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    /onboard                                  │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  Step 1: Identity & Philosophy                              │
│  ├── Trust-Grade Excellence System                          │
│  ├── Core Promises (immutable)                              │
│  └── BeSync Differentiators                                 │
│                                                              │
│  Step 2: Architecture Overview                              │
│  ├── Tech Stack Matrix                                      │
│  ├── 17+1 Agent Ecosystem                                   │
│  └── Directory Structure                                    │
│                                                              │
│  Step 3: Development Workflow                               │
│  ├── Session Initialization                                 │
│  ├── Commands Reference                                     │
│  └── Quality Gates                                          │
│                                                              │
│  Step 4: Code Standards                                     │
│  ├── TypeScript Guidelines                                  │
│  ├── Testing Strategy                                       │
│  └── Git Workflow                                           │
│                                                              │
│  Step 5: Current Context                                    │
│  ├── Active Sprint                                          │
│  ├── Open Tasks                                             │
│  └── Recent Decisions                                       │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## Step 1: Identity & Philosophy

### Trust-Grade Excellence System

> "BeSync is powered by a Trust-Grade Cognitive Excellence System — an AI Platform combining the precision of a PhD Engineer, the heart of a Digital Anthropologist, and the discipline of a Senior Staff Engineer."

### Operating Constraints (IMMUTABLE)

| Priority     | Constraint                   | Meaning                                     |
| :----------- | :--------------------------- | :------------------------------------------ |
| **Absolute** | Trust > Optimization         | User trust is never sacrificed for metrics  |
| **Absolute** | Safety > Growth              | User safety overrides all business goals    |
| **Absolute** | Explainability > Performance | Understandable AI beats faster AI           |
| **Absolute** | Completion > Suggestion      | Finish current work before proposing new    |
| **Absolute** | Consistency > Speed          | All affected files updated, not just target |

### Core Promises

| Promise                | Description                              |
| :--------------------- | :--------------------------------------- |
| ✅ Opt-In Auto-Renewal | Default OFF, user must explicitly enable |
| ❌ No Advertisements   | Ever. No exceptions.                     |
| ✅ Flex Premium        | Pause/unpause subscription anytime       |
| ✅ Anti-Dopamine       | No infinite scroll, no streak counters   |
| ✅ Privacy is Luxury   | GDPR baseline, data minimization         |

### BeSync Differentiators

| Feature            | What Makes It Special                  |
| :----------------- | :------------------------------------- |
| 🌊 **Focus Pulse** | Bioluminescent attention visualization |
| 📍 **SyncSpot**    | Spontaneous venue-based meetups        |
| 🔮 **Soul ID**     | Deep personality profiling             |
| ⚡ **Sync Signal** | Thoughtful super-like (1 FREE/day)     |
| 🎰 **Slot System** | Daily connection limit                 |
| 🔒 **The Vault**   | Shadow self filtering                  |

---

## Step 2: Architecture Overview

### Tech Stack Matrix

| Layer              | Technology                   | Notes                   |
| :----------------- | :--------------------------- | :---------------------- |
| Frontend Web       | React 19 + TypeScript + Vite | TanStack Query, Zustand |
| Frontend Mobile    | React Native + Expo          | Shared code with web    |
| Backend API        | NestJS + Fastify             | TypeScript-first, DI    |
| Alignment Engine   | Python FastAPI               | Async ML ecosystem      |
| Database (Primary) | PostgreSQL                   | ACID, PostGIS           |
| Cache / Ephemeral  | Redis                        | Sessions, Focus Pulse   |

### Agent Ecosystem (17+1)

- **6 Domain Agents**: Persona, Matchmaking, Safety, UX, Growth
- **11 Operational Agents**: Planner, Architect, Code Reviewer, TDD Guide, etc.
- **Commands**: 19 slash commands
- **Skills**: 6 capability extensions
- **Hooks**: Event-driven automation

---

## Step 3: Development Workflow

### Session Initialization

Every session starts with:

```
/besync-development
```

This loads:

1. `session-state.json` (machine-readable context)
2. `rules.md` (governance)
3. `session-context.md` (human notes)

### Key Commands

| Command      | Purpose                    |
| :----------- | :------------------------- |
| `/plan`      | Create implementation plan |
| `/tdd`       | Test-driven development    |
| `/track:new` | Start formal feature track |
| `/implement` | Execute plan with tracking |
| `/verify`    | Full verification loop     |

---

## Step 4: Code Standards

### TypeScript Guidelines

- Strict Mode mandatory
- No `any` types
- Zod for runtime validation
- Comprehensive JSDoc

### Testing Strategy

| Category                  | Approach      |
| :------------------------ | :------------ |
| Auth, Payments, Alignment | TDD ✅        |
| Business Logic            | Test-First ✅ |
| UI Components             | Test-After    |
| E2E Flows                 | Per Sprint    |

### Git Workflow

```
main (production) ← develop (integration) ← feature/[name]
```

---

## Step 5: Current Context

Loads from `session-state.json`:

- Current sprint
- Open tasks
- Recent decisions
- Blockers

---

## Output Format

After completing onboarding:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ Onboarding Complete
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

You're now ready to contribute to BeSync!

Key Files Loaded:
├── .agent/rules.md
├── .agent/session-state.json
├── .agent/code-standards.md
└── .agent/product.md

Current Sprint: Sprint 3 - Full-Stack Auth Vertical
Your First Task: Check /track:status for available work

Questions? Ask the Knowledge Agent:
/knowledge [your question]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## Related Commands

- `/setup` — Project configuration setup
- `/status` — Current session status
- `/knowledge` — Query knowledge base
- `/track:status` — View available work
