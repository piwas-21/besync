---
description: BeSync development workflow and AI collaboration guidelines
---

# BeSync AI Development Workflow

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Development workflow and AI collaboration guidelines  
> **Updated**: February 4, 2026

---

## ⚖️ Operating Constraints (ALWAYS ENFORCE)

| Constraint                       | Meaning                                |
| -------------------------------- | -------------------------------------- |
| **Trust > Optimization**         | Never sacrifice user trust for metrics |
| **Safety > Growth**              | User safety overrides business goals   |
| **Explainability > Performance** | Understandable AI beats faster AI      |
| **Completion > Suggestion**      | Finish current work before proposing   |
| **Consistency > Speed**          | Update all affected files              |

---

## 🧠 Trust-Grade Intelligence Protocols

- **17+1 Agents**: 6 domain + 11 operational (see `.agent/agents/`)
- **Commands**: 19 slash commands (see `.agent/commands/`)
- **Skills**: 6 skills (see `.agent/skills/`)
- **Hooks**: Event-driven automation (see `.agent/hooks/`)
- **Plugin/Contexts/Streaming**: See respective folders

---

## 🚀 Session Initialization (MUST DO FIRST)

// turbo

```
.agent/checklists/session-start.md
```

### Step 1: Load Context

// turbo

```
.agent/session-state.json
.agent/rules.md
.agent/product.md
.agent/session-context.md
```

### Step 2: Acknowledge Core Promises

- ✅ Opt-In Auto-Renewal (default OFF)
- ❌ No Advertisements ever
- ✅ Flex Premium (pause/unpause)
- ✅ Anti-Dopamine Engineering
- ✅ Privacy is Luxury

### Step 3: Acknowledge BeSync Differentiators

- 🌊 Focus Pulse — 📍 SyncSpot — 🔮 Soul ID
- ⚡ Sync Signal — 🎰 Slot System — 🔒 The Vault

### Step 4: Load Task-Specific Context

// turbo

| Task Type | Load                           |
| --------- | ------------------------------ |
| UI/UX     | `.agent/design-system.md`      |
| Backend   | `.agent/code-standards.md`     |
| Feature   | `docs/product_requirements.md` |
| Database  | `docs/database-schema.md`      |

---

## 📋 Pre-Task Checklist

- [ ] Reviewed `docs/product_requirements.md`
- [ ] Checked `PROGRESS.md` for status
- [ ] Verified task doesn't violate Core Promises
- [ ] Checked `.agent/decisions/` for related ADRs

---

## 💻 Development Standards

// turbo-all

```bash
pnpm lint && pnpm typecheck && pnpm test
```

### Git Workflow

```
main (production) ← develop (integration) ← feature/[name]
```

// turbo

```
.agent/checklists/pre-commit.md
```

**Commit Types:** feat, fix, docs, style, refactor, test, chore

### Testing Strategy

| Category                  | Approach      |
| ------------------------- | ------------- |
| Auth, Payments, Alignment | TDD ✅        |
| Business Logic            | Test-First ✅ |
| UI Components             | Test-After    |
| E2E Flows                 | Per Sprint ✅ |

---

## 🎯 Key Commands (v11.0)

### Planning & Management

| Command         | Purpose                    |
| :-------------- | :------------------------- |
| `/plan`         | Create implementation plan |
| `/track:new`    | Start formal feature track |
| `/track:status` | View track progress        |
| `/setup`        | Configure project context  |
| `/onboard`      | New team member setup      |

### Development

| Command      | Purpose                    |
| :----------- | :------------------------- |
| `/tdd`       | Test-driven development    |
| `/implement` | Execute plan with tracking |
| `/build-fix` | Fix build errors           |

### Quality

| Command          | Purpose                |
| :--------------- | :--------------------- |
| `/code-review`   | Quality review         |
| `/security-scan` | Security audit         |
| `/verify`        | Full verification loop |

### Session

| Command       | Purpose                |
| :------------ | :--------------------- |
| `/status`     | Current session status |
| `/checkpoint` | Save session state     |
| `/knowledge`  | Query knowledge base   |

---

## 🚫 Auto-Reject Patterns

NEVER implement: Infinite scroll • Default-ON auto-renewal • Gamification • Dark patterns • Streak counters • "Swipe"/"Match" terminology (use "Pulse"/"Sync")

---

## 🔚 Session End Protocol

// turbo

```
.agent/checklists/session-end.md
```

1. Update `session-state.json` and `session-context.md`
2. Update `PROGRESS.md` with session log
3. Create ADRs if needed
4. Commit and push

---

## 🧬 SOTA Protocols

| Protocol            | Purpose            | Trigger               |
| ------------------- | ------------------ | --------------------- |
| Chain of Thought    | Plan before coding | Before implementation |
| Review Mode         | Self-critique      | After coding          |
| 3-Role Architecture | Multi-expert       | Every decision        |

**The 3 Roles**: 🏛️ Architect • 🔮 Visionary • 🛡️ QA Engineer

---

## 📚 Quick Reference

### Session Files

| File     | Path                        |
| -------- | --------------------------- |
| State    | `.agent/session-state.json` |
| Rules    | `.agent/rules.md`           |
| Product  | `.agent/product.md`         |
| Context  | `.agent/session-context.md` |
| Progress | `PROGRESS.md`               |

### v11.0 Resources

| Resource      | Path                      |
| ------------- | ------------------------- |
| Agents (17+1) | `.agent/agents/`          |
| Commands (19) | `.agent/commands/`        |
| Skills (6)    | `.agent/skills/`          |
| Hooks         | `.agent/hooks/`           |
| Plugin        | `.agent/plugin/`          |
| Knowledge Hub | `.agent/knowledge-hub.md` |

### Development

| File                | When    |
| ------------------- | ------- |
| `code-standards.md` | Backend |
| `design-system.md`  | UI/UX   |
| `decisions/`        | ADRs    |

---

## 🗂️ .agent/ Structure (v11.0)

```
.agent/
├── README.md, rules.md, product.md, knowledge-hub.md
├── session-*.md/json, orchestration-contract.md
├── agents/ (17+1)    ├── commands/ (19)
├── skills/ (6)       ├── hooks/
├── plugin/           ├── contexts/
├── scripts/          ├── streaming/
├── decisions/        ├── templates/
├── checklists/       ├── policies/
└── workflows/besync-development.md
```

Full structure: See `.agent/README.md`
