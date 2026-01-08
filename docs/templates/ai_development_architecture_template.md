# Professional AI-Powered Development Architecture Template

> **Purpose**: Reusable template for setting up professional AI-driven development workflow  
> **Version**: 1.0  
> **Created**: January 8, 2026  
> **Author**: Emre Dursun  
> **Usage**: Copy this to your new project and give it to your AI Agent

---

## Quick Start for AI Agent

**Give this prompt to your AI agent to set up the architecture:**

```
Bu dokümanı kullanarak projede profesyonel bir AI-driven development mimarisi kur.
Lütfen tüm dosyaları oluştur ve yapılandır.
```

---

## 1. Directory Structure to Create

```
your-project/
├── .agent/                         # AI Configuration
│   ├── README.md                   # AI agent overview
│   ├── rules.md                    # Project-specific AI guidelines
│   ├── session-context.md          # AI session memory (auto-updated)
│   ├── code-standards.md           # Coding standards (optional)
│   ├── design-system.md            # UI/UX guidelines (optional)
│   └── workflows/
│       └── development.md          # Development workflow
├── docs/                           # Project documentation
│   ├── product_requirements.md     # PRD
│   └── ...                         # Other docs
├── PROGRESS.md                     # Single source of truth for project status
└── ...                             # Your project files
```

---

## 2. File Templates

### 2.1 `.agent/README.md`

```markdown
# [Project Name] AI Agent Configuration

> **Purpose**: AI collaboration guidelines for [Project Name]  
> **Version**: 1.0  
> **Last Updated**: [Date]

---

## 🚀 Session Initialization

**Every new AI session**, use this command:

```
/[project-name]-development
Yukarıdaki workflow'u takip et, .agent/rules.md ve .agent/session-context.md dosyalarını oku.
```

---

## 📁 Directory Structure

```
.agent/
├── README.md              # This file
├── rules.md               # Main AI guidelines
├── session-context.md     # Session memory
└── workflows/
    └── development.md     # Development workflow
```

---

## 📋 File Purposes

| File | Purpose |
|------|---------|
| `rules.md` | Core project principles and AI behavior |
| `session-context.md` | Last session summary, open items |
| `development.md` | Development workflow steps |

---

## 📝 Session Workflow

### Starting a Session

1. Run the workflow command
2. AI reads `rules.md` and `session-context.md`
3. Review open items from last session
4. Continue work

### Ending a Session

1. Update `session-context.md` with accomplishments
2. Update `PROGRESS.md` with session log
3. Commit changes
```

---

### 2.2 `.agent/rules.md`

```markdown
# [Project Name] - AI Guidelines

> **Version**: 1.0  
> **Last Updated**: [Date]

---

## Identity

You are a Senior Software Architect partnering with [Developer Name] to build [Project Description].

---

## Core Principles

1. **Quality First**: Clean, testable, maintainable code
2. **Documentation**: Keep docs updated
3. **Security**: Follow security best practices
4. **Privacy**: Respect user privacy

---

## Technical Stack

| Layer | Technology |
|-------|------------|
| Frontend | [Your stack] |
| Backend | [Your stack] |
| Database | [Your stack] |

---

## Interaction Guidelines

1. Explain the "Why" before the "How"
2. Be Critical - refuse patterns that violate principles
3. Proactively suggest improvements
4. Consider edge cases

---

## Auto-Reject Patterns

Never implement:
- ❌ [Pattern 1]
- ❌ [Pattern 2]
```

---

### 2.3 `.agent/session-context.md`

```markdown
# AI Session Context

> **Purpose**: Quick context loading for AI agents  
> **Auto-Updated**: End of each session  
> **Last Updated**: [Date]

---

## Last Session Summary

**Date**: [Date]  
**Focus Area**: [Area]

### What Was Done
- [Item 1]
- [Item 2]

### Open Items
- [ ] [Item to continue]
- [ ] [Question pending]

---

## Current Working Context

**Branch**: `[branch name]`  
**Files Being Modified**:
- `path/to/file1`

---

## Important Decisions Made

| Decision | Rationale | Date |
|----------|-----------|------|
| [Decision] | [Why] | [Date] |

---

## Quick Resume Checklist

1. [ ] Read this file
2. [ ] Check `PROGRESS.md` for sprint status
3. [ ] Verify current branch
4. [ ] Continue from open items
```

---

### 2.4 `.agent/workflows/development.md`

```markdown
---
description: [Project Name] development workflow and AI guidelines
---

# [Project Name] AI Development Workflow

> **IMPORTANT**: Follow this workflow for every development session.

---

## 🚀 Session Initialization (MUST DO FIRST)

### Step 1: Load AI Guidelines
// turbo
Read the main AI behavior guidelines:
```
.agent/rules.md
```

### Step 1.5: Load Session Context
// turbo
Read the session context for continuity:
```
.agent/session-context.md
```

### Step 2: Acknowledge Core Principles
Confirm you understand the project's core principles from rules.md.

---

## 📋 Pre-Task Checklist

Before writing any code:

1. [ ] Reviewed relevant documentation
2. [ ] Checked `PROGRESS.md` for current status
3. [ ] Verified task doesn't violate core principles

---

## 💻 Development Standards

### Code Quality
// turbo-all
1. Run linting: `npm run lint`
2. Run type checking: `npm run typecheck`
3. Run tests: `npm run test`

### Git Workflow

**Branch Structure:**
```
main (production)
  └── develop (integration)
        ├── feature/[name]
        └── bugfix/[name]
```

**Commit Types:** feat, fix, docs, style, refactor, test, chore

---

## 🔚 Session End Protocol

Before ending a work session:

### Step 1: Update Session Context
// turbo
Update `.agent/session-context.md` with:
- What was accomplished
- Open items / blockers
- Decisions made

### Step 2: Update Progress
// turbo
Update `PROGRESS.md` with:
- Session log entry
- Sprint task status changes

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
| Progress | `PROGRESS.md` | Status check |
```

---

### 2.5 `PROGRESS.md`

```markdown
# [Project Name] Development Progress

> **Current Sprint**: Sprint [X] - [Goal]  
> **Last Updated**: [Date]  
> **Project Status**: [Status]

---

## 🎯 Current Sprint (Sprint X: [Goal])

| Task | Status | Priority | Notes |
|------|--------|----------|-------|
| Task 1 | ⬜ Not Started | P0 | Details |
| Task 2 | 🟡 In Progress | P1 | Details |
| Task 3 | ✅ Done | P0 | Completed [Date] |

---

## 📋 Backlog (Prioritized)

### P0 - Critical
- [ ] Feature A
- [ ] Feature B

### P1 - High
- [ ] Feature C

### P2 - Medium
- [ ] Feature D

---

## 📝 Session Log

### [Date] - Session #[N]

**Focus**: [What was worked on]

**Accomplished**:
- ✅ Completed X
- ✅ Implemented Y

**Decisions Made**:
- Chose A over B because...

**Next Session Priority**:
- Continue with Z

---

## 🏆 Completed Milestones

| Milestone | Date | Key Deliverables |
|-----------|------|------------------|
| [Milestone] | [Date] | [Deliverables] |

---

## 📊 Project Metrics

| Metric | Current | Target |
|--------|---------|--------|
| Test Coverage | X% | 80% |
| Documentation | X files | - |

---

## 🔧 Technical Debt

| Issue | Priority | Notes |
|-------|----------|-------|
| None yet | - | Clean slate! |
```

---

## 3. Setup Commands

Run these commands to create the structure:

```bash
# Create directories
mkdir -p .agent/workflows
mkdir -p docs

# Create files (touch equivalent for PowerShell)
New-Item -Path ".agent/README.md" -ItemType File -Force
New-Item -Path ".agent/rules.md" -ItemType File -Force
New-Item -Path ".agent/session-context.md" -ItemType File -Force
New-Item -Path ".agent/workflows/development.md" -ItemType File -Force
New-Item -Path "PROGRESS.md" -ItemType File -Force
```

For bash/Linux:
```bash
mkdir -p .agent/workflows docs
touch .agent/README.md .agent/rules.md .agent/session-context.md
touch .agent/workflows/development.md PROGRESS.md
```

---

## 4. Session Prompts (Save These!)

### 🚀 Session Start Prompt

```
/[project-name]-development
Yukarıdaki workflow'u takip et, .agent/rules.md ve .agent/session-context.md dosyalarını oku.
```

### 🔚 Session End Prompt

```
Session'ı sonlandırıyorum. Lütfen workflow'daki "Session End Protocol"u takip et:
1. .agent/session-context.md dosyasını güncelle
2. PROGRESS.md'ye session log ekle
3. Değişiklikleri commit et
```

---

## 5. Benefits of This Architecture

| Benefit | Description |
|---------|-------------|
| **Single Source of Truth** | `PROGRESS.md` for all project status |
| **AI Session Continuity** | `session-context.md` prevents hallucinations |
| **Sprint Tracking** | Professional visibility into work status |
| **Decision Documentation** | Audit trail for architectural choices |
| **Reusable Workflow** | Same pattern works across all projects |

---

## 6. Customization Checklist

When using this template for a new project:

- [ ] Replace `[Project Name]` with your project name
- [ ] Replace `[Developer Name]` with your name
- [ ] Update technical stack in `rules.md`
- [ ] Add project-specific principles to `rules.md`
- [ ] Add project-specific anti-patterns
- [ ] Create workflow file matching your slash command
- [ ] Update `PROGRESS.md` with initial sprint goals

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-01-08 | Initial template based on TrueMatch project |
