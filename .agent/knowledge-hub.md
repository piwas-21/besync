# BeSync Knowledge Hub

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Intelligent routing system for knowledge discovery  
> **Updated**: February 4, 2026

> **Philosophy**: Dynamic information ecosystem — continuously delivering relevant insights

---

## 🧭 Overview

The Knowledge Hub is the **central routing system** for all BeSync documentation. Instead of navigating through static file structures, query the hub with your intent and receive directed guidance.

---

## 🎯 Quick Start

### What are you working on?

| Intent                   | Start Here                                                 |
| :----------------------- | :--------------------------------------------------------- |
| 🆕 New session           | `/besync-development` command                              |
| 🆕 New to project        | `/onboard` command                                         |
| 📋 Planning work         | `/plan` or `/track:new`                                    |
| 💻 Writing code          | [code-standards.md](./code-standards.md)                   |
| 🎨 Building UI           | [design-system.md](./design-system.md)                     |
| 🧪 Writing tests         | [tdd.md](./commands/tdd.md)                                |
| 🔍 Understanding feature | [feature-encyclopedia.md](../docs/feature-encyclopedia.md) |
| 🏗️ Architecture decision | [decisions/](./decisions/)                                 |

---

## 📚 Knowledge Domains

### 1. Session & Context

> For understanding current state and session continuity

| Resource                                   | Purpose                | When to Use            |
| :----------------------------------------- | :--------------------- | :--------------------- |
| [session-state.json](./session-state.json) | Machine-readable state | Every session start    |
| [session-context.md](./session-context.md) | Human notes            | Every session start    |
| [PROGRESS.md](../PROGRESS.md)              | Sprint history         | Understanding timeline |

---

### 2. Product Knowledge

> For understanding WHAT we're building and WHY

| Resource                                                   | Purpose          | When to Use               |
| :--------------------------------------------------------- | :--------------- | :------------------------ |
| [product.md](./product.md)                                 | Product overview | Understanding users/goals |
| [product_requirements.md](../docs/product_requirements.md) | Detailed specs   | Feature implementation    |
| [brand-manifesto.md](../docs/brand-manifesto.md)           | Philosophy       | Design decisions          |
| [glossary.md](../docs/glossary.md)                         | Terminology      | Naming consistency        |

---

### 3. Architecture & Design

> For understanding HOW we build

| Resource                                         | Purpose           | When to Use     |
| :----------------------------------------------- | :---------------- | :-------------- |
| [rules.md](./rules.md)                           | Core governance   | Always          |
| [code-standards.md](./code-standards.md)         | Coding guidelines | Writing code    |
| [design-system.md](./design-system.md)           | UI/UX guidelines  | Frontend work   |
| [database-schema.md](../docs/database-schema.md) | Data modeling     | Database work   |
| [openapi.yaml](../docs/openapi.yaml)             | API contracts     | API development |

---

### 4. Feature Specifications

> For deep-diving into specific features

| Resource                                                               | Purpose          | Sprint |
| :--------------------------------------------------------------------- | :--------------- | :----- |
| [feature_focus_pulse_design.md](../docs/feature_focus_pulse_design.md) | Focus Pulse spec | S4+    |
| [feature_syncspot_design.md](../docs/feature_syncspot_design.md)       | SyncSpot spec    | S6-S7  |
| [feature_tripsync_design.md](../docs/feature_tripsync_design.md)       | TripSync spec    | S8+    |
| [premium_freeze_design.md](../docs/premium_freeze_design.md)           | Flex Premium     | S3     |

---

### 5. Agent Ecosystem

> For understanding WHO helps with WHAT

| Resource                 | Purpose               | When to Use          |
| :----------------------- | :-------------------- | :------------------- |
| [agents/](./agents/)     | Agent specifications  | Specific domain help |
| [commands/](./commands/) | Slash commands        | Rapid workflows      |
| [skills/](./skills/)     | Capability extensions | Advanced features    |
| [hooks/](./hooks/)       | Event automation      | Custom workflows     |

---

### 6. Governance & Decisions

> For understanding WHY decisions were made

| Resource                   | Purpose             | When to Use           |
| :------------------------- | :------------------ | :-------------------- |
| [decisions/](./decisions/) | ADR archive         | Understanding history |
| [policies/](./policies/)   | Governance policies | Compliance            |
| [rules/](./rules/)         | Modular rule files  | Specific standards    |

---

## 🔍 Knowledge Query Patterns

### Pattern 1: "How do I...?"

```
Query: "How do I implement a new feature?"

Route:
1. /plan [feature description]
2. /track:new [feature-name]
3. Review feature_backlog.md
4. Follow code-standards.md
5. /implement
```

### Pattern 2: "What is...?"

```
Query: "What is the Sync Signal feature?"

Route:
1. glossary.md → Definition
2. feature-encyclopedia.md → Overview
3. product_requirements.md → Specs
4. feature_backlog.md → Status
```

### Pattern 3: "Why do we...?"

```
Query: "Why do we use PostgreSQL?"

Route:
1. decisions/ → Related ADR
2. rules.md → Tech stack matrix
3. code-standards.md → Usage guidelines
```

### Pattern 4: "Where is...?"

```
Query: "Where are the API endpoints defined?"

Route:
1. openapi.yaml → API specification
2. services/core-api/src/domains/ → Implementation
3. database-schema.md → Data models
```

---

## 🔄 Dynamic Update Protocol

This hub stays current through:

1. **Cascade Updates** — Changes propagate automatically
2. **Version Tracking** — All files show version/date
3. **Cross-Reference Validation** — Links verified
4. **Session State Sync** — Context reflects current state

---

## 📊 Knowledge Health Indicators

| Indicator           | Healthy State              | Check Command     |
| :------------------ | :------------------------- | :---------------- |
| Version Consistency | All files v11.0            | `/setup --verify` |
| Link Validity       | No broken links            | Manual check      |
| Session Sync        | Current sprint reflected   | `/status`         |
| ADR Coverage        | Major decisions documented | Review decisions/ |

---

## 🧬 Ecosystem Principles

| Principle                  | Application                             |
| :------------------------- | :-------------------------------------- |
| **Single Source of Truth** | Each topic has ONE authoritative file   |
| **Cross-Reference**        | Link between related documents          |
| **Version Consistency**    | All files aligned to current version    |
| **AI-First Structure**     | Both human and AI readable              |
| **Dynamic Updates**        | Living documents, not static references |

---

## 🔗 Navigation Shortcuts

### Command Quick Reference

| Command               | Purpose             |
| :-------------------- | :------------------ |
| `/besync-development` | Start session       |
| `/onboard`            | New member setup    |
| `/setup`              | Configure project   |
| `/plan`               | Create plan         |
| `/track:new`          | Start feature track |
| `/implement`          | Execute plan        |
| `/verify`             | Full verification   |
| `/status`             | Current status      |

---

## 📝 Query the Hub

Can't find what you need? Use:

```
/knowledge [your question]
```

The Knowledge Agent will route you to the right resource.
