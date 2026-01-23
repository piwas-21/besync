# Session Start Hook

> **Trigger**: SessionStart  
> **Priority**: 1 (Highest)  
> **Status**: Active

---

## 🎯 Purpose

Load context and prepare the environment when a new session begins.

---

## 🔄 Actions

### 1. Load Session Context

Read and apply previous session context:

```javascript
// Load session-context.md
const context = await loadFile('.agent/session-context.md');
injectSystemPrompt(context);
```

### 2. Check Session State

Load machine-readable state:

```javascript
// Load session-state.json
const state = await loadJSON('.agent/session-state.json');
if (state.currentTask) {
  notify(`Resuming task: ${state.currentTask}`);
}
```

### 3. Verify Knowledge Index

Check if knowledge base is fresh:

```javascript
const indexState = await loadJSON('.agent/knowledge/data/index_state.json');
const hoursSinceIndex = (Date.now() - new Date(indexState.last_indexed_at)) / 3600000;
if (hoursSinceIndex > 24) {
  suggest('Knowledge index is stale. Consider running /index --incremental');
}
```

### 4. Check Git Status

Verify current branch and any uncommitted changes:

```javascript
const gitStatus = await exec('git status --short');
if (gitStatus.length > 0) {
  warn(`Uncommitted changes detected: ${gitStatus.split('\n').length} files`);
}
```

---

## 📋 Output

```
[Session Start]
✓ Context loaded from session-context.md
✓ State restored: currentTask = "Implementing auth feature"
✓ Knowledge index: Fresh (last indexed 2 hours ago)
✓ Git branch: develop (clean)
```

---

## ⚖️ Trust-Grade Integration

Ensures continuity and consistency across sessions, supporting:

- **Completion > Suggestion**: Resume unfinished work
- **Consistency > Speed**: Full context before new work
