---
name: continuous-learning
description: Automatically extract reusable patterns from sessions and save them as learned skills. Integrates with PAAL cycle.
trigger: /learn command, session end
---

# Continuous Learning Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Extract patterns from sessions for continuous improvement  
> **Updated**: February 5, 2026

---

## Overview

Build a project-specific knowledge base by extracting reusable patterns from development sessions. This skill implements the PAAL (Perceive-Adapt-Apply-Learn) continuous learning cycle for Trust-Grade intelligence improvement.

---

## 🎯 Purpose

Build a project-specific knowledge base by extracting patterns from development sessions. This skill implements the PAAL (Perceive-Adapt-Apply-Learn) continuous learning cycle.

---

## 🔄 PAAL Cycle Integration

```
┌─────────────────────────────────────────────────┐
│              PAAL LEARNING CYCLE                │
│                                                  │
│    ┌──────────┐         ┌──────────┐            │
│    │ PERCEIVE │────────►│  ADAPT   │            │
│    │ Observe  │         │ Identify │            │
│    │ session  │         │ patterns │            │
│    └──────────┘         └────┬─────┘            │
│         ▲                    │                   │
│         │                    ▼                   │
│    ┌──────────┐         ┌──────────┐            │
│    │  LEARN   │◄────────│  APPLY   │            │
│    │ Update   │         │  Save    │            │
│    │ knowledge│         │ skills   │            │
│    └──────────┘         └──────────┘            │
│                                                  │
└─────────────────────────────────────────────────┘
```

---

## 📋 Pattern Types

| Pattern Type         | Description                    | Example                    |
| -------------------- | ------------------------------ | -------------------------- |
| **Error Resolution** | How specific errors were fixed | Prisma client regeneration |
| **User Corrections** | Patterns from user feedback    | Preferred commit style     |
| **Workarounds**      | Solutions to framework quirks  | NestJS circular deps       |
| **Best Practices**   | Effective approaches           | Rate limiting patterns     |
| **Project Specific** | BeSync conventions             | Alignment terminology      |

---

## 🔍 Pattern Detection Process

### 1. Session Analysis

Analyze session for:

- Error → Resolution sequences
- User corrections to agent behavior
- Repeated patterns
- Novel solutions

### 2. Pattern Extraction

For each candidate pattern:

- **Context**: When does this apply?
- **Problem**: What issue was solved?
- **Solution**: What was the fix?
- **Verification**: Did it actually work?

### 3. Quality Filter

Only save patterns that are:

- ✅ Generalizable (not one-time fixes)
- ✅ Verified (actually worked)
- ✅ Valuable (saves future time)
- ✅ BeSync-aligned (respects principles)

### 4. Skill Saving

Save to appropriate location:

```
skills/
├── backend-patterns/     # API, DB, caching
├── frontend-patterns/    # React, UI
├── security/             # Security patterns
├── testing/              # Test patterns
└── learned/              # Auto-extracted patterns
```

---

## 📝 Learning Output Format

````markdown
# Learning Extraction Report

## Session Summary

- **Session ID**: session-033
- **Duration**: 2 hours
- **Focus**: Phone verification implementation
- **Messages Analyzed**: 45

## Patterns Extracted

### Pattern 1: MessageBird Error Handling

**Type**: Error Resolution
**Confidence**: High
**Reusability**: High

**Context**:
When integrating MessageBird SMS verification

**Problem**:
MessageBird API returns cryptic error codes

**Solution**:

```typescript
try {
  const result = await messagebird.verify.create({
    recipient: phone,
    originator: 'BeSync',
  });
} catch (error) {
  if (error.errors?.[0]?.code === 21) {
    throw new BadRequestException('Invalid phone format');
  }
  if (error.errors?.[0]?.code === 25) {
    throw new TooManyRequestsException('Rate limited');
  }
  throw error;
}
```
````

**Saved To**: `skills/backend-patterns/messagebird-errors.md`

---

### Pattern 2: [Next Pattern]

...

## Patterns Rejected

| Pattern            | Reason                 |
| ------------------ | ---------------------- |
| Typo fix           | One-time, not reusable |
| External API issue | Not our code           |

## PAAL Cycle Status

- [x] Perceive: Session analyzed
- [x] Adapt: 2 patterns identified
- [x] Apply: Patterns saved to skills
- [x] Learn: Knowledge base updated

## Knowledge Base Stats

- **Total Skills**: 15
- **New This Session**: 2
- **Last Updated**: 2026-01-23

````

---

## ⚙️ Configuration

```json
{
  "min_session_length": 10,
  "extraction_threshold": "medium",
  "patterns_to_detect": [
    "error_resolution",
    "user_corrections",
    "workarounds",
    "best_practices",
    "project_specific"
  ],
  "ignore_patterns": [
    "simple_typos",
    "one_time_fixes",
    "external_api_issues"
  ],
  "learned_skills_path": ".agent/skills/learned/"
}
````

---

## 🔗 Integration with Intelligence Layer

This skill connects with:

- `intelligence/learning-loops.md` — PAAL cycle definition
- `intelligence/reinforcement-strategy.md` — Pattern reinforcement
- `intelligence/self-improvement-protocol.md` — Evolution guidelines

---

## 📌 Best Practices

1. **Run at session end** — Capture all learnings
2. **Quality over quantity** — Only save valuable patterns
3. **Verify before saving** — Ensure pattern actually works
4. **Categorize properly** — Put in right skills folder
5. **Review periodically** — Prune outdated patterns

---

## Quick Reference

| Phase | Action |
|:------|:-------|
| Perceive | Analyze session logs |
| Adapt | Identify reusable patterns |
| Apply | Save to skills folder |
| Learn | Update knowledge base |

### Pattern Worth Saving
- Error  Resolution pairs
- User corrections (preferred style)
- Workarounds for framework quirks
- Project-specific conventions
