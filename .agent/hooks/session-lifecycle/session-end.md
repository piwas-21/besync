# Session End Hook

> **Trigger**: SessionEnd  
> **Priority**: 1 (Highest)  
> **Status**: Active

---

## 🎯 Purpose

Save state and update documentation when a session ends.

---

## 🔄 Actions

### 1. Update Session Context

Write human-readable session summary:

```javascript
const sessionSummary = {
  date: new Date().toISOString().split('T')[0],
  duration: calculateSessionDuration(),
  focus: extractMainTopic(),
  accomplished: gatherAccomplishments(),
  openItems: gatherOpenItems(),
};

await updateFile('.agent/session-context.md', formatSessionContext(sessionSummary));
```

### 2. Save Session State

Write machine-readable state:

```javascript
const state = {
  lastSession: {
    date: new Date().toISOString(),
    duration: sessionDuration,
    completedTasks: completedTasks,
    openTasks: openTasks,
  },
  currentTask: openTasks[0] || null,
  gitBranch: await exec('git branch --show-current'),
  lastCommit: await exec('git rev-parse --short HEAD'),
};

await writeJSON('.agent/session-state.json', state);
```

### 3. Update PROGRESS.md

Add session log entry:

```javascript
const logEntry = `
### ${formatDate()} - Session #${sessionNumber}

**Focus**: ${mainTopic}

**Accomplished**:
${accomplishments.map((a) => `- ✅ ${a}`).join('\n')}

**Next Priority**: ${openTasks[0] || 'None'}
`;

await appendToFile('PROGRESS.md', logEntry);
```

### 4. Extract Learned Patterns

If significant patterns detected, trigger learning:

```javascript
if (detectedPatterns.length > 0) {
  await triggerLearningExtraction(detectedPatterns);
}
```

---

## 📋 Output

```
[Session End]
✓ Session context updated
✓ State saved to session-state.json
✓ PROGRESS.md updated with session log
✓ 2 patterns extracted to learned/
Duration: 45 minutes
```
