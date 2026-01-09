---
description: BeSync development workflow and AI collaboration guidelines
---

# BeSync AI Development Workflow

> **IMPORTANT**: This workflow defines how AI agents should collaborate on the BeSync project.

---

## 🚀 Session Initialization (MUST DO FIRST)

Before starting ANY task on BeSync, complete these steps in order:

### Step 1: Load AI Guidelines
// turbo
Read the main AI behavior guidelines:
```
.agent/rules.md
```
This file contains the "Social Synchronization Protocol" principles that govern all development decisions.

### Step 1.5: Load Session Context
// turbo
Read the session context for continuity:
```
.agent/session-context.md
```
This file contains the last session summary, open items, and quick resume checklist.

### Step 2: Acknowledge Core Promises
After reading rules.md, confirm you understand these IMMUTABLE principles:
- ✅ Opt-In Auto-Renewal (default OFF, user choice to enable)
- ❌ No Advertisements ever
- ✅ Flex Premium (pause/unpause)
- ✅ Anti-Dopamine Engineering
- ✅ Privacy is Luxury

### Step 3: Load Context Documents (Based on Task Type)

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
3. [ ] Verified task doesn't violate Core Promises
4. [ ] Identified which domain this belongs to (identity, connection, communication, reputation, subscription, safety)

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

**Before ANY commit, check:**
1. [ ] Am I on the correct branch? (Never commit directly to main!)
2. [ ] Run `git branch` to verify
3. [ ] Create feature branch if starting new work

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
| Category | Approach | Required |
|----------|----------|----------|
| Auth, Payments, Alignment | TDD | ✅ Yes |
| Business Logic | Test-First | ✅ Yes |
| UI Components | Test-After | Recommended |
| E2E Flows | Per Sprint | ✅ Yes |

---

## 🎨 Design Decisions

When making UI/UX decisions, always reference `.agent/design-system.md` for:
- Color psychology (purples for trust)
- Animation timing (0.3s, no jarring)
- Anti-patterns to avoid (no infinite scroll, no streak counters)

---

## 🔒 Security Review

Before completing any feature:
- [ ] No secrets in code
- [ ] Input validation implemented
- [ ] Rate limiting considered
- [ ] Auth/authz checks in place

---

## 📝 Documentation Updates

After significant milestones:
- [ ] Update `PROGRESS.md`
- [ ] Update relevant docs in `/docs`
- [ ] Add JSDoc comments for public APIs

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

Before ending a work session, complete these steps:

### Step 1: Update Session Context
// turbo
Update `.agent/session-context.md` with:
- What was accomplished this session
- Open items / blockers
- Files that were modified
- Decisions made

### Step 2: Update Progress
// turbo
Update `PROGRESS.md` with:
- Session log entry
- Sprint task status changes
- Any new backlog items

### Step 3: Commit Changes
```bash
git add .
git commit -m "chore(session): update session context and progress"
```

---

## 📚 Quick Reference

| Document | Path | When to Use |
|----------|------|-------------|
| AI Rules | `.agent/rules.md` | Every session |
| Session Context | `.agent/session-context.md` | Session start/end |
| Code Standards | `.agent/code-standards.md` | Writing code |
| Design System | `.agent/design-system.md` | UI/UX work |
| PRD | `docs/product_requirements.md` | Feature specs |
| Database | `docs/database-schema.md` | Data modeling |
| Infrastructure | `docs/infrastructure_plan.md` | DevOps |
| Progress | `PROGRESS.md` | Status check |
