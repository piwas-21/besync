# BeSync Commands Reference

> **Version**: 9.0 (Generative AI Agent Architecture)  
> **Purpose**: Slash commands for rapid workflow execution  
> **Total Commands**: 11

---

## 📋 Command Index

| Command          | Description                              | Agent Used           |
| ---------------- | ---------------------------------------- | -------------------- |
| `/plan`          | Create implementation plan before coding | Planner              |
| `/tdd`           | Start test-driven development session    | TDD Guide            |
| `/code-review`   | Review code for quality and security     | Code Reviewer        |
| `/build-fix`     | Fix build/compilation errors             | Build Error Resolver |
| `/security-scan` | Run comprehensive security audit         | Security Reviewer    |
| `/verify`        | Run full verification loop               | All                  |
| `/checkpoint`    | Save current session state               | System               |
| `/learn`         | Extract patterns from current session    | Intelligence Layer   |
| `/compact`       | Strategic context compaction             | System               |
| `/status`        | Show current task and session status     | System               |

---

## 🚀 Quick Start

### For New Features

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

---

## 📖 Command Details

### Planning & Design

- [/plan](./plan.md) — Comprehensive implementation planning
- [/checkpoint](./checkpoint.md) — Save session state

### Development

- [/tdd](./tdd.md) — Test-driven development workflow
- [/build-fix](./build-fix.md) — Rapid build error resolution

### Quality Assurance

- [/code-review](./code-review.md) — Code quality review
- [/security-scan](./security-scan.md) — Security vulnerability scan
- [/verify](./verify.md) — Full verification loop

### Session Management

- [/status](./status.md) — Current session status
- [/learn](./learn.md) — Pattern extraction
- [/compact](./compact.md) — Context management

---

## 🔗 Integration with Agents

```
Command ──────► Agent ──────► Action
   │              │              │
/plan ────────► Planner ──────► Implementation Plan
/tdd ─────────► TDD Guide ────► RED-GREEN-REFACTOR
/code-review ─► Code Reviewer ► Quality Report
/build-fix ───► Build Resolver► Fix Applied
/security ────► Security Rev. ► Security Report
/verify ──────► All Agents ───► Verification Report
```

---

## ⚠️ Important Notes

1. **Always `/plan` before major work** — Don't start coding without a plan
2. **Use `/tdd` for all new features** — Test-first is mandatory
3. **Run `/code-review` before committing** — Quality gate
4. **Use `/verify` before PRs** — Full verification loop
5. **Run `/checkpoint` at logical breaks** — Preserve session state
