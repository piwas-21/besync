# 🏗️ BeSync v11.0 Architecture Capabilities Cheatsheet

> **Purpose**: Practical guide to using the Trust-Grade AI Platform effectively  
> **Version**: 11.0 (Full Industry Parity)  
> **Last Updated**: January 23, 2026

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

## 3️⃣ Command System — Real Examples

### `/plan` — Planning Before Coding

```
/plan Add phone verification using MessageBird for Sprint 2
```

**Result**: Creates `implementation_plan.md` with:

- Schema changes needed (phoneVerified field)
- API endpoints to create
- Test cases to write
- Estimated effort

---

### `/tdd` — Test-Driven Development

```
/tdd Create VerificationService with sendOTP and verifyOTP methods
```

**Result**:

1. Writes failing test first: `verification.service.spec.ts`
2. Implements minimal code to pass
3. Refactors for cleanliness
4. All tests green ✅

---

### `/verify` — Full Quality Check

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

### `/code-review` — Quality Review

```
/code-review services/core-api/src/domains/identity/verification/
```

**Result**:

- Code quality score: 8.5/10
- Security issues: None
- Suggestions: "Consider adding rate limiting to OTP endpoint"

---

### `/security-scan` — Deep Security Audit

```
/security-scan Check authentication module for OWASP Top 10
```

**Result**:

- SQL Injection: ✅ Protected (Prisma ORM)
- XSS: ✅ Protected (input validation)
- Recommendation: "Add CSRF token to state-changing endpoints"

---

### `/build-fix` — Fix Compilation Errors

```
/build-fix
```

**When to use**: After `npm run build` fails
**Result**: Analyzes error, applies fix, verifies build passes

---

### `/status` — Where Am I?

```
/status
```

**Result**:

```
Session: #34
Branch: develop (clean)
Sprint: 2 - Trust & Safety
Next Task: Phone Verification (P0)
Blockers: None
```

---

### `/checkpoint` — Save Progress

```
/checkpoint
```

**When to use**:

- After completing a feature
- Before taking a break
- Before risky changes

**Result**: Updates `session-state.json` and `session-context.md`

---

### `/learn` — Extract Patterns

```
/learn
```

**When to use**: End of productive session
**Result**:

- Documents what worked well
- Saves reusable patterns
- Updates continuous learning logs

---

### `/compact` — Manage Context

```
/compact
```

**When to use**: Long sessions, context getting full
**Result**: Summarizes conversation, preserves critical info, frees space

---

### `/knowledge` — Query Knowledge Base

**Example 1: Find past decisions**

```
/knowledge What SMS provider did we choose and why?
```

**Result**: "Per ADR-003, MessageBird was selected for EU compliance, WhatsApp support, and competitive pricing."

**Example 2: Understand architecture**

```
/knowledge How does the Alignment Engine calculate compatibility?
```

**Result**: Returns relevant code snippets and documentation about alignment scoring.

**Example 3: Find implementation patterns**

```
/knowledge How did we implement email verification?
```

**Result**: Shows EmailService implementation, token flow, and test patterns.

---

### `/index` — Reindex Codebase

```
/index
```

**When to use**:

- After major refactoring
- After adding new modules
- Knowledge queries return stale results

---

### `/analyze-image` — Visual Analysis

**Example 1: UI Review**

```
/analyze-image [attach screenshot] Check if this follows our design system
```

**Result**: "The button uses incorrect border-radius (8px vs required 999px for human actions). Colors align with Bioluminescent palette."

**Example 2: Compare Designs**

```
/analyze-image [attach mockup] Compare this to our Crystalline Organic strategy
```

**Example 3: User Photo Verification**

```
/analyze-image [attach photo] Verify this meets our photo guidelines
```

---

### `/eval` — Performance Metrics

```
/eval
```

**Result**:

```
Session Metrics:
- Tasks Completed: 5
- Code Quality Avg: 8.7/10
- Test Coverage Delta: +3%
- Time per Feature: 45 min avg
```

---

## 4️⃣ Skills Framework — When They Activate

| Skill                   | Triggered By                     | Real Example                               |
| ----------------------- | -------------------------------- | ------------------------------------------ |
| **verification-loop**   | `/verify`                        | Before creating PR for phone verification  |
| **continuous-learning** | `/learn` or session end          | "Save the MessageBird integration pattern" |
| **strategic-compact**   | `/compact` or auto (70% context) | Long debugging session                     |
| **eval-harness**        | `/eval`                          | Weekly performance review                  |
| **image-processing**    | `/analyze-image`                 | Reviewing UI screenshots                   |
| **knowledge-indexing**  | `/index`                         | After adding new domain module             |

---

## 5️⃣ Hooks System — Automatic Actions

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

## 7️⃣ Decision Memory (ADRs) — Preventing Repeated Discussions

### Real Examples

**Before asking about SMS provider:**

```
/knowledge SMS provider decision
```

→ Returns ADR-003: MessageBird selected (don't rediscuss)

**Before designing auth flow:**

```
Check .agent/decisions/ for auth-related ADRs
```

→ Prevents rehashing already-decided patterns

---

## 🚀 Complete Workflow Examples

### Example 1: Implement Phone Verification

```bash
# 1. Start session
/status

# 2. Plan the feature
/plan Implement phone verification with MessageBird OTP

# 3. After plan approval, implement with TDD
/tdd Create PhoneVerificationService

# 4. Implement controller
/tdd Create PhoneVerificationController

# 5. Full verification
/verify

# 6. Code review before commit
/code-review

# 7. Save progress
/checkpoint
```

### Example 2: Debug User Sync Issue

```bash
# 1. Check current state
/status

# 2. Research existing implementation
/knowledge How does user syncing work?

# 3. Analyze the problematic code
/analyze-image [attach error screenshot]

# 4. Fix with TDD
/tdd Fix sync calculation edge case

# 5. Verify fix
/verify

# 6. Document lesson learned
/learn
```

### Example 3: Security Audit Before Release

```bash
# 1. Full security scan
/security-scan Review entire auth module

# 2. Check for sensitive data exposure
/code-review Check DTOs for data leakage

# 3. Verify all tests pass
/verify

# 4. Final review
/status
```

---

## 📁 Quick Reference: File Locations

| What You Need            | Where to Find It            |
| ------------------------ | --------------------------- |
| Core rules & constraints | `.agent/rules.md`           |
| Session state (machine)  | `.agent/session-state.json` |
| Session context (human)  | `.agent/session-context.md` |
| Past decisions           | `.agent/decisions/`         |
| Agent specifications     | `.agent/agents/`            |
| Command docs             | `.agent/commands/`          |
| Skill workflows          | `.agent/skills/`            |
| Hook configs             | `.agent/hooks/`             |
| Governance policies      | `.agent/policies/`          |

---

## ⚡ Quick Command Reference

```
/status          → "Where am I? What's next?"
/plan [feature]  → "Create a plan before I code"
/tdd [component] → "Build this test-first"
/verify          → "Check everything works"
/code-review     → "Review my code quality"
/security-scan   → "Check for vulnerabilities"
/checkpoint      → "Save my progress"
/learn           → "What did I learn today?"
/knowledge [?]   → "What do we already know about X?"
/analyze-image   → "Look at this screenshot"
```
