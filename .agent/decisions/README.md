# Architecture Decision Records (ADRs)

> **Purpose**: Document significant decisions for future reference  
> **Format**: One file per decision, numbered sequentially  
> **Location**: `.agent/decisions/`

---

## What is an ADR?

An Architecture Decision Record captures:
- **Context**: Why was this decision needed?
- **Decision**: What was decided?
- **Consequences**: What are the implications?
- **Status**: Proposed → Accepted → Deprecated → Superseded

---

## ADR Template

```markdown
# ADR-XXX: [Title]

**Status**: [Proposed | Accepted | Deprecated | Superseded by ADR-YYY]  
**Date**: YYYY-MM-DD  
**Deciders**: [Who made this decision]

## Context

[What is the issue that we're seeing that is motivating this decision?]

## Decision

[What is the decision that was made?]

## Consequences

### Positive
- [Benefit 1]
- [Benefit 2]

### Negative
- [Trade-off 1]
- [Trade-off 2]

### Neutral
- [Observation 1]

## Related

- [Links to related ADRs, documents, or issues]
```

---

## Index

| ADR | Title | Status | Date |
|-----|-------|--------|------|
| [001](./001-besync-branding.md) | BeSync Branding Decision | Accepted | 2026-01-09 |
| [002](./002-alignment-engine-naming.md) | AI Service → Alignment Engine | Accepted | 2026-01-10 |

---

## When to Create an ADR

Create an ADR when:
- ✅ Choosing between multiple valid approaches
- ✅ Making a decision that affects multiple components
- ✅ Establishing a pattern for future development
- ✅ Changing a previous decision
- ✅ Making a decision based on external constraints

Do NOT create an ADR for:
- ❌ Obvious implementation details
- ❌ Temporary workarounds
- ❌ Personal preferences with no project impact
