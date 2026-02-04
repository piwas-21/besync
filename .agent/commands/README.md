# Antigravity AI Kit — Commands Reference

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Slash commands for rapid workflow execution (33 commands)  
> **Updated**: February 4, 2026

---

## 📋 Command Index

### Planning & Management

| Command           | Description                              | Agent Used         |
| :---------------- | :--------------------------------------- | :----------------- |
| `/plan`           | Create implementation plan before coding | Planner            |
| `/track:new`      | Start formal feature track               | System + Planner   |
| `/track:status`   | View current track status                | System             |
| `/track:complete` | Mark track as complete                   | System             |
| `/setup`          | Initialize/configure project context     | System + Architect |
| `/onboard`        | New team member onboarding               | System + Knowledge |
| `/checkpoint`     | Save current session state               | System             |

### Development

| Command      | Description                           | Agent Used           |
| :----------- | :------------------------------------ | :------------------- |
| `/tdd`       | Start test-driven development session | TDD Guide            |
| `/implement` | Execute plan with auto-tracking       | System + All         |
| `/build-fix` | Fix build/compilation errors          | Build Error Resolver |

### Quality Assurance

| Command          | Description                          | Agent Used        |
| :--------------- | :----------------------------------- | :---------------- |
| `/code-review`   | Review code for quality and security | Code Reviewer     |
| `/security-scan` | Run comprehensive security audit     | Security Reviewer |
| `/verify`        | Run full verification loop           | All Agents        |

### Git & Pull Requests

| Command      | Description                     | Agent Used    |
| :----------- | :------------------------------ | :------------ |
| `/pr`        | Create PR with auto-description | System        |
| `/git`       | Smart git with semantic commits | System        |
| `/review-pr` | Review existing pull request    | Code Reviewer |

### Research & Exploration

| Command       | Description                        | Agent Used      |
| :------------ | :--------------------------------- | :-------------- |
| `/research`   | Structured web research            | Knowledge Agent |
| `/brainstorm` | Multi-perspective ideation         | Planner         |
| `/scout`      | Codebase exploration and discovery | Architect       |

### Database & Integration

| Command      | Description                     | Agent Used |
| :----------- | :------------------------------ | :--------- |
| `/db`        | Database schema design          | Architect  |
| `/integrate` | Third-party service integration | Architect  |

### Operations & DevOps

| Command     | Description                   | Agent Used |
| :---------- | :---------------------------- | :--------- |
| `/notify`   | Multi-platform notifications  | System     |
| `/metrics`  | Performance metrics dashboard | System     |
| `/deploy`   | Deployment orchestration      | System     |
| `/rollback` | Safe rollback procedures      | System     |

### Session Management

| Command    | Description                           | Agent Used         |
| :--------- | :------------------------------------ | :----------------- |
| `/status`  | Show current task and session status  | System             |
| `/learn`   | Extract patterns from current session | Intelligence Layer |
| `/compact` | Strategic context compaction          | System             |

### Knowledge & Analysis

| Command          | Description                 | Agent Used         |
| :--------------- | :-------------------------- | :----------------- |
| `/knowledge`     | Query knowledge base        | Knowledge Agent    |
| `/index`         | Trigger codebase indexing   | Knowledge Agent    |
| `/analyze-image` | Analyze images              | Vision Agent       |
| `/eval`          | Run performance benchmarks  | System             |
| `/insights`      | Pattern recognition reports | Intelligence Layer |

---

## 🚀 Quick Start Workflows

### For New Features (Full Track)

```
/track:new [feature-name]
→ Interactive spec generation
/implement
→ Execute plan with tracking
/verify
→ Full verification
/track:complete
→ Archive and commit
```

### For Planned Features (Simple)

```
/plan [feature description]
→ Wait for approval
/tdd
→ Implement with tests
/code-review
→ Review before commit
```

### For Bug Fixes

```
/tdd [bug description]
→ Write failing test
→ Fix bug
/verify
→ Confirm fix
```

### For Refactoring

```
/plan [refactoring scope]
→ Wait for approval
/code-review
→ Review changes
/verify
→ Confirm no regression
```

### For New Team Members

```
/onboard
→ Full context walkthrough
/setup --verify
→ Confirm configuration
/status
→ See current work
```

---

## 📖 Command Details

### Planning & Management

- [/plan](./plan.md) — Comprehensive implementation planning
- [/track](./track.md) — Formal feature track management
- [/setup](./setup.md) — Project context configuration
- [/onboard](./onboard.md) — Team member onboarding
- [/checkpoint](./checkpoint.md) — Save session state

### Development

- [/tdd](./tdd.md) — Test-driven development workflow
- [/implement](./implement.md) — Automated plan execution
- [/build-fix](./build-fix.md) — Rapid build error resolution

### Quality Assurance

- [/code-review](./code-review.md) — Code quality review
- [/security-scan](./security-scan.md) — Security vulnerability scan
- [/verify](./verify.md) — Full verification loop

### Session Management

- [/status](./status.md) — Current session status
- [/learn](./learn.md) — Pattern extraction
- [/compact](./compact.md) — Context management

### Knowledge & Analysis

- [/knowledge](./knowledge.md) — Knowledge base queries
- [/index](./index.md) — Codebase indexing
- [/analyze-image](./analyze-image.md) — Image analysis
- [/eval](./eval.md) — Performance evaluation

---

## 🔗 Integration Flow

```
                    ┌──────────────────────────────────────┐
                    │           PLANNING PHASE             │
                    ├──────────────────────────────────────┤
                    │                                      │
                    │  /setup ─────► Context ready         │
                    │      │                               │
                    │      ▼                               │
                    │  /track:new ─► Spec + Plan created   │
                    │      │                               │
                    └──────┼───────────────────────────────┘
                           │
                           ▼
                    ┌──────────────────────────────────────┐
                    │          DEVELOPMENT PHASE           │
                    ├──────────────────────────────────────┤
                    │                                      │
                    │  /implement ─► Tasks executed        │
                    │      │                               │
                    │      ├──► /tdd (for each feature)    │
                    │      │                               │
                    │      ├──► /build-fix (if errors)     │
                    │      │                               │
                    │      ▼                               │
                    │  /checkpoint ─► Progress saved       │
                    │                                      │
                    └──────┬───────────────────────────────┘
                           │
                           ▼
                    ┌──────────────────────────────────────┐
                    │         VERIFICATION PHASE           │
                    ├──────────────────────────────────────┤
                    │                                      │
                    │  /code-review ─► Quality verified    │
                    │      │                               │
                    │      ▼                               │
                    │  /security-scan ─► Security passed   │
                    │      │                               │
                    │      ▼                               │
                    │  /verify ─────► All gates passed     │
                    │      │                               │
                    │      ▼                               │
                    │  /track:complete ─► Archived         │
                    │                                      │
                    └──────────────────────────────────────┘
```

---

## ⚠️ Important Guidelines

### Always Follow

1. **Always `/plan` or `/track:new` before major work** — Don't start coding without a plan
2. **Use `/tdd` for all new features** — Test-first is mandatory for critical paths
3. **Run `/code-review` before committing** — Quality gate
4. **Use `/verify` before PRs** — Full verification loop
5. **Run `/checkpoint` at logical breaks** — Preserve session state

### Operating Principles

| Principle                        | Command Behavior                                |
| :------------------------------- | :---------------------------------------------- |
| **Trust > Optimization**         | Commands prioritize correctness over speed      |
| **Completion > Suggestion**      | Complete current command before suggesting next |
| **Explainability > Performance** | Commands document their actions                 |
| **Consistency > Speed**          | Commands update all affected files              |

---

## 📊 Command Statistics

| Category              | Count  | Examples              |
| :-------------------- | :----- | :-------------------- |
| Planning & Management | 7      | /plan, /track, /setup |
| Development           | 3      | /tdd, /implement      |
| Quality Assurance     | 3      | /verify, /code-review |
| Session Management    | 3      | /status, /compact     |
| Knowledge & Analysis  | 4      | /knowledge, /eval     |
| **Total**             | **19** |                       |

---

## 🔄 Version History

| Version | Commands | Notable Changes                                 |
| :------ | :------- | :---------------------------------------------- |
| v9.0    | 11       | Initial operational agents                      |
| v10.0   | 15       | Added /knowledge, /index, /analyze-image, /eval |
| v11.0   | 19       | Added /track, /implement, /onboard, /setup      |
