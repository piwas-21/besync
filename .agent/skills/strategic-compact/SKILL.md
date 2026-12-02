---
name: strategic-compact
description: Context window management with strategic compaction at logical workflow boundaries. Preserves important context.
trigger: /compact command, threshold detection
---

# Strategic Compact Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Strategic context window management at logical boundaries  
> **Updated**: February 5, 2026

---

## Overview

Manage context window effectively by suggesting compaction at strategic points rather than arbitrary auto-compaction. This preserves important context through task phases and ensures key decisions are not lost during long development sessions.

---

## 🎯 Purpose

Manage context window effectively by suggesting compaction at strategic points rather than arbitrary auto-compaction. This preserves important context through task phases.

---

## 🧠 Why Strategic Compaction?

### Problem with Auto-Compaction

- Triggers at arbitrary points
- Often mid-task, losing critical context
- No awareness of logical task boundaries
- Can interrupt complex multi-step operations

### Strategic Compaction Benefits

- Happens at natural boundaries
- Preserves implementation plans
- Fresh start for next phase
- Maintains key decisions

---

## 📋 When to Compact

### ✅ Good Times to Compact

| Scenario                         | Reason                         |
| -------------------------------- | ------------------------------ |
| After planning, before execution | Keep plan, clear exploration   |
| After completing milestone       | Fresh start for next phase     |
| Before major context shift       | Clear previous task context    |
| After debugging session          | Error context no longer needed |

### ❌ Bad Times to Compact

| Scenario            | Reason                      |
| ------------------- | --------------------------- |
| Mid-implementation  | Lose important context      |
| During debugging    | Need error context          |
| Before verification | Need implementation context |
| Mid-refactoring     | Lose dependency awareness   |

---

## 🔄 Compaction Flow

```
┌─────────────────────────────────────────────────┐
│            STRATEGIC COMPACTION FLOW            │
│                                                  │
│   1. Analyze Context                            │
│      ├── Current usage estimate                 │
│      ├── Tool calls this session                │
│      └── Task phase                             │
│                                                  │
│   2. Identify Boundary                          │
│      ├── Is task phase complete?                │
│      ├── Is there a natural break?              │
│      └── What needs preservation?               │
│                                                  │
│   3. Preserve Critical                          │
│      ├── Operating Constraints                  │
│      ├── Implementation plan                    │
│      ├── Key decisions (ADRs)                   │
│      └── Current task state                     │
│                                                  │
│   4. Execute Compaction                         │
│      └── Clear non-essential context            │
│                                                  │
└─────────────────────────────────────────────────┘
```

---

## 📊 Context Analysis

### Threshold Detection

| Metric           | Threshold | Suggestion          |
| ---------------- | --------- | ------------------- |
| Tool calls       | > 50      | Consider compacting |
| Session length   | > 2 hours | Consider compacting |
| Context estimate | > 70%     | Strongly recommend  |

### What to Preserve

| Category      | Always Preserve                   |
| ------------- | --------------------------------- |
| **Identity**  | Operating Constraints, Identity   |
| **Task**      | Current task, implementation plan |
| **Decisions** | Key decisions, ADR references     |
| **State**     | session-state.json content        |

### What Can Be Cleared

| Category         | Safe to Clear                 |
| ---------------- | ----------------------------- |
| **Exploration**  | Research that led to decision |
| **Errors**       | Resolved error context        |
| **Alternatives** | Rejected options              |
| **Discussion**   | Completed conversations       |

---

## 📝 Compaction Report Format

```markdown
# Context Analysis

## Current State

| Metric            | Value          |
| ----------------- | -------------- |
| Estimated Context | ~65,000 tokens |
| Tool Calls        | 47             |
| Session Duration  | 1h 45m         |
| Task Phase        | Implementation |

## Recommendation

### Status: ⚠️ Consider Compacting

**Suggested Timing**: After current implementation phase

### If You Compact Now

#### Will Preserve

- ✅ Operating Constraints
- ✅ BeSync Core Promises
- ✅ Implementation plan for v9.0
- ✅ Current task state
- ✅ Key decisions made

#### Will Lose

- ⚪ Exploration of Everything Claude Code
- ⚪ Error resolution context (resolved)
- ⚪ Alternative approaches discussed

### Proceed?

Options:

1. **Compact now** — Clear exploration context
2. **Wait** — After completing current phase
3. **Skip** — Continue without compacting

Enter choice: (1/2/3)
```

---

## ⚙️ Configuration

```json
{
  "tool_call_threshold": 50,
  "reminder_interval": 25,
  "preserve_categories": [
    "operating_constraints",
    "implementation_plan",
    "current_task",
    "key_decisions"
  ],
  "auto_suggest": true,
  "force_checkpoint_before": true
}
```

---

## 🔗 Integration

| Component          | Integration               |
| ------------------ | ------------------------- |
| `/compact` command | Invokes this skill        |
| `/checkpoint`      | Should run before compact |
| session-state.json | Preserved across compact  |
| session-context.md | Summary preserved         |

---

## 📌 Best Practices

1. **Checkpoint first** — Always save state before compacting
2. **Natural boundaries** — Compact at phase completions
3. **Don't force** — If unsure, wait for better timing
4. **Review preservation** — Ensure critical context is kept

---

## Quick Reference

| Threshold | Suggestion |
|:----------|:-----------|
| > 50 tool calls | Consider compacting |
| > 2 hours | Consider compacting |
| > 70% context | Strongly recommend |

### Good Times to Compact
- After planning, before execution
- After completing milestone
- Before major context shift
- After debugging session (resolved)

### Code Example
```typescript
// Context preservation before compact
const preserveContext = {
  operatingConstraints: true,
  implementationPlan: true,
  currentTask: session.currentTask,
  keyDecisions: session.decisions,
};
```
