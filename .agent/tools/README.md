# Antigravity AI Kit — External Tool Integration

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: MCP-compatible tool framework for external integrations  
> **Updated**: February 4, 2026

---

## 🎯 Overview

The External Tool Integration layer provides a **structured interface** for BeSync agents to interact with external systems, following Anthropic's Model Context Protocol (MCP) patterns.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│               EXTERNAL TOOL LAYER                        │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────────────────────────────────────────┐   │
│  │              TOOL REGISTRY                        │   │
│  │  Available tools, schemas, permissions            │   │
│  └────────────────────────┬─────────────────────────┘   │
│                           │                              │
│  ┌────────────┬───────────┼───────────┬─────────────┐   │
│  ▼            ▼           ▼           ▼             ▼   │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │  Git   │ │  NPM   │ │ GitHub │ │  API   │ │BeSync  │ │
│ │ Tools  │ │ Tools  │ │  API   │ │Gateway │ │ Tools  │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│                                                          │
│  ┌──────────────────────────────────────────────────┐   │
│  │              MCP CONNECTOR                        │   │
│  │  Protocol adapter for Anthropic MCP compliance    │   │
│  └──────────────────────────────────────────────────┘   │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## 📁 Directory Contents

| File                                   | Purpose                     |
| -------------------------------------- | --------------------------- |
| [registry.md](./registry.md)           | Available tools catalog     |
| [mcp-connector.md](./mcp-connector.md) | MCP protocol implementation |
| [api-gateway.md](./api-gateway.md)     | External API management     |

---

## 🔧 Tool Categories

### Development Tools

| Tool          | Description           | Permissions |
| ------------- | --------------------- | ----------- |
| `git.status`  | Show git status       | Read        |
| `git.diff`    | Show file differences | Read        |
| `git.commit`  | Create commit         | Write       |
| `npm.install` | Install packages      | Write       |
| `npm.run`     | Run npm scripts       | Execute     |

### External APIs

| Tool                 | Description         | Permissions |
| -------------------- | ------------------- | ----------- |
| `github.create_pr`   | Create pull request | Write       |
| `github.get_issues`  | List issues         | Read        |
| `slack.send_message` | Post to Slack       | Write       |

### BeSync-Specific

| Tool                     | Description         | Permissions |
| ------------------------ | ------------------- | ----------- |
| `prisma.query`           | Query database      | Read        |
| `redis.get`              | Read cache          | Read        |
| `alignment_engine.score` | Get alignment score | Read        |

---

## ⚖️ Operating Constraints

| Constraint               | Application                  |
| ------------------------ | ---------------------------- |
| **Trust > Optimization** | Audit all external API calls |
| **Safety > Growth**      | Rate limit external calls    |
| **Explainability**       | Log all tool invocations     |
