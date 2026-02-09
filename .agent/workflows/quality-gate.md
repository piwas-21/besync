---
description: BeSync Tier-1 Quality Gate - Mandatory pre-task research and validation protocol
---

# /quality-gate — Pre-Task Research & Validation Protocol

**Purpose**: Ensure every implementation task meets BeSync's market standards through mandatory pre-task research, competitive analysis, and trust assessment.

> ⚠️ **MANDATORY**: This workflow must be executed before ANY implementation task.
> See `.agent/rules/quality-gate.md` for the full governance document.

## Step 1: Pre-Execution Checklist

- [ ] Market Research completed (Step 2)
- [ ] Comparative Analysis produced (Step 3)
- [ ] Gap Detection documented (Step 4)
- [ ] Enhancement Strategy defined (Step 5)
- [ ] Trust & Risk Assessment evaluated (Step 6)
- [ ] Implementation Plan prepared (Step 7)
- [ ] Presented for Approval and approved (Step 8)

Execute these steps IN ORDER. Do not skip any step.

### Step 2: Market Research (REQUIRED)

// turbo
Research the task domain across minimum 5 competitors:

- Tinder, Bumble, Hinge, Happn, Muzz
- Plus any domain-specific leader relevant to the task
- Document: how is this feature/flow implemented today?
- Document: why did users adopt it?

### Step 3: Comparative Analysis (REQUIRED)

Produce a comparison table covering:

- Each competitor's approach
- Auth methods, step counts, UX patterns
- Trust/safety mechanisms
- Drop-off mitigations
- Baseline expectations vs. innovation

### Step 4: Gap Detection (REQUIRED)

Identify and document:

- Where BeSync already meets/exceeds market standards
- Where BeSync is BELOW market level
- Outdated patterns in the current or proposed approach
- If the task uses deprecated, manipulative, or harmful patterns → REJECT

### Step 5: Enhancement Strategy (REQUIRED)

Define how BeSync IMPROVES upon the market baseline:

- More transparent? How?
- More ethical? How?
- More user-centric? How?
- More trust-driven? How?
- More modern? How?

Never replicate without improvement.

### Step 6: Trust & Risk Assessment (REQUIRED)

Evaluate:

- Privacy implications (GDPR)
- Safety risks
- Trust perception impact
- Ethical considerations
- Mitigation strategies for each identified risk

### Step 7: Implementation Plan (REQUIRED)

Prepare a structured plan containing:

1. Research summary (from Steps 1-5)
2. Key insights extracted
3. Risks of weak approaches
4. Proposed BeSync-grade solution
5. Why this approach is superior
6. Step-by-step execution plan
7. Dependencies and blockers

### Step 8: Present for Approval (REQUIRED)

Present the Research & Decision Report to the Product Owner.
**Implementation may NOT begin until explicit approval is received.**

## Rejection Triggers

If any of these conditions are met, REJECT the task:

1. ❌ No market research exists for this feature domain
2. ❌ The approach uses clearly outdated or harmful patterns
3. ❌ The solution is below market standard
4. ❌ Trust, privacy, or safety risks are unmitigated
5. ❌ "Just implement it" without research justification

## Rejection Response Format

> "This task cannot be implemented in its current form, as it does not meet BeSync's quality and market standards.
> Below are the identified risks and gaps. A revised, modern alternative is proposed."
