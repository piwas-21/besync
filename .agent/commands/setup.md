# Antigravity AI Kit — /setup Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Initialize and configure project context  
> **Updated**: February 4, 2026

---

## Overview

The `/setup` command establishes the foundational context for BeSync development. It creates and maintains three core context documents:

1. **Product Context** — Users, goals, features
2. **Tech Stack Context** — Languages, frameworks, databases
3. **Workflow Context** — Team preferences, standards

---

## Command Syntax

### `/setup`

Interactive full setup:

```
/setup
```

### `/setup --product`

Configure product context only:

```
/setup --product
```

### `/setup --tech`

Configure tech stack only:

```
/setup --tech
```

### `/setup --workflow`

Configure workflow preferences only:

```
/setup --workflow
```

### `/setup --verify`

Verify current setup is complete:

```
/setup --verify
```

---

## Setup Flow

```
┌─────────────────────────────────────────────────────────────┐
│                     /setup                                   │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ 1. PRODUCT CONTEXT                                    │   │
│  │    ├── Target Users & Personas                        │   │
│  │    ├── Product Vision & Mission                       │   │
│  │    ├── High-Level Features                            │   │
│  │    └── Success Metrics                                │   │
│  └──────────────────────────────────────────────────────┘   │
│                         ↓                                    │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ 2. TECH STACK CONTEXT                                 │   │
│  │    ├── Primary Languages                              │   │
│  │    ├── Frameworks & Libraries                         │   │
│  │    ├── Databases & Storage                            │   │
│  │    └── Infrastructure & DevOps                        │   │
│  └──────────────────────────────────────────────────────┘   │
│                         ↓                                    │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ 3. WORKFLOW CONTEXT                                   │   │
│  │    ├── Development Methodology (TDD, etc.)            │   │
│  │    ├── Git Branching Strategy                         │   │
│  │    ├── Review & Quality Gates                         │   │
│  │    └── Team Conventions                               │   │
│  └──────────────────────────────────────────────────────┘   │
│                         ↓                                    │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ 4. GENERATE ARTIFACTS                                 │   │
│  │    ├── .agent/product.md                              │   │
│  │    ├── .agent/code-standards.md (verify)              │   │
│  │    └── .agent/workflows/besync-development.md (verify)│   │
│  └──────────────────────────────────────────────────────┘   │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## Generated Artifacts

### 1. Product Context (`product.md`)

```markdown
# BeSync Product Context

## Target Users

- Primary: Singles 25-40 seeking meaningful connections
- Secondary: Relationship-ready professionals

## Product Vision

[Auto-generated from responses]

## Core Features

[Extracted from product_requirements.md]

## Success Metrics

[Defined by user]
```

### 2. Tech Stack (Verified in `code-standards.md`)

```markdown
## Tech Stack

| Layer    | Technology          | Version |
| :------- | :------------------ | :------ |
| Frontend | React 19            | ^19.0.0 |
| Mobile   | React Native + Expo | SDK 52  |
| Backend  | NestJS              | ^10.0.0 |

...
```

### 3. Workflow (Verified in `besync-development.md`)

```markdown
## Development Workflow

- Methodology: TDD for critical paths
- Branching: main ← develop ← feature/\*
- Reviews: Required before merge
  ...
```

---

## Setup Verification

Running `/setup --verify` checks:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📋 Setup Verification Report
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Product Context:
├── ✅ product.md exists
├── ✅ Target users defined
├── ✅ Vision statement present
└── ✅ Success metrics defined

Tech Stack Context:
├── ✅ code-standards.md exists
├── ✅ Tech stack matrix complete
├── ✅ Version constraints defined
└── ✅ Testing strategy documented

Workflow Context:
├── ✅ besync-development.md exists
├── ✅ Git workflow defined
├── ✅ Quality gates specified
└── ✅ Commands documented

Overall: ✅ Setup Complete (12/12 checks passed)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## When to Use

| Scenario                   | Command                         |
| :------------------------- | :------------------------------ |
| New project initialization | `/setup`                        |
| Adding new framework       | `/setup --tech`                 |
| Changing workflow          | `/setup --workflow`             |
| New team member            | `/onboard` (uses setup context) |
| Verify configuration       | `/setup --verify`               |

---

## Integration with Other Commands

| Command      | Uses Setup Context            |
| :----------- | :---------------------------- |
| `/plan`      | Tech stack for implementation |
| `/tdd`       | Testing strategy              |
| `/track:new` | Product features              |
| `/onboard`   | All context                   |

---

## Operating Principles

| Principle                  | Application                               |
| :------------------------- | :---------------------------------------- |
| **Single Source of Truth** | Setup creates authoritative context files |
| **Team Consistency**       | All team members share same context       |
| **AI Alignment**           | AI agents follow established standards    |
| **Version Control**        | Context files live in repository          |

---

## Example Session

```
User: /setup

Agent:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔧 BeSync Setup Wizard
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

I'll help you configure the BeSync project context.

STEP 1: Product Context
━━━━━━━━━━━━━━━━━━━━━━━
Current product.md status: ✅ Exists

Would you like to:
1. Review current product context
2. Update product context
3. Skip to next step

Your choice (1/2/3):
```

---

## Related Commands

- `/onboard` — Uses setup context for onboarding
- `/track:new` — Uses product context
- `/verify` — Includes setup verification
- `/status` — Shows setup status
