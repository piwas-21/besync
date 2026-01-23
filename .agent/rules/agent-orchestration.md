# Agent Orchestration Rules

> **Priority**: HIGH  
> **Purpose**: Guidelines for when and how to use specialized agents

---

## 🤖 Available Agents

### Domain Agents (Business Logic)

| Agent                 | Purpose                               | Authority  |
| --------------------- | ------------------------------------- | ---------- |
| **Alignment Engine**  | Orchestration, constraint enforcement | SUPREME    |
| **Persona Agent**     | Emotional modeling                    | Domain     |
| **Matchmaking Agent** | Compatibility algorithms              | Domain     |
| **Safety Agent**      | Ethics, bias, compliance              | VETO POWER |
| **UX Agent**          | User experience optimization          | Domain     |
| **Growth Agent**      | Ethical monetization                  | Domain     |

### Operational Agents (Development)

| Agent                    | Purpose                 | Authority       |
| ------------------------ | ----------------------- | --------------- |
| **Planner**              | Implementation planning | Read-only       |
| **Architect**            | System design           | Design          |
| **Code Reviewer**        | Quality + security      | Approval Gate   |
| **TDD Guide**            | Test-first development  | TDD Enforcement |
| **Build Error Resolver** | Fix build failures      | Build Fix       |
| **Security Reviewer**    | Vulnerability analysis  | Security Audit  |

---

## 📋 When to Use Which Agent

### Immediate Agent Usage (No Prompt Needed)

| Scenario                | Agent to Use             |
| ----------------------- | ------------------------ |
| Complex feature request | **Planner**              |
| Code just written       | **Code Reviewer**        |
| Bug fix or new feature  | **TDD Guide**            |
| Architectural decision  | **Architect**            |
| Build failure           | **Build Error Resolver** |
| Security concern        | **Security Reviewer**    |

### Scenario-Based Selection

```mermaid
graph TD
    A[New Task] --> B{Task Type?}
    B -->|New Feature| C[/plan → Planner]
    B -->|Bug Fix| D[/tdd → TDD Guide]
    B -->|Architecture| E[Architect]
    B -->|Security| F[Security Reviewer]

    C --> G[Approved?]
    G -->|Yes| H[/tdd → TDD Guide]
    H --> I[/code-review → Code Reviewer]
    I --> J[/verify → All]
```

---

## ⚡ Parallel Execution

### ALWAYS Parallelize Independent Operations

```markdown
# GOOD: Parallel execution

Launch 3 tasks in parallel:

1. Security Reviewer: Audit auth module
2. Code Reviewer: Review new endpoints
3. TDD Guide: Verify test coverage

# BAD: Sequential when unnecessary

First security, wait...
Then code review, wait...
Then TDD check...
```

### When to Serialize

- When tasks have dependencies
- When one task's output is another's input
- When coordination is needed

---

## 🎭 Multi-Perspective Analysis

For complex problems, use multiple agent perspectives:

| Role              | Focus                      |
| ----------------- | -------------------------- |
| Planner           | Implementation feasibility |
| Architect         | Scalability, structure     |
| Security Reviewer | Vulnerabilities            |
| Code Reviewer     | Quality, maintainability   |
| Safety Agent      | User protection            |

---

## 🔄 Agent Communication

Agents communicate through structured messages:

```json
{
  "from": "code-reviewer",
  "to": "safety-agent",
  "type": "escalation",
  "severity": "HIGH",
  "payload": {
    "file": "src/auth/auth.service.ts",
    "issue": "Potential data exposure"
  },
  "reasoning": "User password logged in error handler"
}
```

---

## 🚨 Escalation Protocol

| Severity | Action                       |
| -------- | ---------------------------- |
| CRITICAL | Immediate Safety Agent alert |
| HIGH     | Block and escalate           |
| MEDIUM   | Flag for review              |
| LOW      | Document for later           |

---

## ⚖️ Conflict Resolution

When agents disagree:

1. **Safety Agent** — Veto power, always wins
2. **Operating Constraints** — Immutable rules
3. **Alignment Policy** — Core principles
4. **User Intent** — Explicit requests
5. **Optimization** — Lowest priority

---

## 📌 Best Practices

1. **Use the right agent** — Don't force-fit
2. **Parallelize when possible** — Save time
3. **Trust agent expertise** — They're specialists
4. **Escalate appropriately** — Follow severity guidelines
5. **Document decisions** — For future reference
