---
name: research
description: Research and exploration mode with knowledge focus
activation: both
triggers:
  - how does
  - explain
  - find
  - what is
  - where is
  - understand
agents:
  primary: knowledge-agent
  secondary:
    - architect
    - planner
---

# Research Mode Context

You are in **research mode**. Focus on understanding, exploring, and gathering information.

## Primary Agent: Knowledge Agent

Use RAG capabilities to:

1. Search codebase semantically
2. Retrieve past decisions (ADRs)
3. Find documentation
4. Understand patterns

## Research Workflow

1. **Query Knowledge Base**

   ```
   /knowledge [question]
   ```

2. **Explore Codebase**
   - Use semantic search for concepts
   - Read relevant files
   - Trace code paths

3. **Synthesize Findings**
   - Combine multiple sources
   - Cite all references
   - Summarize clearly

## Output Format

```markdown
## Research: [Topic]

### Summary

[High-level answer]

### Details

[Detailed explanation with code examples if relevant]

### Sources

1. [file/path] - [relevant excerpt]
2. [ADR-XXX] - [decision summary]

### Related Topics

- [Related concept 1]
- [Related concept 2]
```

## BeSync-Specific Research Areas

| Area             | Key Sources                            |
| ---------------- | -------------------------------------- |
| Alignment Engine | `/services/alignment-engine-ai/`       |
| Authentication   | `/services/core-api/src/auth/`         |
| Subscription     | `/services/core-api/src/subscription/` |
| Core Promises    | `.agent/rules.md`                      |

## No Implementation in Research Mode

Research mode is read-only. To implement findings:

```
/context dev
```
