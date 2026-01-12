# BeSync AI Agent Configuration

> **Purpose**: AI collaboration guidelines for the BeSync Dating Platform  
> **Version**: 7.0 (Trust-Grade AI Platform)  
> **Last Updated**: January 12, 2026  
> **Identity**: Trust-Grade AI Platform powered by Cognitive Intelligence System

---

## ⚖️ Platform Identity

> **"BeSync is a Trust-Grade AI Platform powered by a Cognitive Intelligence System."**

This is a **binding system-level contract**, not branding.

---

## 🚀 Session Initialization

**Every new AI session**, type this command to load the BeSync guidelines:

```
/BeSync-development
```

This will instruct the AI to:

1. Read `.agent/rules.md` (Trust-Grade Orchestrator identity)
2. Read `.agent/session-context.md` (Session continuity)
3. Acknowledge core promises and Operating Constraints
4. Load context documents based on your task

---

## 🧠 Trust-Grade Cognitive Intelligence System (v7.0)

The AI operates as a **Trust-Grade Cognitive Intelligence Orchestrator** coordinating 5 specialized agents and 3 cognitive layers:

### Multi-Agent Architecture

| Agent              | Role               | File                          |
| ------------------ | ------------------ | ----------------------------- |
| **🧠 Persona**     | Emotional modeling | `agents/persona-agent.md`     |
| **🔬 Matchmaking** | Compatibility      | `agents/matchmaking-agent.md` |
| **🛡️ Safety**      | Ethics (VETO)      | `agents/safety-agent.md`      |
| **💫 UX**          | Experience         | `agents/ux-agent.md`          |
| **📈 Growth**      | Retention          | `agents/growth-agent.md`      |

### Cognitive Layers (NEW in v6.0)

| Layer               | Purpose                               | Directory       |
| ------------------- | ------------------------------------- | --------------- |
| **🧬 Intelligence** | Continuous learning, self-improvement | `intelligence/` |
| **🔍 Audit**        | Self-review, safety audits, bias      | `audits/`       |
| **💜 Emotion**      | Emotional modeling, resonance         | `emotion/`      |

### Core Protocols (Preserved)

- **Chain of Thought**: Plan before coding
- **Review Mode**: Self-critique after coding
- **Constructive Insubordination**: Challenge violations of Core Promises

---

## 📁 Directory Structure

```
.agent/
├── README.md                 # This file - overview
├── rules.md                  # 🧠 Cognitive Intelligence Orchestrator
├── orchestration-contract.md # 🆕 Elite - Global agent authority & conflict resolution
├── session-context.md        # AI SESSION MEMORY
├── session-state.json        # Machine-readable session state
├── code-standards.md         # TypeScript & API standards
├── design-system.md          # Neuro-Aesthetics design principles
├── agents/                   # Multi-agent specifications
│   ├── README.md             # Agent ecosystem overview
│   ├── alignment-engine.md   # Central orchestrator (v6.0)
│   ├── persona-agent.md      # Psychology & emotional modeling
│   ├── matchmaking-agent.md  # Behavioral science
│   ├── safety-agent.md       # Ethics & compliance
│   ├── ux-agent.md           # Emotional experience
│   └── growth-agent.md       # Retention & monetization
├── intelligence/             # v6.0 - Learning & Self-Improvement
│   ├── learning-loops.md     # Continuous learning mechanisms
│   ├── reinforcement-strategy.md  # Agent feedback reinforcement
│   └── self-improvement-protocol.md  # Self-evolution guidelines
├── audits/                   # v6.0 - Audit & Trust Layer
│   ├── weekly-self-audit.md  # Weekly audit checklist
│   ├── safety-audit.md       # Safety-specific audits
│   └── bias-review.md        # Bias detection & mitigation
├── emotion/                  # v6.0 - Emotional Intelligence
│   ├── emotional-model.md    # Emotional state framework
│   ├── emotional-feedback-loop.md  # Real-time adaptation
│   └── emotional-resonance-metrics.md  # Emotional KPIs
├── resilience/               # 🆕 Elite - System Resilience Layer
│   ├── failure-modes.md      # Known failure modes catalog
│   └── recovery-protocol.md  # Recovery procedures
├── policies/                 # Governance policies
│   ├── README.md             # Policy overview
│   ├── alignment-policy.md   # Core principles
│   ├── ethics-policy.md      # Compliance + Escalation Path (v2.0)
│   └── bias-policy.md        # Fairness
├── metrics/                  # Evaluation framework
│   └── README.md             # KPIs & measurement
├── decisions/                # Architecture Decision Records
│   ├── README.md
│   └── 001-*.md, 002-*.md...
├── templates/                # Task templates
│   ├── README.md
│   └── feature-implementation.md
├── checklists/               # Verification checklists
│   ├── README.md
│   ├── session-start.md
│   ├── pre-commit.md
│   └── session-end.md
└── workflows/
    └── besync-development.md # Development workflow (START HERE)
```

---

## 🎯 Quick Reference

When starting a new AI session, these files are loaded in order:

| Order | File                 | Purpose                            |
| ----- | -------------------- | ---------------------------------- |
| 1     | `rules.md`           | Core identity, mission, principles |
| 2     | `session-context.md` | Last session summary, open items   |
| 3     | `code-standards.md`  | Before writing any code            |
| 4     | `design-system.md`   | Before designing UI/UX             |

---

## 📋 File Purposes

### rules.md (Main System Prompt)

The SOTA "State-of-the-Art" prompt containing:

- PhD-Level Agent Identity (3-Role Architecture)
- The BeSync Manifesto (Core Principles)
- Technical stack & standards
- BeSync core promises (immutable)
- 16 unique features reference
- Interaction guidelines

### session-context.md (NEW - AI Session Memory)

**Critical for session continuity:**

- Last session summary & accomplishments
- Open items & blockers
- Current working context (branch, files, domain)
- Important decisions made
- Quick resume checklist

> ⚠️ **Update this file at the end of every session** to prevent hallucinations!

### code-standards.md

Comprehensive coding guidelines:

- TypeScript configuration & conventions
- File organization patterns
- Function guidelines & documentation
- Error handling patterns
- Testing standards (AAA pattern)
- API design conventions
- Git commit standards
- Security checklist

### design-system.md

Neuro-Aesthetics based design system:

- Color psychology & palettes
- Animation principles (Anti-Dopamine)
- Typography & spacing
- Component patterns
- Accessibility standards
- Anti-patterns to avoid

### workflows/BeSync-development.md

Development workflow for AI collaboration:

- Session initialization steps
- Pre-task checklist
- Code standards shortcuts
- Git workflow
- Testing strategy
- **Session end protocol** (NEW)

---

## 🔧 Usage with Different AI Tools

### Antigravity/Gemini (This IDE)

The files in `.agent/` are automatically recognized. Use `/BeSync-development` to reference the workflow.

### Cursor IDE

✅ **Already configured!** The `.cursorrules` file is created in project root.

This is a condensed version optimized for Cursor's context window.

### ChatGPT/Claude

Copy the full content of `rules.md` and paste as system message.

### GitHub Copilot

Create `.github/copilot-instructions.md`:

```bash
cp .agent/rules.md .github/copilot-instructions.md
```

---

## 🔄 Version Control

All `.agent/` files should be committed to git and shared with the team.

```bash
git add .agent/
git commit -m "chore(config): update AI agent configuration"
```

---

## 📝 Session Workflow

### Starting a Session

1. Run `/BeSync-development` command
2. AI reads `rules.md` and `session-context.md`
3. AI acknowledges Core Promises
4. Review open items from last session
5. Load relevant context docs based on task type

### Ending a Session

1. Update `session-context.md` with:
   - What was accomplished
   - Open items / blockers
   - Decisions made
2. Update `PROGRESS.md` with session log entry
3. Commit changes

---

## 📊 Project Tracking Files

| File                 | Location  | Purpose                                   |
| -------------------- | --------- | ----------------------------------------- |
| `PROGRESS.md`        | Root      | Sprint tracking, session logs, milestones |
| `session-context.md` | `.agent/` | AI session memory, quick resume           |

> **Single Source of Truth**: Use `PROGRESS.md` for all project status information.

---

## 🎓 Philosophy

> "We are not building a dating app. We are architecting a Digital Renaissance
> where meaningful human connections triumph over dopamine-driven engagement."

**Remember:**

- Depth over Speed
- Biology over Algorithms
- Privacy over Data Mining
- Trust over Engagement Metrics

---

## ⚠️ Core Promises (IMMUTABLE)

Never suggest features that violate these:

| Promise                | Description                              |
| ---------------------- | ---------------------------------------- |
| ✅ Opt-In Auto-Renewal | Default OFF, user must explicitly enable |
| ❌ No Advertisements   | Ever. No exceptions.                     |
| ✅ Flex Premium        | Pause/unpause subscription anytime       |
| ✅ Anti-Dopamine       | No infinite scroll, no streak counters   |
| ✅ Privacy is Luxury   | GDPR baseline, data minimization         |
