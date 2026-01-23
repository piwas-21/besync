# Save State Hook

> **Trigger**: SessionEnd, Stop, ContextThreshold  
> **Priority**: 1 (Highest)  
> **Status**: Active

---

## 🎯 Purpose

Persist important context and state for continuity across sessions.

---

## 📂 State Components

### 1. Session State (session-state.json)

```json
{
  "lastSession": {
    "date": "2026-01-23T17:30:00Z",
    "duration": 2700,
    "completedTasks": ["Implemented auth", "Added tests"],
    "openTasks": ["Update docs"]
  },
  "currentTask": "Update docs",
  "context": {
    "branch": "develop",
    "lastCommit": "abc123",
    "filesModified": ["auth.service.ts", "auth.spec.ts"]
  }
}
```

### 2. Session Context (session-context.md)

Human-readable summary for context injection.

### 3. Learned Patterns (skills/learned/)

Extracted patterns from current session.

---

## 🔄 Save Strategy

| Condition                | Action                       |
| ------------------------ | ---------------------------- |
| Session ends normally    | Full state save              |
| Context threshold hit    | Partial save (critical only) |
| Agent stops unexpectedly | Emergency save               |

---

## 🛡️ Atomicity

State saves are atomic:

```javascript
async function saveStateAtomic(state) {
  const tempPath = `${statePath}.tmp`;
  await writeJSON(tempPath, state);
  await rename(tempPath, statePath);
}
```

---

## ⚖️ Operating Constraint

Supports: **Consistency > Speed**

State must be fully saved before session ends.
