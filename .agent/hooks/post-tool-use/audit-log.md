# Audit Log Hook

> **Trigger**: PostToolUse  
> **Priority**: 10 (Low - runs after other hooks)  
> **Status**: Active

---

## 🎯 Purpose

Log all significant tool actions for audit trail and compliance tracking.

---

## 🔄 Trigger Condition

```json
{
  "trigger": "PostToolUse",
  "matcher": "tool == 'Bash' || tool == 'Write' || tool == 'Edit'"
}
```

---

## 📝 Log Format

```json
{
  "timestamp": "2026-01-23T17:30:00Z",
  "session_id": "abc123",
  "tool": "Write",
  "action": "create_file",
  "target": "src/auth/auth.service.ts",
  "outcome": "success",
  "metadata": {
    "lines_added": 50,
    "lines_removed": 0
  }
}
```

---

## 📂 Log Location

```
.agent/logs/
├── audit-YYYY-MM-DD.json    # Daily audit logs
└── audit-summary.json       # Aggregated metrics
```

---

## 📊 Tracked Metrics

| Metric               | Description              |
| -------------------- | ------------------------ |
| `files_created`      | Number of files created  |
| `files_modified`     | Number of files modified |
| `commands_executed`  | Bash commands run        |
| `errors_encountered` | Failed operations        |
| `session_duration`   | Total session time       |

---

## 🔐 Compliance

This log supports:

- **EU AI Act**: Explainability requirement
- **ISO 42001**: Audit trail
- **Internal**: Trust-Grade transparency
