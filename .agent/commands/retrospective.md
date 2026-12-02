---
description: Full retrospective quality audit of BeSync's product, architecture, and design surface against Tier-1 market standards. Use at milestones, pre-launch, or on-demand.
agent: all
---

# /retrospective Command

Invoke a **Tier-1 Retrospective Quality Audit** across BeSync's entire product surface — features, architecture, UX, security, and governance.

## Usage

```
/retrospective [optional: scope or focus area]
```

## Examples

```
/retrospective
/retrospective --auth-only
/retrospective --sprint-3
/retrospective mobile
```

## What This Command Does

1. **Inventory Collection** — Catalog all completed tasks, features, and systems
2. **Market Benchmark** — Compare each area against Tinder, Bumble, Hinge, Happn, Muzz
3. **Outdated Pattern Detection** — Identify legacy UX, architecture, or product assumptions
4. **Tier-1 Quality Validation** — Senior-level review against top-tier tech company standards
5. **Trust & Safety Audit** — Privacy, GDPR, safety, and perception impact assessment
6. **Differentiation Check** — Verify alignment with BeSync manifesto and Core Promises
7. **Classification & Report** — Produce a structured audit report with priority matrix

## Audit Dimensions

| Dimension        | What It Checks                 | Standard                   |
| :--------------- | :----------------------------- | :------------------------- |
| Market Benchmark | Feature parity with leaders    | ≥ Industry best-in-class   |
| Pattern Currency | Modern vs. outdated approaches | 2024-2026 best practices   |
| Tier-1 Quality   | Code, architecture, UX depth   | Top-tier tech company bar  |
| Trust & Safety   | Privacy, GDPR, perception      | Zero-knowledge principles  |
| Differentiation  | Manifesto alignment            | Anti-Dopamine, Bio-Mimicry |

## When to Use

| Scenario             | Use /retrospective? |
| :------------------- | :------------------ |
| Sprint completion    | ✅ RECOMMENDED      |
| Pre-launch review    | ✅ MANDATORY        |
| Strategic checkpoint | ✅ RECOMMENDED      |
| Quality regression   | ✅ MANDATORY        |
| After major refactor | ⚠️ Optional         |

## Output Format

```markdown
# BeSync Tier-1 Retrospective Audit Report

## Executive Summary

Overall assessment, key strengths, systemic weaknesses.

## Compliance Classification

| Area         | Status           | Notes                       |
| :----------- | :--------------- | :-------------------------- |
| Auth         | ✅ Tier-1        | Market-grade, JWT secure    |
| Onboarding   | ⚠️ Partial       | Missing progressive profile |
| Landing Page | ❌ Non-compliant | Below market standard       |

## Identified Gaps & Risks

- [Gap description and evidence]

## Revision Recommendations

| Issue | Required Change | Priority | Impact |
| :---- | :-------------- | :------- | :----- |
| ...   | ...             | 🔴/🟠/🟢 | ...    |

## Priority Matrix

- 🔴 Critical (blockers)
- 🟠 High priority
- 🟢 Optional enhancements
```

## Verdict Criteria

| Classification         | Condition                                  | Action                   |
| :--------------------- | :----------------------------------------- | :----------------------- |
| ✅ Tier-1 Compliant    | Meets/exceeds market + BeSync standards    | No action                |
| ⚠️ Partially Compliant | Functional but below Tier-1                | Refinement plan required |
| ❌ Non-Compliant       | Below market or violates BeSync principles | Revision required        |

## Critical Rules

> **NEVER** defend previous decisions by default — past work is subject to re-evaluation

> **NEVER** minimize issues to preserve past work — honesty > comfort

> **ALWAYS** cite competitors or best practices for every finding

> **ALWAYS** provide actionable, measurable recommendations

## Integrity Enforcement

The agent executing this command operates under **Trust-Grade Cognitive Excellence**:

- PhD-level engineering precision in analysis
- Digital anthropological insight in user behavior evaluation
- Senior Staff Engineer judgment in architectural review

No area is assumed correct by default. Every classification requires evidence.

## Related

- [Retrospective Workflow](../workflows/retrospective.md) — Full workflow steps
- [Quality Gate Workflow](../workflows/quality-gate.md) — Pre-task research protocol
- [/verify](./verify.md) — Code-level verification loop
- [/code-review](./code-review.md) — File-level quality review
- [/security-scan](./security-scan.md) — Security-focused audit
