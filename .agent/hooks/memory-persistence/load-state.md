# Load State Hook

> **Trigger**: SessionStart  
> **Priority**: 1 (Highest)  
> **Status**: Active

---

## 🎯 Purpose

Restore context and state from previous sessions for continuity.

---

## 📂 State Components to Load

### 1. Session State

```javascript
const state = await loadJSON('.agent/session-state.json');

// Restore current task
if (state.currentTask) {
  setCurrentTask(state.currentTask);
}

// Restore context
if (state.context) {
  setBranch(state.context.branch);
  setLastCommit(state.context.lastCommit);
}
```

### 2. Session Context

```javascript
const context = await loadFile('.agent/session-context.md');
injectContext(context);
```

### 3. Open Items from PROGRESS.md

```javascript
const progress = await loadFile('PROGRESS.md');
const openItems = extractOpenItems(progress);
displayOpenItems(openItems);
```

---

## 📋 Resume Checklist

```
[State Loaded]
✓ Session state restored
✓ Current task: "Update documentation"
✓ Last commit: abc123 on branch develop
✓ 3 open items from last session
✓ Knowledge index: Fresh
```

---

## 🔀 State Migration

Handle state format changes:

```javascript
const state = await loadJSON('.agent/session-state.json');
if (state.version !== CURRENT_VERSION) {
  state = migrateState(state, state.version, CURRENT_VERSION);
}
```
