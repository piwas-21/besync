# BeSync Skills Reference

> **Version**: 9.0 (Generative AI Agent Architecture)  
> **Purpose**: Workflow definitions and domain knowledge for advanced automation  
> **Total Skills**: 4

---

## 📋 Skills Index

| Skill                                                 | Purpose                      | Trigger                       |
| ----------------------------------------------------- | ---------------------------- | ----------------------------- |
| [verification-loop](./verification-loop/SKILL.md)     | Continuous quality gates     | `/verify` command             |
| [continuous-learning](./continuous-learning/SKILL.md) | Pattern extraction           | `/learn` command, session end |
| [strategic-compact](./strategic-compact/SKILL.md)     | Context window management    | `/compact` command            |
| [eval-harness](./eval-harness/SKILL.md)               | Agent performance evaluation | Periodic assessment           |

---

## 🎯 What Are Skills?

Skills are advanced workflow definitions that provide:

1. **Domain Knowledge** — Best practices for specific tasks
2. **Workflow Steps** — Structured processes to follow
3. **Quality Gates** — Verification and validation criteria
4. **Integration Points** — How skills connect with agents

---

## 📁 Skill Structure

Each skill follows this structure:

```
skill-name/
├── SKILL.md          # Main skill definition (required)
├── config.json       # Optional configuration
├── templates/        # Optional templates
└── examples/         # Optional examples
```

---

## 🔗 Skills vs Agents vs Commands

| Component   | Purpose                     | Invocation               |
| ----------- | --------------------------- | ------------------------ |
| **Agent**   | Specialized expertise       | Automatic or via command |
| **Command** | User-facing action          | Slash command            |
| **Skill**   | Domain knowledge + workflow | Used by agents/commands  |

```
User ──► /command ──► Agent ──► Skill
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

### Extract Learnings

```
/learn
```

Analyzes session and saves reusable patterns.

### Manage Context

```
/compact
```

Strategic context window management at logical boundaries.

---

## 🔄 Integration with Cognitive Layers

Skills connect with BeSync's cognitive layers:

| Skill               | Cognitive Layer    |
| ------------------- | ------------------ |
| verification-loop   | Audit Layer        |
| continuous-learning | Intelligence Layer |
| strategic-compact   | System Management  |
| eval-harness        | Audit Layer        |

---

## 📚 Skill Development Guidelines

When creating new skills:

1. **Clear Purpose** — Single, focused responsibility
2. **Structured Workflow** — Step-by-step process
3. **Quality Gates** — Verification criteria
4. **BeSync Alignment** — Respect Operating Constraints
5. **Documentation** — Clear SKILL.md with examples
