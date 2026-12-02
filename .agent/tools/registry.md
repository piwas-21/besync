# Antigravity AI Kit — Tool Registry

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Catalog of available external tools  
> **Updated**: February 4, 2026

---

## 📋 Registry Format

Each tool follows the MCP tool definition schema:

```json
{
  "name": "tool_name",
  "description": "What the tool does",
  "input_schema": {
    "type": "object",
    "properties": { ... },
    "required": [ ... ]
  },
  "permissions": ["read" | "write" | "execute"],
  "rate_limit": { "calls_per_minute": 60 }
}
```

---

## 🔧 Development Tools

### git.status

```json
{
  "name": "git.status",
  "description": "Get current git repository status",
  "input_schema": {
    "type": "object",
    "properties": {
      "short": { "type": "boolean", "description": "Use short format" }
    }
  },
  "permissions": ["read"]
}
```

### git.diff

```json
{
  "name": "git.diff",
  "description": "Show differences between commits or working tree",
  "input_schema": {
    "type": "object",
    "properties": {
      "ref": { "type": "string", "description": "Git ref to diff against" },
      "file": { "type": "string", "description": "Specific file to diff" }
    }
  },
  "permissions": ["read"]
}
```

### git.commit

```json
{
  "name": "git.commit",
  "description": "Create a git commit",
  "input_schema": {
    "type": "object",
    "properties": {
      "message": { "type": "string", "description": "Commit message" },
      "files": { "type": "array", "items": { "type": "string" } }
    },
    "required": ["message"]
  },
  "permissions": ["write"]
}
```

### npm.run

```json
{
  "name": "npm.run",
  "description": "Run an npm script",
  "input_schema": {
    "type": "object",
    "properties": {
      "script": { "type": "string", "description": "Script name from package.json" },
      "args": { "type": "array", "items": { "type": "string" } }
    },
    "required": ["script"]
  },
  "permissions": ["execute"],
  "rate_limit": { "calls_per_minute": 10 }
}
```

---

## 🌐 External API Tools

### github.create_pr

```json
{
  "name": "github.create_pr",
  "description": "Create a GitHub pull request",
  "input_schema": {
    "type": "object",
    "properties": {
      "title": { "type": "string" },
      "body": { "type": "string" },
      "base": { "type": "string", "default": "develop" },
      "head": { "type": "string" }
    },
    "required": ["title", "head"]
  },
  "permissions": ["write"],
  "requires_auth": true
}
```

### github.get_issues

```json
{
  "name": "github.get_issues",
  "description": "List GitHub issues",
  "input_schema": {
    "type": "object",
    "properties": {
      "state": { "type": "string", "enum": ["open", "closed", "all"] },
      "labels": { "type": "array", "items": { "type": "string" } }
    }
  },
  "permissions": ["read"],
  "requires_auth": true
}
```

---

## 🎯 BeSync-Specific Tools

### prisma.query

```json
{
  "name": "prisma.query",
  "description": "Execute a read-only Prisma query",
  "input_schema": {
    "type": "object",
    "properties": {
      "model": { "type": "string", "description": "Prisma model name" },
      "operation": { "type": "string", "enum": ["findMany", "findUnique", "count"] },
      "where": { "type": "object" }
    },
    "required": ["model", "operation"]
  },
  "permissions": ["read"],
  "environment": ["development", "staging"]
}
```

### alignment_engine.score

```json
{
  "name": "alignment_engine.score",
  "description": "Get alignment score between two profiles",
  "input_schema": {
    "type": "object",
    "properties": {
      "profile_id_1": { "type": "string" },
      "profile_id_2": { "type": "string" }
    },
    "required": ["profile_id_1", "profile_id_2"]
  },
  "permissions": ["read"],
  "environment": ["development"]
}
```

---

## 🔐 Permission Levels

| Level     | Description          | Example                      |
| --------- | -------------------- | ---------------------------- |
| `read`    | Read-only operations | git.status, prisma.query     |
| `write`   | Create or modify     | git.commit, github.create_pr |
| `execute` | Run processes        | npm.run, npm.test            |

---

## ⚠️ Rate Limits

| Tool Category    | Default Limit |
| ---------------- | ------------- |
| Git operations   | 60/min        |
| NPM scripts      | 10/min        |
| External APIs    | 30/min        |
| Database queries | 100/min       |
