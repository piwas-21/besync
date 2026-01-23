# Suggest Compact Hook

> **Trigger**: ContextThreshold  
> **Matcher**: `context_usage > 0.7`  
> **Priority**: 5  
> **Status**: Active

---

## 🎯 Purpose

Suggest strategic compaction when context window usage is high, preserving important information.

---

## 🔄 Trigger Conditions

| Threshold | Action                           |
| --------- | -------------------------------- |
| 70%       | Gentle suggestion                |
| 85%       | Strong recommendation + pre-save |
| 95%       | Automatic compaction if enabled  |

---

## 📝 Suggestion Message

At 70% usage:

```
[Context Management]
Usage: 70% of context window

Consider running /compact to:
- Preserve important decisions
- Summarize completed work
- Free context for new tasks

Run: /compact --preview to see what would be preserved.
```

At 85% usage:

```
[Context Management] ⚠️ HIGH USAGE
Usage: 85% of context window

Strongly recommend compaction now:
1. Important context has been pre-saved
2. Run /compact to continue working

If you don't compact, context may be lost when limit is reached.
```

---

## 📋 Pre-Compaction Save

When threshold > 85%, automatically save:

```javascript
const criticalContext = {
  currentTask: getCurrentTask(),
  decisions: getRecentDecisions(),
  openItems: getOpenItems(),
  importantFiles: getRecentlyModifiedFiles(),
};

await writeJSON('.agent/pre-compact-state.json', criticalContext);
```

---

## 🔗 Integration

Works with:

- `/compact` command
- Strategic Compact skill
- Session end hook
