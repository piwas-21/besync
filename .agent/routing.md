# Intelligent Agent Routing

> **Platform**: Antigravity AI Kit  
> **Purpose**: Automatic agent selection based on request context  
> **Updated**: February 5, 2026

---

## Overview

This document defines the intelligent routing system that automatically selects the appropriate agent(s) based on request analysis. This eliminates the need for users to manually specify which agent should handle their request.

---

## Routing Algorithm

```
User Request → Keyword Analysis → Context Detection → Agent Selection
                     ↓
              Confidence Score → Primary Agent + Supporting Agents
```

---

## Routing Matrix

### File Extension Detection

| Extension              | Primary Agent | Skills to Load               |
| :--------------------- | :------------ | :--------------------------- |
| `.ts`, `.tsx`          | code-reviewer | clean-code, testing-patterns |
| `.spec.ts`, `.test.ts` | tdd-guide     | testing-patterns             |
| `.prisma`              | architect     | database-design              |
| `.sql`                 | architect     | database-design              |
| `.css`, `.scss`        | ux-agent      | frontend-design              |
| `.md`                  | planner       | —                            |
| `Dockerfile`, `.yml`   | devops        | deployment-procedures        |

### Keyword Detection

| Keywords                                       | Primary Agent     | Confidence |
| :--------------------------------------------- | :---------------- | :--------- |
| `bug`, `error`, `fix`, `broken`, `not working` | debugger          | 0.9        |
| `test`, `spec`, `coverage`, `jest`, `vitest`   | tdd-guide         | 0.9        |
| `design`, `UI`, `UX`, `layout`, `style`        | ux-agent          | 0.85       |
| `API`, `endpoint`, `REST`, `GraphQL`, `route`  | architect         | 0.85       |
| `database`, `schema`, `migration`, `Prisma`    | architect         | 0.9        |
| `security`, `auth`, `vulnerability`, `token`   | security-reviewer | 0.95       |
| `deploy`, `Docker`, `CI/CD`, `kubernetes`      | devops            | 0.9        |
| `plan`, `design`, `architecture`, `structure`  | planner           | 0.8        |
| `refactor`, `improve`, `optimize`, `clean up`  | code-reviewer     | 0.8        |
| `review`, `check`, `validate`                  | code-reviewer     | 0.75       |

### Intent Detection

| Intent Pattern    | Agent Selection               |
| :---------------- | :---------------------------- |
| "How do I...?"    | planner → relevant specialist |
| "Fix this..."     | debugger                      |
| "Review this..."  | code-reviewer                 |
| "Create a..."     | planner → specialist          |
| "Test..."         | tdd-guide                     |
| "Deploy..."       | devops                        |
| "Is this secure?" | security-reviewer             |

---

## Multi-Agent Orchestration

For complex requests, multiple agents may be involved:

### Example: "Create a new API endpoint with tests"

```
Request Analysis:
- Keywords: API, endpoint, tests
- Intent: Create
- Confidence: 0.9

Agent Selection:
1. architect (primary) → API design
2. tdd-guide (supporting) → Test creation
3. code-reviewer (final) → Quality check

Skill Loading:
- api-patterns
- testing-patterns
- clean-code
```

### Example: "Fix the authentication bug"

```
Request Analysis:
- Keywords: fix, authentication, bug
- Intent: Debug
- Confidence: 0.95

Agent Selection:
1. debugger (primary) → Investigation
2. security-reviewer (supporting) → Auth expertise

Skill Loading:
- systematic-debugging
- api-patterns (auth section)
```

---

## Skill Auto-Loading

When an agent is selected, relevant skills are automatically loaded:

| Agent             | Default Skills                              |
| :---------------- | :------------------------------------------ |
| architect         | architecture, api-patterns, database-design |
| backend           | nodejs-best-practices, api-patterns         |
| tdd-guide         | testing-patterns                            |
| debugger          | systematic-debugging                        |
| code-reviewer     | clean-code                                  |
| ux-agent          | frontend-design                             |
| security-reviewer | api-patterns (security section)             |

---

## Fallback Behavior

If routing confidence is below 0.7:

1. Ask clarifying question
2. Default to `planner` agent
3. Let planner delegate to specialists

---

## Implementation Notes

This routing system is advisory for the AI. The actual implementation:

1. **Skill descriptions** in SKILL.md are parsed for keyword matching
2. **Agent personas** in agent definitions guide behavior
3. **Workflow triggers** in YAML frontmatter define slash command mappings

The AI should internally consider these routing rules when processing requests.
