---
description: Persistent learning system for pattern extraction, cross-session memory, and continuous improvement.
agent: intelligence-layer
---

# /learn Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Pattern extraction and persistent learning across sessions  
> **Updated**: February 4, 2026

Extract patterns from current session and persist learnings for cross-session improvement and knowledge building.

## Usage

```
/learn                          # Extract patterns from current session
/learn --save                   # Save learnings to knowledge base
/learn --review                 # Review accumulated learnings
/learn --apply [pattern-id]     # Apply specific learned pattern
```

## What This Command Does

1. **Analyze Session** — Review all interactions in current session
2. **Identify Patterns** — Extract recurring decisions, solutions, preferences
3. **Categorize Learnings** — Organize by type and domain
4. **Validate Patterns** — Check against existing knowledge
5. **Persist Knowledge** — Store in cross-session memory
6. **Generate Report** — Summarize learnings for user

## Pattern Categories

| Category          | Examples                                        |
| :---------------- | :---------------------------------------------- |
| **Code Style**    | Naming conventions, formatting preferences      |
| **Architecture**  | Design patterns used, module organization       |
| **Workflow**      | Development process, review patterns            |
| **Debugging**     | Common issue resolutions, troubleshooting steps |
| **Communication** | Preferred response format, detail level         |

## Output Format

```markdown
# 📚 Session Learning Report

**Session**: 21fe437b-d1bb-4e3a-89c4-c6d9155ea2a5
**Duration**: 2h 15m
**Interactions**: 47
**Patterns Extracted**: 8

---

## 🎯 New Patterns Identified

### Pattern 1: Header Format Preference

**Category**: Documentation
**Confidence**: 95%
**Occurrences**: 13

User prefers consistent 4-line header format with Platform, Origin, Purpose, Updated fields.

---

### Pattern 2: Architectural Principles Section

**Category**: Documentation
**Confidence**: 90%
**Occurrences**: 8

Every command documentation should include an "Architectural Principles" section.

---

## 📊 Session Statistics

| Metric           | Value |
| :--------------- | :---- |
| Files modified   | 23    |
| Commands created | 14    |
| Patterns applied | 6     |
| User corrections | 2     |
```

## Architectural Principles

| Principle                        | Application                               |
| :------------------------------- | :---------------------------------------- |
| **Trust > Optimization**         | Only learn from explicit user preferences |
| **Explainability > Performance** | Clear reasoning for each pattern          |
| **Safety > Growth**              | Never override user preferences           |
| **Consistency > Speed**          | Apply patterns uniformly                  |

## Learning Sources

| Source               | Weight | Example                      |
| :------------------- | :----- | :--------------------------- |
| Explicit instruction | 100%   | "Always use Option 2 format" |
| User correction      | 90%    | User fixes a mistake         |
| Repeated behavior    | 70%    | Same pattern 3+ times        |
| Positive feedback    | 60%    | "This looks good"            |

## Knowledge Persistence

Learnings stored in:

```
.agent/knowledge/
├── patterns/
├── preferences/
└── history/
```

## Related

- [/insights](./insights.md) — Aggregated insights from learnings
- [/status](./status.md) — View current session state
- [continuous-learning skill](../skills/continuous-learning/SKILL.md)
