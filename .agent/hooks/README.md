# Hooks System

> **Version**: 11.0 (Full Industry Parity)  
> **Purpose**: Event-driven automation for BeSync agent ecosystem  
> **Source**: Inspired by Everything Claude Code hooks architecture  
> **Status**: Active

---

## 🎯 Overview

The Hooks System provides **event-driven automation** that triggers actions based on tool usage, session lifecycle, and context thresholds. This enables automatic validation, logging, state persistence, and intelligent assistance.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    HOOKS ENGINE                          │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────────────────────────────────────────┐   │
│  │              EVENT DISPATCHER                     │   │
│  │  Tool Events → Session Events → Threshold Events  │   │
│  └────────────────────────┬─────────────────────────┘   │
│                           │                              │
│  ┌────────────┬───────────┼───────────┬─────────────┐   │
│  ▼            ▼           ▼           ▼             ▼   │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │PreTool │ │PostTool│ │Session │ │Memory  │ │Compact │ │
│ │  Use   │ │  Use   │ │Lifecycl│ │Persist │ │Suggest │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│                                                          │
│  ┌──────────────────────────────────────────────────┐   │
│  │              ACTION EXECUTOR                      │   │
│  │  Validate → Transform → Log → Notify              │   │
│  └──────────────────────────────────────────────────┘   │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## 📁 Directory Contents

| File/Directory                               | Purpose                     |
| -------------------------------------------- | --------------------------- |
| [hooks.json](./hooks.json)                   | Central hooks configuration |
| [pre-tool-use/](./pre-tool-use/)             | Before tool execution       |
| [post-tool-use/](./post-tool-use/)           | After tool execution        |
| [session-lifecycle/](./session-lifecycle/)   | Session start/end           |
| [memory-persistence/](./memory-persistence/) | State save/load             |
| [strategic-compact/](./strategic-compact/)   | Compaction triggers         |

---

## 🔄 Hook Triggers

| Trigger            | When Fired               | Use Cases                     |
| ------------------ | ------------------------ | ----------------------------- |
| `PreToolUse`       | Before any tool executes | Validation, security checks   |
| `PostToolUse`      | After tool completes     | Logging, state updates        |
| `SessionStart`     | Session begins           | Load context, check freshness |
| `SessionEnd`       | Session ends             | Save state, cleanup           |
| `ContextThreshold` | Context usage high       | Suggest compaction            |
| `Stop`             | Agent stops responding   | Final state save              |

---

## 📝 Hook Configuration Format

```json
{
  "name": "hook-name",
  "trigger": "PreToolUse|PostToolUse|SessionStart|SessionEnd|ContextThreshold|Stop",
  "matcher": "conditional expression (optional)",
  "action": "action-to-execute",
  "priority": 1-10,
  "enabled": true
}
```

### Matcher Expressions

| Expression                            | Description                |
| ------------------------------------- | -------------------------- |
| `tool == 'Write'`                     | Match specific tool        |
| `tool_input.file_path matches '*.ts'` | Match file pattern         |
| `context_usage > 0.7`                 | Context threshold          |
| `session_duration > 3600`             | Session duration (seconds) |

---

## ⚖️ Trust-Grade Integration

All hooks operate under Operating Constraints:

| Constraint                       | Hook Application                  |
| -------------------------------- | --------------------------------- |
| **Trust > Optimization**         | Security hooks cannot be disabled |
| **Safety > Growth**              | Pre-tool validation is mandatory  |
| **Explainability > Performance** | All hook actions are logged       |
| **Consistency > Speed**          | State persistence is atomic       |

---

## 🔗 Related Components

| Component                           | Relationship               |
| ----------------------------------- | -------------------------- |
| [scripts/hooks/](../scripts/hooks/) | JavaScript implementations |
| [intelligence/](../intelligence/)   | Orchestration integration  |
| [streaming/](../streaming/)         | Event streaming            |
