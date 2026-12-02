# Antigravity AI Kit — Rules Reference

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Modular, atomic rule files for specific domains  
> **Updated**: February 4, 2026

---

## 📋 Rules Index

| Rule Module                                        | Purpose                          | Priority |
| -------------------------------------------------- | -------------------------------- | -------- |
| [security.md](./security.md)                       | Mandatory security checks        | CRITICAL |
| [coding-style.md](./coding-style.md)               | Code quality standards           | HIGH     |
| [testing.md](./testing.md)                         | TDD and coverage requirements    | HIGH     |
| [agent-orchestration.md](./agent-orchestration.md) | When to use which agent          | HIGH     |
| [git-workflow.md](./git-workflow.md)               | Branch strategy, commit format   | MEDIUM   |
| [performance.md](./performance.md)                 | Optimization guidelines          | MEDIUM   |
| [documentation.md](./documentation.md)             | Documentation standards          | MEDIUM   |
| [auto-reject.md](./auto-reject.md)                 | Anti-patterns to never implement | CRITICAL |

---

## 🏗️ Architecture

### Relationship to rules.md

The main `rules.md` contains:

- **Identity** — Trust-Grade Cognitive Excellence System
- **Operating Constraints** — Immutable priorities
- **Meta-Directives** — Self-governance rules (A-M)
- **Core Principles** — BeSync Manifesto

This `rules/` folder contains:

- **Domain-specific guidance** — Detailed rules by topic
- **Operational checklists** — Practical requirements
- **Examples** — Good and bad patterns

### Rule Hierarchy

```
rules.md (Core Identity & Constraints)
    │
    ├── Operating Constraints (IMMUTABLE)
    ├── Meta-Directives (A-M)
    │
    └── rules/ (Domain-Specific Modules)
        ├── security.md
        ├── coding-style.md
        ├── testing.md
        └── ...
```

---

## 🔗 When to Reference

| Task                  | Relevant Modules             |
| --------------------- | ---------------------------- |
| Writing any code      | coding-style.md              |
| Before commit         | security.md, git-workflow.md |
| Implementing features | testing.md                   |
| Starting task         | agent-orchestration.md       |
| Optimizing            | performance.md               |
| Documenting           | documentation.md             |
| Design decisions      | auto-reject.md               |

---

## ⚖️ Enforcement

| Priority | Enforcement                                |
| -------- | ------------------------------------------ |
| CRITICAL | Immediate action required, blocks progress |
| HIGH     | Must fix before commit/merge               |
| MEDIUM   | Should follow, document exceptions         |
| LOW      | Recommendation, optional                   |

---

## 📚 Quick Reference

### Security (CRITICAL)

- No hardcoded secrets
- Input validation required
- Rate limiting on endpoints

### Coding Style (HIGH)

- Immutability patterns
- < 50 line functions
- < 800 line files

### Testing (HIGH)

- TDD for critical paths
- 80% coverage minimum
- Mocks for external deps

### Git (MEDIUM)

- Conventional commits
- Feature branches
- PR required for main
