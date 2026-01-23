---
description: BeSync development workflow and AI collaboration guidelines
---

# BeSync AI Development Workflow

> **Version**: 9.0 (Generative AI Agent Architecture)  
> **Last Updated**: January 23, 2026  
> **Agent Mode**: Trust-Grade Cognitive Intelligence Orchestrator  
> **Identity**: Trust-Grade AI Platform powered by 11+1 Agent Ecosystem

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

## 🧠 Trust-Grade Intelligence Protocols Active

This workflow operates under **Trust-Grade AI Platform** conventions:

- **11+1 Agent Orchestration**: Alignment Engine coordinates 6 domain + 6 operational agents
- **Safety Veto**: Safety Agent must clear all major decisions
- **Commands**: `/plan`, `/tdd`, `/code-review`, `/verify`, etc.
- **Skills**: verification-loop, continuous-learning, strategic-compact, eval-harness
- **Chain of Thought**: Explainable reasoning logs
- **Review Mode**: Self-critique after coding
- **3-Role Architecture**: Preserved for execution excellence

---

## 🚀 Session Initialization (MUST DO FIRST)

Before starting ANY task on BeSync, run the session-start checklist:

// turbo

```
.agent/checklists/session-start.md
```

### Step 1: Quick Context Load

// turbo
Read the machine-readable session state:

```
.agent/session-state.json
```

This provides instant context: last commit, open tasks, blockers, next priority.

### Step 2: Load AI Guidelines

// turbo
Read the main AI behavior guidelines:

```
.agent/rules.md
```

This file contains the "Social Synchronization Protocol" principles that govern all development decisions.

### Step 3: Load Session Context

// turbo
Read the human-readable session context:

```
.agent/session-context.md
```

This contains the last session summary, decisions made, and detailed notes.

### Step 4: Acknowledge Core Promises

After reading rules.md, confirm you understand these IMMUTABLE principles:

- ✅ Opt-In Auto-Renewal (default OFF, user choice to enable)
- ❌ No Advertisements ever
- ✅ Flex Premium (pause/unpause)
- ✅ Anti-Dopamine Engineering
- ✅ Privacy is Luxury

### Step 5: Load Task-Specific Context

**For UI/UX work:**
// turbo

```
.agent/design-system.md
```

**For Backend/API work:**
// turbo

```
.agent/code-standards.md
```

**For Feature Implementation:**
// turbo

```
docs/product_requirements.md
.agent/templates/feature-implementation.md
```

**For Database Changes:**
// turbo

```
docs/database-schema.md
```

**For Infrastructure:**
// turbo

```
docs/infrastructure_plan.md
```

---

## 📋 Pre-Task Checklist

Before writing any code:

1. [ ] Reviewed relevant section of `docs/product_requirements.md`
2. [ ] Checked `PROGRESS.md` for current project status
3. [ ] Checked `session-state.json` for open tasks
4. [ ] Verified task doesn't violate Core Promises
5. [ ] Identified which domain this belongs to (identity, connection, communication, reputation, subscription, safety)
6. [ ] Checked `.agent/decisions/` for related ADRs

---

## 💻 Development Standards

### Code Quality

// turbo-all

1. Run linting: `npm run lint`
2. Run type checking: `npm run typecheck`
3. Run tests: `npm run test`

### Git Workflow (MANDATORY)

**Branch Structure:**

```
main (production) ← PROTECTED, only merge from develop
  └── develop (integration) ← Default working branch
        ├── feature/[name] ← New features
        └── bugfix/[name]  ← Bug fixes
```

**Before ANY commit:**
// turbo
Run the pre-commit checklist:

```
.agent/checklists/pre-commit.md
```

**Workflow Steps:**
// turbo-all

```bash
# 1. Start new feature (from develop)
git checkout develop
git pull origin develop
git checkout -b feature/[feature-name]

# 2. After development, commit
git add .
git commit -m "<type>(<scope>): <description>"

# 3. Push feature branch
git push origin feature/[feature-name]

# 4. Create PR to develop (via GitHub)
# 5. After PR merged, delete local feature branch
git checkout develop
git pull origin develop
git branch -d feature/[feature-name]
```

**Commit Types:** feat, fix, docs, style, refactor, test, chore

### Testing Strategy

| Category                  | Approach   | Required    |
| ------------------------- | ---------- | ----------- |
| Auth, Payments, Alignment | TDD        | ✅ Yes      |
| Business Logic            | Test-First | ✅ Yes      |
| UI Components             | Test-After | Recommended |
| E2E Flows                 | Per Sprint | ✅ Yes      |

---

## 🎨 Design Decisions

When making UI/UX decisions, always reference `.agent/design-system.md` for:

- Color psychology (purples for trust)
- Animation timing (0.3s, no jarring)
- Anti-patterns to avoid (no infinite scroll, no streak counters)

---

## 📝 Decision Documentation (ADRs)

For significant decisions, create an Architecture Decision Record:

**When to create an ADR:**

- Choosing between multiple valid approaches
- Making a decision that affects multiple components
- Establishing a pattern for future development
- Changing a previous decision

**Location:** `.agent/decisions/`

**Template:** See `.agent/decisions/README.md`

---

## 🔒 Security Review

Before completing any feature:

- [ ] No secrets in code
- [ ] Input validation implemented
- [ ] Rate limiting considered
- [ ] Auth/authz checks in place

---

## 🚫 Auto-Reject Checklist

NEVER implement these patterns:

- ❌ Infinite scrolling
- ❌ **Default-ON** auto-renewal (opt-in is OK)
- ❌ Pre-selected auto-renewal checkbox
- ❌ Hidden auto-renewal terms
- ❌ Gamification for engagement
- ❌ Data selling features
- ❌ Dark patterns
- ❌ Streak counters
- ❌ Notification count badges
- ❌ "Swipe" terminology → Use "Pulse" or "Discover"
- ❌ "Match" terminology → Use "Sync" or "Connection"

If asked to implement any of these, explain why it violates the Social Synchronization Protocol principles.

---

## 🔚 Session End Protocol

Before ending a work session, run the session end checklist:
// turbo

```
.agent/checklists/session-end.md
```

### Step 1: Update Session State

// turbo
Update `.agent/session-state.json` with:

- Last commit hash
- Current branch
- Updated task statuses
- Next priority

### Step 2: Update Session Context

// turbo
Update `.agent/session-context.md` with:

- What was accomplished this session
- Open items / blockers
- Files that were modified
- Decisions made

### Step 3: Update Progress

// turbo
Update `PROGRESS.md` with:

- Session log entry
- Sprint task status changes
- Any new backlog items

### Step 4: Create ADRs (if needed)

If significant decisions were made, create new ADRs in `.agent/decisions/`

### Step 5: Commit Changes

// turbo

```bash
git add .
git commit -m "chore(session): end session #X - [summary]"
git push origin develop
```

### Step 6: Sync Branches (if needed)

If develop has commits that should go to main:

```bash
git checkout main
git merge develop -m "chore(release): merge session #X"
git push origin main
git checkout develop
```

---

## 🧬 SOTA Protocol Quick Reference

| Protocol                         | Purpose                    | Trigger                    |
| -------------------------------- | -------------------------- | -------------------------- |
| **Chain of Thought**             | Plan before coding         | Before ANY implementation  |
| **Review Mode**                  | Self-critique after coding | After code generation      |
| **3-Role Architecture**          | Multi-expert thinking      | Every decision             |
| **Constructive Insubordination** | Challenge violations       | When Core Promises at risk |

### The 3 Roles

1. **🏛️ Architect**: Scalability, Security, Modularity
2. **🔮 Visionary**: Human Psychology, Emotional Design, Anti-Dopamine
3. **🛡️ QA Engineer**: Type Safety, Edge Cases, Test Coverage

---

## 📚 Quick Reference

| Document        | Path                                 | When to Use              |
| --------------- | ------------------------------------ | ------------------------ |
| Session State   | `.agent/session-state.json`          | **Every session start**  |
| Session Start   | `.agent/checklists/session-start.md` | **Every session start**  |
| AI Rules        | `.agent/rules.md`                    | Every session            |
| Session Context | `.agent/session-context.md`          | Session start/end        |
| Decisions       | `.agent/decisions/`                  | Reference past decisions |
| Templates       | `.agent/templates/`                  | Starting new tasks       |
| Checklists      | `.agent/checklists/`                 | Quality verification     |
| Code Standards  | `.agent/code-standards.md`           | Writing code             |
| Design System   | `.agent/design-system.md`            | UI/UX work               |
| PRD             | `docs/product_requirements.md`       | Feature specs            |
| Database        | `docs/database-schema.md`            | Data modeling            |
| Infrastructure  | `docs/infrastructure_plan.md`        | DevOps                   |
| Progress        | `PROGRESS.md`                        | Status check             |

---

## 🗂️ .agent/ Folder Structure

```
.agent/
├── rules.md                    # Core BeSync principles
├── code-standards.md           # Coding guidelines
├── design-system.md            # UI/UX guidelines
├── session-context.md          # Human-readable session notes
├── session-state.json          # Machine-readable state
├── decisions/                  # Architecture Decision Records
│   ├── README.md
│   ├── 001-besync-branding.md
│   └── 002-alignment-engine-naming.md
├── templates/                  # Task templates
│   ├── README.md
│   └── feature-implementation.md
├── checklists/                 # Verification checklists
│   ├── README.md
│   ├── session-start.md        # 🆕 Session initialization
│   ├── pre-commit.md
│   └── session-end.md
└── workflows/
    └── besync-development.md   # 📍 This file
```
