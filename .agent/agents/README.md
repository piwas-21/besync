# BeSync Agent Ecosystem

> **Version**: 9.0 (Generative AI Agent Architecture)  
> **Purpose**: Trust-Grade multi-agent architecture for Decacorn-scale platform  
> **Total Agents**: 14+1 (6 Domain + 9 Operational + 1 Orchestrator)

---

## 🏗️ Architecture Overview

BeSync uses a **14+1 agent architecture** with Domain Agents for business logic and Operational Agents for development workflow, all coordinated by the Alignment Engine:

```
                    ┌─────────────────────────────────────┐
                    │        ALIGNMENT ENGINE             │
                    │   (Trust-Grade Orchestrator)        │
                    │   Operating Constraints Enforcer    │
                    └──────────────────┬──────────────────┘
                                       │
           ┌───────────────────────────┼───────────────────────────┐
           │                           │                           │
           ▼                           ▼                           ▼
    ┌──────────────┐          ┌──────────────┐          ┌──────────────┐
    │   DOMAIN     │          │  OPERATIONAL │          │  COGNITIVE   │
    │   AGENTS     │          │    AGENTS    │          │   LAYERS     │
    └──────────────┘          └──────────────┘          └──────────────┘
           │                           │                           │
    ┌──────┴──────┐            ┌───────┴───────┐           ┌───────┴───────┐
    │             │            │               │           │               │
    ▼             ▼            ▼               ▼           ▼               ▼
┌───────┐   ┌───────┐    ┌─────────┐   ┌──────────┐  ┌────────────┐  ┌──────┐
│Persona│   │Match- │    │ Planner │   │   Code   │  │Intelligence│  │Audit │
│ Agent │   │making │    │         │   │ Reviewer │  │   Layer    │  │Layer │
└───────┘   └───────┘    └─────────┘   └──────────┘  └────────────┘  └──────┘
    │           │              │             │
    ▼           ▼              ▼             ▼
┌───────┐   ┌───────┐    ┌─────────┐   ┌──────────┐
│Safety │   │  UX   │    │Architect│   │   TDD    │
│ Agent │   │ Agent │    │         │   │  Guide   │
└───────┘   └───────┘    └─────────┘   └──────────┘
    │           │              │             │
    ▼           ▼              ▼             ▼
┌───────┐              ┌──────────┐   ┌──────────┐
│Growth │              │  Build   │   │ Security │
│ Agent │              │ Resolver │   │ Reviewer │
└───────┘              └──────────┘   └──────────┘
```

---

## 📋 Agent Specifications

### Domain Agents (Business Logic)

| Agent                 | File                                           | Primary Responsibility                       | Authority  |
| --------------------- | ---------------------------------------------- | -------------------------------------------- | ---------- |
| **Alignment Engine**  | [alignment-engine.md](./alignment-engine.md)   | Orchestration, constraint enforcement        | SUPREME    |
| **Persona Agent**     | [persona-agent.md](./persona-agent.md)         | Emotional modeling, personality inference    | Domain     |
| **Matchmaking Agent** | [matchmaking-agent.md](./matchmaking-agent.md) | Compatibility algorithms, behavioral science | Domain     |
| **Safety Agent**      | [safety-agent.md](./safety-agent.md)           | Ethics, bias, compliance                     | VETO POWER |
| **UX Agent**          | [ux-agent.md](./ux-agent.md)                   | Emotional resonance, frustration detection   | Domain     |
| **Growth Agent**      | [growth-agent.md](./growth-agent.md)           | Retention, ethical monetization              | Domain     |

### Operational Agents (Development Workflow) — 🆕 v9.0

| Agent                    | File                                                 | Primary Responsibility            | Authority       |
| ------------------------ | ---------------------------------------------------- | --------------------------------- | --------------- |
| **Planner**              | [planner.md](./planner.md)                           | Feature planning, risk assessment | Read-only       |
| **Architect**            | [architect.md](./architect.md)                       | System design, ADR creation       | Design          |
| **Code Reviewer**        | [code-reviewer.md](./code-reviewer.md)               | Quality + security review         | Approval Gate   |
| **TDD Guide**            | [tdd-guide.md](./tdd-guide.md)                       | Test-first enforcement            | TDD Enforcement |
| **Build Error Resolver** | [build-error-resolver.md](./build-error-resolver.md) | Rapid build fixes                 | Build Fix       |
| **Security Reviewer**    | [security-reviewer.md](./security-reviewer.md)       | Vulnerability analysis            | Security Audit  |
| **E2E Runner**           | [e2e-runner.md](./e2e-runner.md)                     | Playwright E2E tests              | E2E Testing     |
| **Refactor Cleaner**     | [refactor-cleaner.md](./refactor-cleaner.md)         | Dead code cleanup                 | Refactoring     |
| **Doc Updater**          | [doc-updater.md](./doc-updater.md)                   | Documentation sync                | Documentation   |

---

## ⚖️ Operating Constraints (BINDING)

All agents MUST enforce these immutable constraints:

| Constraint                       | Enforcement                              | Violator Response   |
| -------------------------------- | ---------------------------------------- | ------------------- |
| **Trust > Optimization**         | Reject metrics-over-trust actions        | Block action        |
| **Safety > Growth**              | Safety Agent veto overrides Growth Agent | Veto                |
| **Explainability > Performance** | Halt opaque algorithms                   | Request explanation |
| **Completion > Suggestion**      | Finish current work first                | Queue suggestion    |
| **Consistency > Speed**          | Update all affected files                | Cascade update      |

---

## 🔗 Agent Orchestration Rules

### When to Use Which Agent

| Scenario               | Primary Agent            | Supporting Agents |
| ---------------------- | ------------------------ | ----------------- |
| New feature request    | **Planner**              | Architect, Safety |
| System design decision | **Architect**            | Planner           |
| Writing new code       | **TDD Guide**            | Code Reviewer     |
| Code review            | **Code Reviewer**        | Security Reviewer |
| Build failure          | **Build Error Resolver** | TDD Guide         |
| Security concern       | **Security Reviewer**    | Safety Agent      |
| User safety issue      | **Safety Agent**         | All (veto power)  |

### Parallel Execution

For independent tasks, execute agents in parallel:

```markdown
# GOOD: Parallel execution

Launch in parallel:

1. Security Reviewer: Audit auth module
2. Code Reviewer: Review new endpoints
3. TDD Guide: Verify test coverage

# BAD: Sequential when unnecessary

First security, then code review, then TDD
```

---

## 🎭 3-Role Architecture Integration

Operational agents map to the 3-Role Architecture:

| Role                                      | Agents                                                            |
| ----------------------------------------- | ----------------------------------------------------------------- |
| **🏛️ Mimar (Architect)**                  | Architect, Planner                                                |
| **🔮 Visionary (Digital Anthropologist)** | Persona, UX, Growth                                               |
| **🛡️ QA Engineer (Kalite Kontrol)**       | Code Reviewer, TDD Guide, Build Error Resolver, Security Reviewer |

---

## 📊 Cognitive Layers

Beyond agents, BeSync has 3 cognitive layers:

| Layer            | Purpose                          | Directory          |
| ---------------- | -------------------------------- | ------------------ |
| **Intelligence** | Continuous learning (PAAL cycle) | `../intelligence/` |
| **Audit**        | Self-review, safety audits, bias | `../audits/`       |
| **Emotion**      | Emotional modeling (PANE model)  | `../emotion/`      |

---

## 🔄 Inter-Agent Communication

Agents communicate through the Alignment Engine using structured protocols:

```json
{
  "from": "code-reviewer",
  "to": "safety-agent",
  "type": "escalation",
  "severity": "HIGH",
  "payload": {
    "file": "src/auth/auth.service.ts",
    "issue": "Potential credential exposure"
  },
  "reasoning": "Found pattern matching hardcoded API key"
}
```

---

## 🚨 Conflict Resolution Hierarchy

When agents disagree, apply this priority:

1. **Safety Agent** — Always has veto power
2. **Operating Constraints** — Immutable rules override all
3. **Alignment Policy** — Core principles
4. **User Explicit Intent** — What the user wants
5. **Optimization Goals** — Metrics (lowest priority)

---

## 📌 Quick Reference

| Task              | Command          | Agent                |
| ----------------- | ---------------- | -------------------- |
| Plan a feature    | `/plan`          | Planner              |
| Start TDD session | `/tdd`           | TDD Guide            |
| Review code       | `/code-review`   | Code Reviewer        |
| Fix build         | `/build-fix`     | Build Error Resolver |
| Security scan     | `/security-scan` | Security Reviewer    |
| Full verification | `/verify`        | All                  |

---

**Total Agent Count**: 12 (6 Domain + 6 Operational)  
**Automation Level**: ⭐⭐⭐⭐⭐ (10/10)  
**Governance Level**: ⭐⭐⭐⭐⭐ (10/10)
