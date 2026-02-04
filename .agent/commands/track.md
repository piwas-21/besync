# Antigravity AI Kit — /track Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Formal feature track management for complex development work  
> **Updated**: February 4, 2026

---

## Overview

The `/track` command introduces **formal feature tracking** — a structured approach to managing complex development work that spans multiple sessions. Unlike ad-hoc task naming, tracks provide:

- **Persistent state** across sessions
- **Formal specifications** before implementation
- **Progress tracking** with checkpoints
- **Team coordination** context

---

## Commands

### `/track:new [feature-name]`

Initialize a new feature track. Creates structured artifacts:

```
.tracks/
└── [feature-name]/
    ├── spec.md          # Feature specification
    ├── plan.md          # Implementation plan
    ├── progress.md      # Progress tracking
    └── decisions.md     # Track-specific decisions
```

**Workflow**:

1. Prompt for feature description
2. Generate spec.md from context
3. Create implementation plan
4. Initialize progress tracking
5. Update session-state.json with currentTrack

---

### `/track:status`

Display current track status:

```
📍 Current Track: user-profile-v2
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Progress: ████████░░░░░░░░░░░░ 40%
Phase: 2/5 - API Implementation
Tasks: 8/20 complete
Last Activity: 2h ago
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

### `/track:complete`

Mark the current track as complete:

1. Verify all tasks completed
2. Generate completion summary
3. Archive track to `.tracks/archive/`
4. Clear currentTrack from session-state
5. Update PROGRESS.md with track summary

---

### `/track:pause`

Pause current track to switch context:

1. Save current state to progress.md
2. Create checkpoint
3. Clear active track (allows starting another)

---

### `/track:resume [track-name]`

Resume a paused track:

1. Load track context from `.tracks/[track-name]/`
2. Restore state to session-state.json
3. Display progress summary

---

## Track Specification Template (spec.md)

```markdown
# [Feature Name] Specification

## Overview

[Brief description of the feature]

## User Stories

- As a [user], I want [capability] so that [benefit]

## Acceptance Criteria

- [ ] Criterion 1
- [ ] Criterion 2

## Technical Requirements

- [ ] Backend changes
- [ ] Frontend changes
- [ ] Database changes

## Dependencies

- Depends on: [other features/systems]
- Blocks: [features waiting on this]

## Out of Scope

- [Explicitly excluded items]
```

---

## Integration with Session State

When a track is active, `session-state.json` includes:

```json
{
  "currentTrack": {
    "name": "user-profile-v2",
    "startedAt": "2026-02-04T13:30:00+01:00",
    "phase": 2,
    "totalPhases": 5,
    "completedTasks": 8,
    "totalTasks": 20
  }
}
```

---

## Operating Principles

| Principle                        | Application                                     |
| :------------------------------- | :---------------------------------------------- |
| **Trust > Optimization**         | Tracks ensure thoughtful planning before coding |
| **Completion > Suggestion**      | Must complete current track before starting new |
| **Explainability > Performance** | All track decisions documented                  |
| **Consistency > Speed**          | Track updates all affected files                |

---

## Examples

### Starting a New Feature

```
User: /track:new mobile-auth-flow
Agent:
📍 New Track: mobile-auth-flow
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

I'll help you create a formal specification for this feature.

1. What is the primary goal of this feature?
2. Who are the target users?
3. What are the key acceptance criteria?

[Interactive spec generation follows...]
```

### Checking Status

```
User: /track:status
Agent:
📍 Current Track: mobile-auth-flow
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Progress: ████████████░░░░░░░░ 60%
Phase: 3/5 - Frontend Integration
Tasks: 12/20 complete
Blockers: None
Next Task: Connect LoginScreen to API
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## Related Commands

- `/plan` — Creates implementation plan (used within tracks)
- `/implement` — Executes track plan
- `/checkpoint` — Creates recovery point within track
- `/status` — Shows overall session status

---

## Best Practices

1. **One Track at a Time** — Focus on completing current track
2. **Atomic Tracks** — Keep tracks focused on single feature
3. **Document Decisions** — Use decisions.md for rationale
4. **Regular Checkpoints** — Save progress at logical points
5. **Complete Don't Abandon** — Mark complete or explicitly archive
