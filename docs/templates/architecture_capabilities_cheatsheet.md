# 🏗️ Antigravity AI Kit — Capabilities Cheatsheet

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Practical guide to using the Trust-Grade AI Platform  
> **Updated**: February 5, 2026

---

## 🎯 How to Use This Guide

This cheatsheet provides **real-world examples** for every capability. Each section shows:

- **What it does** — Brief explanation
- **Real use cases** — Actual scenarios with exact commands
- **Where to find it** — File location

---

## 1️⃣ Trust-Grade Platform

**What**: Immutable operating constraints that prevent unsafe decisions.

### Real Use Cases

| Scenario                                    | What Happens                                        |
| ------------------------------------------- | --------------------------------------------------- |
| User asks "Add infinite scroll to feed"     | ❌ **Rejected** — Violates Anti-Dopamine principle  |
| User asks "Enable auto-renewal by default"  | ❌ **Rejected** — Core Promise violation            |
| Feature request conflicts with user privacy | ⚠️ **Safety Agent vetoes** and suggests alternative |

**Location**: `.agent/rules.md`

---

## 2️⃣ Multi-Agent Ecosystem (17+1)

**What**: Specialized agents automatically activate based on your task.

### Real Use Cases

| What You Do                                   | Agent Activated       | What Happens                                |
| --------------------------------------------- | --------------------- | ------------------------------------------- |
| "Plan phone verification feature"             | **Planner**           | Creates implementation plan with steps      |
| "Review this code for security issues"        | **Security Reviewer** | Scans for vulnerabilities, OWASP checks     |
| "Why is this user matching algorithm biased?" | **Safety Agent**      | Analyzes for discrimination, suggests fixes |
| "This UI feels cold and technical"            | **UX Agent**          | Suggests emotional design improvements      |

**Location**: `.agent/agents/`

---

## 3️⃣ Command System (33 Commands) — Real Examples

### Planning & Management Commands (7)

#### `/plan` — Planning Before Coding

```
/plan Add phone verification using MessageBird for Sprint 2
```

**Result**: Creates `implementation_plan.md` with schema changes, API endpoints, test cases.

---

#### `/track:new` — Start Feature Track 🆕 v11.0

```
/track:new mobile-auth-flow
```

**Result**: Creates `.tracks/mobile-auth-flow/` with:

- `spec.md` — Feature specification
- `plan.md` — Implementation plan
- `progress.md` — Progress tracking
- `decisions.md` — Track-specific decisions

---

#### `/track:status` — View Track Progress 🆕 v11.0

```
/track:status
```

**Result**:

```
📍 Current Track: mobile-auth-flow
Progress: ████████████░░░░░░░░ 60%
Phase: 3/5 - Frontend Integration
Tasks: 12/20 complete
```

---

#### `/setup` — Configure Project Context 🆕 v11.0

```
/setup
```

**Result**: Interactive wizard to configure:

- Product context (users, goals)
- Tech stack (languages, frameworks)
- Workflow (TDD, git branching)

---

#### `/onboard` — New Team Member Setup 🆕 v11.0

```
/onboard
```

**Result**: 5-step structured introduction:

1. Identity & Philosophy
2. Architecture Overview
3. Development Workflow
4. Code Standards
5. Current Context

---

### Development Commands (3)

#### `/tdd` — Test-Driven Development

```
/tdd Create VerificationService with sendOTP and verifyOTP methods
```

**Result**:

1. Writes failing test first
2. Implements minimal code to pass
3. Refactors for cleanliness
4. All tests green ✅

---

#### `/implement` — Execute Plan with Tracking 🆕 v11.0

```
/implement
```

**Result**:

- Loads current track's `plan.md`
- Finds next incomplete task
- Executes task
- Updates progress
- Continues to next task (with confirmation)

---

#### `/build-fix` — Fix Compilation Errors

```
/build-fix
```

**When to use**: After `npm run build` fails
**Result**: Analyzes error, applies fix, verifies build passes

---

### Quality Commands (3)

#### `/verify` — Full Quality Check

```
/verify
```

**Result**:

```
✅ Build: Passed
✅ TypeScript: No errors
✅ Lint: 0 warnings
✅ Tests: 72/72 passing
✅ Coverage: 85%
✅ Security: No vulnerabilities
```

---

#### `/code-review` — Quality Review

```
/code-review services/core-api/src/domains/identity/
```

**Result**:

- Code quality score: 8.5/10
- Security issues: None
- Suggestions: "Consider adding rate limiting"

---

#### `/security-scan` — Deep Security Audit

```
/security-scan Check authentication module for OWASP Top 10
```

**Result**:

- SQL Injection: ✅ Protected
- XSS: ✅ Protected
- Recommendations provided

---

### Git & Pull Request Commands (3) 🆕

#### `/pr` — Create Pull Request

```
/pr
```

**Result**: Creates PR with auto-generated description from commits and plan.md

---

#### `/git` — Smart Git Operations

```
/git commit "Add phone verification"
```

**Result**: Semantic commit with conventional format, auto-staging

---

#### `/review-pr` — Review Existing PR

```
/review-pr 42
```

**Result**: Reviews PR #42 against BeSync standards, security checks, code quality

---

### Research & Exploration Commands (3) 🆕

#### `/research` — Structured Web Research

```
/research What are best practices for phone verification UX?
```

**Result**: Creates research report with sources, recommendations, and trade-offs

---

#### `/brainstorm` — Multi-Perspective Ideation

```
/brainstorm How should we handle profile photo moderation?
```

**Result**: Ideas from multiple agent perspectives (Safety, UX, Growth, Security)

---

#### `/scout` — Codebase Exploration

```
/scout How does auth flow work in this codebase?
```

**Result**: Navigates codebase, maps dependencies, explains architecture

---

### Database & Integration Commands (2) 🆕

#### `/db` — Database Schema Design

```
/db Design schema for user preferences with Prisma
```

**Result**: Prisma schema proposal with migrations, indexes, and relations

---

#### `/integrate` — Third-Party Integration

```
/integrate Set up MessageBird for SMS verification
```

**Result**: Integration plan with env vars, service setup, error handling

---

### Operations & DevOps Commands (4) 🆕

#### `/deploy` — Deployment Orchestration

```
/deploy staging
```

**Result**: Pre-flight checks, deployment steps, rollback plan

---

#### `/rollback` — Safe Rollback

```
/rollback to v2.3.1
```

**Result**: Rollback procedure with data migration verification

---

#### `/notify` — Multi-Platform Notifications

```
/notify "Deployment complete" --slack --email
```

**Result**: Sends notifications to configured channels

---

#### `/metrics` — Performance Dashboard

```
/metrics
```

**Result**: Session metrics, code quality trends, coverage reports

---

#### `/insights` — Pattern Recognition

```
/insights
```

**Result**: AI-detected patterns, recurring issues, optimization suggestions

---

### Session Commands (3)

#### `/status` — Where Am I?

```
/status
```

**Result**:

```
Session: #54
Branch: develop (clean)
Sprint: 3 - Full-Stack Auth Vertical
Next Task: Backend Integration Test (P0)
```

---

#### `/checkpoint` — Save Progress

```
/checkpoint
```

**When to use**: After completing a feature, before breaks, before risky changes

---

#### `/compact` — Manage Context

```
/compact
```

**When to use**: Long sessions, context getting full

---

### Knowledge Commands (4)

#### `/knowledge` — Query Knowledge Base

```
/knowledge What SMS provider did we choose and why?
```

**Result**: "Per ADR-003, MessageBird was selected for EU compliance."

---

#### `/index` — Reindex Codebase

```
/index
```

**When to use**: After major refactoring or adding new modules

---

#### `/analyze-image` — Visual Analysis

```
/analyze-image [attach screenshot] Check if this follows our design system
```

**Result**: Analyzes UI against design system guidelines

---

#### `/eval` — Performance Metrics

```
/eval
```

**Result**: Session metrics including tasks completed, code quality, coverage

---

## 4️⃣ Skills Framework (23 Skills) — When They Activate

### Core Skills (6)

| Skill                   | Triggered By                     | Real Example                               |
| ----------------------- | -------------------------------- | ------------------------------------------ |
| **verification-loop**   | `/verify`                        | Before creating PR                         |
| **continuous-learning** | `/learn` or session end          | "Save the MessageBird integration pattern" |
| **strategic-compact**   | `/compact` or auto (70% context) | Long debugging session                     |
| **eval-harness**        | `/eval`                          | Weekly performance review                  |
| **image-processing**    | `/analyze-image`                 | Reviewing UI screenshots                   |
| **knowledge-indexing**  | `/index`                         | After adding new domain module             |

### Domain Skills (9) 🆕 v1.1.0

| Skill                     | Purpose                     | Real Example                |
| ------------------------- | --------------------------- | --------------------------- |
| **api-patterns**          | RESTful API design          | Designing endpoints         |
| **architecture**          | System design patterns      | DDD, hexagonal architecture |
| **clean-code**            | Code quality principles     | Refactoring legacy code     |
| **database-design**       | Schema & query optimization | Prisma migrations           |
| **frontend-design**       | React/RN component patterns | Building UI components      |
| **nodejs-best-practices** | Node.js patterns            | NestJS services             |
| **systematic-debugging**  | Debugging methodology       | Investigating bugs          |
| **testing-patterns**      | Test strategies             | TDD, integration tests      |
| **typescript-expert**     | Advanced TypeScript         | Generics, utility types     |

### Specialized Skills (8) 🆕 v1.1.0

| Skill                       | Purpose                    | Real Example                 |
| --------------------------- | -------------------------- | ---------------------------- |
| **deployment-procedures**   | CI/CD & deployment         | Vercel, GitHub Actions       |
| **vulnerability-scanner**   | Security testing           | OWASP Top 10 checks          |
| **performance-profiling**   | Performance optimization   | Profiling API response times |
| **i18n-localization**       | Multi-language support     | Adding Turkish translations  |
| **docker-expert**           | Container best practices   | Multi-stage builds           |
| **shell-scripting**         | Bash/PowerShell automation | Build scripts                |
| **documentation-templates** | Documentation standards    | README, API docs             |
| **seo-fundamentals**        | Technical SEO              | Meta tags, sitemap           |

---

## 5️⃣ Workflows (10) — Structured Procedures 🆕 v1.1.0

| Workflow               | Trigger               | Purpose                         |
| ---------------------- | --------------------- | ------------------------------- |
| **besync-development** | `/besync-development` | Main development workflow       |
| **debug**              | `/debug`              | Systematic debugging procedure  |
| **enhance**            | `/enhance`            | Feature enhancement workflow    |
| **orchestrate**        | `/orchestrate`        | Multi-agent task coordination   |
| **preview**            | `/preview`            | Preview deployment workflow     |
| **ui-ux-pro-max**      | `/ui-ux-pro-max`      | Premium UI/UX design workflow   |
| **deploy** 🆕          | `/deploy`             | Deployment checklist & rollback |
| **brainstorm** 🆕      | `/brainstorm`         | Structured ideation sessions    |
| **create** 🆕          | `/create`             | Wizard-style feature creation   |
| **test** 🆕            | `/test`               | Comprehensive testing workflow  |

---

## 6️⃣ Hooks System — Automatic Actions

| Event                 | What Happens Automatically                           |
| --------------------- | ---------------------------------------------------- |
| **Session starts**    | Loads `session-state.json`, checks for stale context |
| **Before file write** | Validates path, checks for sensitive data            |
| **After code change** | Suggests running tests if in test file               |
| **Context >70% full** | Suggests `/compact` command                          |
| **Session ends**      | Auto-saves state, creates checkpoint                 |

---

## 6️⃣ Dynamic Contexts — Automatic Mode Switching

| Mode          | Activates When                    | Behavior Change                     |
| ------------- | --------------------------------- | ----------------------------------- |
| **dev**       | Writing implementation code       | Full code generation, verbose       |
| **review**    | Using `/code-review`              | Critical analysis, security focus   |
| **research**  | Exploring files, asking questions | Explanatory, shows context          |
| **planning**  | Using `/plan`                     | Design thinking, trade-off analysis |
| **debugging** | Investigating bugs                | Hypothesis-driven, systematic       |

---

## 7️⃣ Track Management — Feature Lifecycle 🆕 v11.0

### Workflow Example

```bash
# 1. Start formal track
/track:new user-profile-v2

# 2. Define specification (interactive)
# ... answer questions about feature

# 3. Check status anytime
/track:status

# 4. Execute plan
/implement

# 5. Complete track
/track:complete
```

### Track Commands Summary

| Command           | Purpose                  |
| :---------------- | :----------------------- |
| `/track:new`      | Initialize feature track |
| `/track:status`   | View current progress    |
| `/track:complete` | Archive completed track  |
| `/track:pause`    | Pause to switch context  |
| `/track:resume`   | Resume paused track      |

---

## 🚀 Complete Workflow Examples

### Example 1: Full Feature Track (v11.0 Style)

```bash
# 1. Start formal track
/track:new phone-verification

# 2. After spec generation, implement
/implement

# 3. During implementation, TDD for each component
/tdd Create PhoneVerificationService

# 4. Full verification
/verify

# 5. Code review
/code-review

# 6. Complete track
/track:complete
```

### Example 2: Quick Bug Fix

```bash
/status
/tdd Fix sync calculation edge case
/verify
/checkpoint
```

### Example 3: New Team Member Onboarding

```bash
/onboard
# Follow 5-step walkthrough
/setup --verify
# Confirm configuration
/track:status
# See available work
```

---

## 📁 Quick Reference: File Locations

| What You Need            | Where to Find It             |
| ------------------------ | ---------------------------- |
| Core rules & constraints | `.agent/rules.md`            |
| Product context          | `.agent/product.md` 🆕       |
| Knowledge routing        | `.agent/knowledge-hub.md` 🆕 |
| Session state (machine)  | `.agent/session-state.json`  |
| Session context (human)  | `.agent/session-context.md`  |
| Past decisions           | `.agent/decisions/`          |
| Agent specifications     | `.agent/agents/`             |
| Command docs (33)        | `.agent/commands/`           |
| Skills (23)              | `.agent/skills/`             |
| Workflows (10)           | `.agent/workflows/`          |
| Hook configs             | `.agent/hooks/`              |
| Governance policies      | `.agent/policies/`           |

---

## ⚡ Quick Command Reference (33 Commands)

### Planning & Management

```
/plan [feature]     → "Create a plan before I code"
/track:new [name]   → "Start formal feature track" 🆕
/track:status       → "Where is my track?" 🆕
/setup              → "Configure project context" 🆕
/onboard            → "Get me up to speed" 🆕
/checkpoint         → "Save my progress"
```

### Development

```
/tdd [component]    → "Build this test-first"
/implement          → "Execute the plan" 🆕
/build-fix          → "Fix compilation errors"
```

### Quality

```
/verify             → "Check everything works"
/code-review        → "Review my code quality"
/security-scan      → "Check for vulnerabilities"
```

### Git & PRs 🆕

```
/pr                 → "Create PR with auto-description"
/git [action]       → "Smart git with semantic commits"
/review-pr [#]      → "Review existing PR"
```

### Research & Exploration 🆕

```
/research [topic]   → "Structured web research"
/brainstorm [idea]  → "Multi-perspective ideation"
/scout [question]   → "Codebase exploration"
```

### Database & Integration 🆕

```
/db [schema]        → "Database schema design"
/integrate [svc]    → "Third-party integration"
```

### Operations & DevOps 🆕

```
/deploy [env]       → "Deployment orchestration"
/rollback [ver]     → "Safe rollback procedures"
/notify [msg]       → "Multi-platform notifications"
/metrics            → "Performance dashboard"
/insights           → "Pattern recognition"
```

### Session

```
/status             → "Where am I? What's next?"
/learn              → "What did I learn today?"
/compact            → "Manage context window"
```

### Knowledge

```
/knowledge [?]      → "What do we know about X?"
/index              → "Reindex codebase"
/analyze-image      → "Look at this screenshot"
/eval               → "Show performance metrics"
```
