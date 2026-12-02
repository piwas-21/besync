# Antigravity AI Kit — Dynamic Contexts

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Context-aware system prompt injection for different work modes  
> **Updated**: February 4, 2026

---

## 🎯 Overview

Dynamic Contexts inject mode-specific instructions into the system prompt, optimizing agent behavior for different types of work.

---

## 📁 Available Contexts

| Context                        | Activation             | Primary Agent        |
| ------------------------------ | ---------------------- | -------------------- |
| [dev.md](./dev.md)             | `/context dev` or auto | TDD Guide            |
| [review.md](./review.md)       | `/context review`      | Code Reviewer        |
| [research.md](./research.md)   | `/context research`    | Knowledge Agent      |
| [planning.md](./planning.md)   | `/context planning`    | Planner              |
| [debugging.md](./debugging.md) | `/context debug`       | Build Error Resolver |

---

## 🔄 Context Activation

### Explicit Activation

```
/context dev
```

### Automatic Detection

Contexts can auto-activate based on triggers:

| Trigger Pattern                | Context   |
| ------------------------------ | --------- |
| "implement", "create", "build" | dev       |
| "review", "check", "examine"   | review    |
| "how does", "explain", "find"  | research  |
| "plan", "design", "propose"    | planning  |
| "fix", "debug", "error"        | debugging |

---

## 📝 Context Format

```markdown
---
name: context-name
description: Brief description
activation: explicit|auto|both
triggers:
  - pattern1
  - pattern2
agents:
  primary: agent-name
  secondary: [agent1, agent2]
---

# Context-Specific Instructions

[Instructions injected into system prompt]
```

---

## ⚖️ Trust-Grade Integration

All contexts operate under Operating Constraints:

- Contexts cannot override safety rules
- Security checks remain active in all contexts
- Audit logging continues across contexts
