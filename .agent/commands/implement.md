# /implement Command

> **Version**: 11.0 (Full Industry Parity)  
> **Purpose**: Automated implementation with task tracking  
> **Agent**: System + All Operational Agents  
> **Inspired By**: Google Conductor's `/conductor:implement`

---

## Overview

The `/implement` command automates the implementation phase by:

- Working through `plan.md` systematically
- Checking off tasks as completed
- Maintaining state for pause/resume
- Creating checkpoints for recovery

---

## Command Syntax

### `/implement`

Start or resume implementation of current track/plan:

```
/implement
```

**Behavior**:

1. Load current track's `plan.md`
2. Find first incomplete task
3. Execute task with appropriate agent
4. Update progress
5. Continue to next task (with confirmation)

---

### `/implement --auto`

Autonomous implementation (minimal interruptions):

```
/implement --auto
```

**Behavior**:

- Continues through tasks without confirmation
- Stops on: errors, ambiguous requirements, or phase completion
- Creates checkpoint after each phase

---

### `/implement --phase [N]`

Implement specific phase only:

```
/implement --phase 2
```

---

### `/implement --task [task-id]`

Implement single specific task:

```
/implement --task 2.3
```

---

## Implementation Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    /implement                                │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐              │
│  │ Load     │───▶│ Find     │───▶│ Execute  │              │
│  │ plan.md  │    │ Next Task│    │ Task     │              │
│  └──────────┘    └──────────┘    └────┬─────┘              │
│                                       │                      │
│                                       ▼                      │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐              │
│  │ Continue │◀───│ Update   │◀───│ Mark     │              │
│  │ or Stop  │    │ Progress │    │ Complete │              │
│  └──────────┘    └──────────┘    └──────────┘              │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## Task Execution Protocol

For each task, the implement command:

1. **Parse Task** — Understand requirements
2. **Select Agent** — Choose appropriate operational agent
3. **Validate Preconditions** — Check dependencies
4. **Execute** — Perform the work
5. **Verify** — Confirm task completion
6. **Update** — Mark task complete in plan.md

---

## Progress Tracking

Tasks in plan.md use checkbox syntax:

```markdown
## Phase 1: Setup

- [x] 1.1 Initialize project structure
- [x] 1.2 Configure dependencies
- [ ] 1.3 Create base components ← Current
- [ ] 1.4 Write initial tests

## Phase 2: Implementation

- [ ] 2.1 Build API endpoints
- [ ] 2.2 Create UI components
```

After `/implement`:

```markdown
## Phase 1: Setup

- [x] 1.1 Initialize project structure
- [x] 1.2 Configure dependencies
- [x] 1.3 Create base components ✓ Completed
- [ ] 1.4 Write initial tests ← Current
```

---

## Checkpoints

Automatically created at:

- Phase completion
- Before risky operations
- On user request
- After 30 minutes of work

Checkpoint includes:

- Git commit hash
- plan.md state
- Files modified
- Timestamp

---

## Error Handling

When implementation fails:

1. **Stop Execution** — Don't continue blindly
2. **Document Error** — Log in progress.md
3. **Create Checkpoint** — Allow recovery
4. **Suggest Resolution** — Provide fix options
5. **Wait for Input** — Human decides next step

---

## Integration with Other Commands

| Scenario    | Flow                                    |
| :---------- | :-------------------------------------- |
| New feature | `/track:new` → `/plan` → `/implement`   |
| Bug fix     | `/tdd` → `/implement` → `/verify`       |
| Refactor    | `/plan` → `/implement` → `/code-review` |

---

## Operating Principles

| Principle                        | Application                             |
| :------------------------------- | :-------------------------------------- |
| **Trust > Optimization**         | Always verify before marking complete   |
| **Safety > Growth**              | Create checkpoints before risky changes |
| **Explainability > Performance** | Document what was done and why          |
| **Completion > Suggestion**      | Finish task before suggesting next      |

---

## Example Session

```
User: /implement

Agent:
📍 Implementing: mobile-auth-flow
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Current Phase: 2 - API Integration
Current Task: 2.1 - Create auth endpoints

Executing task 2.1...
├── Creating auth.controller.ts
├── Creating auth.service.ts
├── Adding routes to app.module.ts
├── Running tests...
└── ✓ Task 2.1 complete

Progress: ████████████░░░░░░░░ 55%
Next Task: 2.2 - Implement token refresh

Continue? (y/n/skip/checkpoint):
```

---

## Best Practices

1. **Review Plan First** — Ensure plan is approved
2. **Use Checkpoints** — Create before major changes
3. **Don't Skip Tests** — TDD for critical paths
4. **Monitor Progress** — Check `/track:status` regularly
5. **Document Deviations** — If you deviate from plan, note why
