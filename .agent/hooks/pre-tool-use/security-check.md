# Security Check Hook

> **Trigger**: PreToolUse  
> **Priority**: 1 (Highest)  
> **Status**: Immutable (cannot be disabled)

---

## 🎯 Purpose

Validate that file writes and edits do not contain secrets, API keys, or other sensitive data.

---

## 🔄 Trigger Condition

```json
{
  "trigger": "PreToolUse",
  "matcher": "tool == 'Write' || tool == 'Edit'"
}
```

---

## 🔍 Validation Rules

### Patterns to Block

| Pattern                         | Description                  |
| ------------------------------- | ---------------------------- |
| `AKIA[0-9A-Z]{16}`              | AWS Access Key               |
| `sk-[a-zA-Z0-9]{48}`            | OpenAI API Key               |
| `ghp_[a-zA-Z0-9]{36}`           | GitHub Personal Access Token |
| `password\s*=\s*['"][^'"]+['"]` | Hardcoded password           |
| `secret\s*=\s*['"][^'"]+['"]`   | Hardcoded secret             |
| `api_key\s*=\s*['"][^'"]+['"]`  | Hardcoded API key            |
| `Bearer\s+[a-zA-Z0-9\-_]+`      | Bearer token                 |

### Files to Skip

| Pattern                  | Reason                               |
| ------------------------ | ------------------------------------ |
| `*.md`                   | Documentation (may contain examples) |
| `*.json` (if in .agent/) | Configuration templates              |
| `*.test.ts`              | Test files with mock data            |

---

## 🚨 On Failure

**Action**: `block`

The tool execution is blocked and an error message is shown:

```
[Security Hook] BLOCKED: Potential secret detected in file.
Pattern matched: [pattern]
Location: [file:line]

Please use environment variables or a secrets manager instead.
```

---

## ⚖️ Operating Constraint

This hook enforces: **Trust > Optimization**

Secrets must never be committed, even if it slows development.
