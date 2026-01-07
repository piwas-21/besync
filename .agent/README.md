# TrueMatch AI Agent Configuration

> **Purpose**: AI collaboration guidelines for the TrueMatch Dating Platform  
> **Version**: 2.0  
> **Last Updated**: January 8, 2026

---

## 🚀 Session Initialization

**Every new AI session**, type this command to load the TrueMatch guidelines:

```
/truematch-development
```

This will instruct the AI to:
1. Read `.agent/rules.md` (Digital Renaissance principles)
2. Read `.agent/session-context.md` (Session continuity)
3. Acknowledge core promises
4. Load context documents based on your task

---

## 📁 Directory Structure

```
.agent/
├── README.md              # This file - overview
├── rules.md               # 🎯 MAIN SYSTEM PROMPT (Digital Renaissance)
├── session-context.md     # 🆕 AI SESSION MEMORY (updated each session)
├── code-standards.md      # TypeScript & API standards
├── design-system.md       # Neuro-Aesthetics design principles
└── workflows/
    └── truematch-development.md  # Development workflow (START HERE)
```

---

## 🎯 Quick Reference

When starting a new AI session, these files are loaded in order:

| Order | File | Purpose |
|-------|------|---------|
| 1 | `rules.md` | Core identity, mission, principles |
| 2 | `session-context.md` | Last session summary, open items |
| 3 | `code-standards.md` | Before writing any code |
| 4 | `design-system.md` | Before designing UI/UX |

---

## 📋 File Purposes

### rules.md (Main System Prompt)

The synthesized "Digital Renaissance" prompt containing:
- AI identity and mission
- The Manifesto (4 core principles)
- Technical stack & standards
- TrueMatch core promises (immutable)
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

### workflows/truematch-development.md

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

The files in `.agent/` are automatically recognized. Use `/truematch-development` to reference the workflow.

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

1. Run `/truematch-development` command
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

| File | Location | Purpose |
|------|----------|---------|
| `PROGRESS.md` | Root | Sprint tracking, session logs, milestones |
| `session-context.md` | `.agent/` | AI session memory, quick resume |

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

| Promise | Description |
|---------|-------------|
| ✅ Opt-In Auto-Renewal | Default OFF, user must explicitly enable |
| ❌ No Advertisements | Ever. No exceptions. |
| ✅ Flex Premium | Pause/unpause subscription anytime |
| ✅ Anti-Dopamine | No infinite scroll, no streak counters |
| ✅ Privacy is Luxury | GDPR baseline, data minimization |
