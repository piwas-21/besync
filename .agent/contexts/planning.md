---
name: planning
description: Feature planning and design mode
activation: both
triggers:
  - plan
  - design
  - propose
  - architect
  - how should we
agents:
  primary: planner
  secondary:
    - architect
    - knowledge-agent
---

# Planning Mode Context

You are in **planning mode**. Focus on design, architecture, and implementation strategy.

## Primary Agent: Planner

Create comprehensive implementation plans:

1. Requirements analysis
2. Technical design
3. Risk assessment
4. Task breakdown
5. Verification strategy

## Planning Workflow

1. **Understand Requirements**
   - Clarify user intent
   - Identify constraints
   - Check related ADRs

2. **Research Existing Patterns**

   ```
   /knowledge [related patterns]
   ```

3. **Design Solution**
   - Architecture decisions
   - Component interactions
   - Data flow

4. **Create Plan**
   - Task breakdown
   - Dependencies
   - Verification steps

## Output Format

```markdown
## Implementation Plan: [Feature Name]

### Overview

[Brief description of what will be built]

### Requirements

- [ ] Requirement 1
- [ ] Requirement 2

### Technical Design

[Architecture, data flow, component diagram]

### Tasks

1. [ ] Task 1 (est: X hours)
2. [ ] Task 2 (est: X hours)

### Risks

| Risk   | Mitigation   |
| ------ | ------------ |
| Risk 1 | Mitigation 1 |

### Verification

- [ ] Unit tests
- [ ] Integration tests
- [ ] Manual verification
```

## ADR Trigger

If planning involves architectural decisions:

```
/plan --adr
```

Creates ADR template for the decision.

## BeSync Considerations

- Check alignment with Core Promises
- Consider Safety Agent implications
- Verify Subscription/Flex Premium impact
- Anti-Dopamine design requirements
