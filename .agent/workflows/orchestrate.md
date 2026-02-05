---
description: Multi-agent coordination workflow for complex tasks
---

# /orchestrate Workflow

> **Purpose**: Coordinate multiple agents for complex, multi-domain tasks  
> **Triggers**: Large features, cross-cutting concerns, architecture changes

---

## When to Use Orchestration

Use this workflow when a task requires:

- Multiple specialized agents
- Cross-domain expertise (frontend + backend + database)
- Parallel workstreams with dependencies
- Complex coordination

---

## Agent Selection Matrix

| Domain               | Primary Agent     | Supporting Agents        |
| :------------------- | :---------------- | :----------------------- |
| **Authentication**   | security-reviewer | architect, tdd-guide     |
| **API Development**  | backend           | architect, code-reviewer |
| **UI Features**      | ux-agent          | frontend, vision-agent   |
| **Database Changes** | architect         | security-reviewer        |
| **Performance**      | architect         | code-reviewer            |
| **Testing**          | tdd-guide         | e2e-runner               |

---

## Workflow Steps

### Step 1: Task Decomposition

Break down the complex task into agent-appropriate subtasks:

```markdown
## Task: [Complex Feature Name]

### Subtasks

| #   | Subtask                 | Agent             | Dependencies | Status |
| :-- | :---------------------- | :---------------- | :----------- | :----- |
| 1   | Design database schema  | architect         | None         | ⏳     |
| 2   | Create API endpoints    | backend           | 1            | ⏳     |
| 3   | Implement auth guards   | security-reviewer | 2            | ⏳     |
| 4   | Build UI components     | ux-agent          | 2            | ⏳     |
| 5   | Write integration tests | tdd-guide         | 2, 3         | ⏳     |
| 6   | Write E2E tests         | e2e-runner        | 4            | ⏳     |
```

### Step 2: Dependency Graph

Visualize dependencies:

```
┌─────────────┐
│ 1. Schema   │
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ 2. API      │
└──────┬──────┘
       │
   ┌───┴───┐
   │       │
   ▼       ▼
┌─────┐ ┌─────┐
│3.Auth│ │4.UI │
└──┬──┘ └──┬──┘
   │       │
   ▼       ▼
┌─────┐ ┌─────┐
│5.Int│ │6.E2E│
└─────┘ └─────┘
```

### Step 3: Sequential Execution

Execute subtasks in dependency order:

```markdown
## Execution Log

### Phase 1: Foundation

**Agent**: architect
**Subtask**: Design database schema
**Output**:

- Created migration: `20260205_add_feature_tables`
- Updated Prisma schema
- ✅ Complete

### Phase 2: API

**Agent**: backend
**Subtask**: Create API endpoints
**Output**:

- Created controller: `feature.controller.ts`
- Created service: `feature.service.ts`
- Created DTOs
- ✅ Complete

### Phase 3a: Security (Parallel)

**Agent**: security-reviewer
**Subtask**: Implement auth guards
**Output**:

- Added @UseGuards(JwtAuthGuard)
- Added rate limiting
- ✅ Complete

### Phase 3b: UI (Parallel)

**Agent**: ux-agent
**Subtask**: Build UI components
**Output**:

- Created FeatureCard component
- Created FeatureList component
- Added to navigation
- ✅ Complete
```

### Step 4: Integration Verification

Verify all subtasks integrate correctly:

```bash
# Build check
pnpm build

# Type check
pnpm typecheck

# Run all tests
pnpm test

# E2E verification
pnpm test:e2e
```

### Step 5: Final Review

Holistic review of the complete feature:

```markdown
## Orchestration Summary

### Completed Subtasks

- [x] Database schema
- [x] API endpoints
- [x] Auth guards
- [x] UI components
- [x] Integration tests
- [x] E2E tests

### Agents Involved

- architect
- backend
- security-reviewer
- ux-agent
- tdd-guide
- e2e-runner

### Total Time: X hours

### Files Changed: X files
```

---

## Parallel vs Sequential

### Can Run in Parallel

- Frontend + Backend (after API contract defined)
- Unit tests + Integration tests (different files)
- Documentation + Implementation

### Must Run Sequentially

- Database schema → API → Frontend
- API implementation → Auth guards
- Implementation → E2E tests

---

## Agent Communication Protocol

When switching between agents:

```markdown
## Handoff: [Source Agent] → [Target Agent]

### Context

[What was done, what needs to happen next]

### Artifacts

- File 1: [path/to/file.ts]
- File 2: [path/to/file.ts]

### Dependencies

- [What the target agent needs from source]

### Success Criteria

- [ ] [Criterion 1]
- [ ] [Criterion 2]
```

---

## Related Resources

- Load any agent from `.agent/agents/`
- See also: `/plan` command for initial planning
- See also: `/verify` command for final verification
