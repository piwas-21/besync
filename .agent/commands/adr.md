---
description: Create an Architecture Decision Record
---

# /adr Command

Document an architecture decision in `.agent/decisions/`.

## Usage

```
/adr <decision>
```

## Examples

```
/adr Use PostgreSQL over MySQL for primary database
/adr Adopt NestJS for backend API framework
/adr Choose Cloudflare R2 over AWS S3 for photo storage
/adr Switch from REST to WebSocket for real-time chat
```

## Process

1. **Analyze** — Understand the context and constraints
2. **Research** — Compare alternatives (minimum 3 options)
3. **Document** — Create ADR using the format below
4. **File** — Save to `.agent/decisions/NNN-title.md`

## ADR Format

```markdown
# ADR-NNN: [Decision Title]

**Status**: Proposed | Accepted | Deprecated | Superseded
**Date**: YYYY-MM-DD
**Deciders**: [Who was involved]

## Context

Why this decision is needed.

## Decision

What we decided and why.

## Alternatives Considered

| Option   | Pros | Cons |
| :------- | :--- | :--- |
| Option A | ...  | ...  |
| Option B | ...  | ...  |

## Consequences

### Positive

- ...

### Negative

- ...

### Risks

- ...
```

## Naming Convention

Files are numbered sequentially: `001-besync-branding.md`, `002-alignment-engine-naming.md`, etc.

## Agent

Invokes: **Architect**
