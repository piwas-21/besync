# Antigravity AI Kit — Skills Reference

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Workflow definitions and domain knowledge (26 skills)  
> **Updated**: February 6, 2026

---

## 📋 Skills Index

### Operational Skills (Meta/System)

| Skill                                                 | Purpose                        | Trigger             |
| :---------------------------------------------------- | :----------------------------- | :------------------ |
| [verification-loop](./verification-loop/SKILL.md)     | Continuous quality gates       | `/verify` command   |
| [continuous-learning](./continuous-learning/SKILL.md) | Pattern extraction             | `/learn` command    |
| [strategic-compact](./strategic-compact/SKILL.md)     | Context window management      | `/compact` command  |
| [eval-harness](./eval-harness/SKILL.md)               | Agent performance evaluation   | Periodic assessment |
| [image-processing](./image-processing/SKILL.md)       | Screenshot and visual analysis | Visual verification |
| [knowledge-indexing](./knowledge-indexing/SKILL.md)   | RAG and semantic retrieval     | `/index` command    |

### Orchestration Skills (Agent Coordination)

| Skill                                                 | Purpose                     | Trigger           |
| :---------------------------------------------------- | :-------------------------- | :---------------- |
| [behavioral-modes](./behavioral-modes/SKILL.md)       | Adaptive AI operation modes | Context detection |
| [intelligent-routing](./intelligent-routing/SKILL.md) | Auto agent selection        | Request analysis  |
| [parallel-agents](./parallel-agents/SKILL.md)         | Multi-agent orchestration   | Complex tasks     |

### Domain Skills (Development Knowledge)

| Skill                                                     | Purpose                       | Primary Agent |
| :-------------------------------------------------------- | :---------------------------- | :------------ |
| [api-patterns](./api-patterns/SKILL.md)                   | REST, GraphQL, authentication | architect     |
| [nodejs-best-practices](./nodejs-best-practices/SKILL.md) | Node.js, NestJS patterns      | backend       |
| [testing-patterns](./testing-patterns/SKILL.md)           | Jest, E2E, TDD workflows      | tdd-guide     |
| [systematic-debugging](./systematic-debugging/SKILL.md)   | 5-step debugging protocol     | debugger      |
| [architecture](./architecture/SKILL.md)                   | DDD, system design            | architect     |
| [database-design](./database-design/SKILL.md)             | Prisma, PostgreSQL, PostGIS   | architect     |
| [clean-code](./clean-code/SKILL.md)                       | TypeScript standards, naming  | code-reviewer |
| [frontend-design](./frontend-design/SKILL.md)             | React, UI/UX patterns         | ux-agent      |

---

## 🎯 What Are Skills?

Skills are modular knowledge domains that agents can load on-demand:

1. **Domain Knowledge** — Best practices for specific tasks
2. **Workflow Steps** — Structured processes to follow
3. **Quality Gates** — Verification and validation criteria
4. **Integration Points** — How skills connect with agents

### Skill Loading Protocol

```
User Request → Skill Description Match → Load SKILL.md
                                              ↓
                                    Read references/
                                              ↓
                                    Read scripts/
```

---

## 📁 Skill Structure

Each skill follows this structure:

```
skill-name/
├── SKILL.md          # Main skill definition (required)
├── scripts/          # Optional automation scripts
├── references/       # Optional templates, docs
└── assets/           # Optional images, logos
```

---

## 🔗 Skills vs Agents vs Commands vs Workflows

| Component    | Purpose                     | Invocation               |
| :----------- | :-------------------------- | :----------------------- |
| **Agent**    | Specialized expertise       | Automatic or via command |
| **Command**  | User-facing action          | Slash command            |
| **Skill**    | Domain knowledge + patterns | Used by agents/commands  |
| **Workflow** | Multi-step procedures       | Slash command            |

```
User ──► /workflow ──► Agent(s) ──► Skill(s)
                           │
                           └── Produces Output
```

---

## ⚡ Quick Start

### Run Verification Loop

```
/verify
```

Runs all quality gates: build, types, lint, tests, coverage, security.

### Debugging with Skill

```
/debug
```

Loads systematic-debugging skill, follows 5-step protocol.

### API Development

```
When implementing API endpoints, the architect agent automatically
loads api-patterns and architecture skills.
```

---

## 🔄 Integration with Cognitive Layers

Skills connect with BeSync's cognitive layers:

| Skill                | Cognitive Layer      |
| :------------------- | :------------------- |
| verification-loop    | Audit Layer          |
| continuous-learning  | Intelligence Layer   |
| strategic-compact    | System Management    |
| eval-harness         | Audit Layer          |
| testing-patterns     | Quality Layer        |
| systematic-debugging | Resolution Layer     |
| architecture         | Planning Layer       |
| api-patterns         | Implementation Layer |

---

## 📊 Coverage Matrix

| Domain           | Skills                              | Coverage |
| :--------------- | :---------------------------------- | :------- |
| **Backend**      | api-patterns, nodejs-best-practices | ✅       |
| **Frontend**     | frontend-design                     | ✅       |
| **Database**     | database-design                     | ✅       |
| **Testing**      | testing-patterns                    | ✅       |
| **Architecture** | architecture, clean-code            | ✅       |
| **DevOps**       | (deployment-procedures planned)     | ⏳       |
| **Security**     | (red-team-tactics planned)          | ⏳       |

---

## 📚 Skill Development Guidelines

When creating new skills:

1. **Clear Purpose** — Single, focused responsibility
2. **Structured Workflow** — Step-by-step process
3. **Quality Gates** — Verification criteria
4. **BeSync Alignment** — Respect Operating Constraints
5. **Documentation** — Clear SKILL.md with examples
6. **Trust-Grade** — Include BeSync-specific standards
