---
description: Multi-perspective ideation for design decisions with structured evaluation and trade-off analysis.
agent: planner
---

# /brainstorm Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Multi-perspective design ideation with structured evaluation  
> **Updated**: February 4, 2026

Generate and evaluate multiple approaches to a design problem with structured trade-off analysis.

## Usage

```
/brainstorm [problem or decision]
/brainstorm Authentication flow for mobile app
/brainstorm Notification system architecture
/brainstorm User matching algorithm approaches
```

## Examples

```
/brainstorm How should we handle offline sync?
/brainstorm Real-time presence indicator design
/brainstorm Photo verification anti-fraud measures
/brainstorm Karma scoring algorithm
```

## What This Command Does

1. **Clarify Problem** — Restate the problem and constraints
2. **Generate Options** — Create 3-5 distinct approaches
3. **Evaluate Each** — Assess against criteria
4. **Identify Trade-offs** — Highlight costs and benefits
5. **Recommend** — Suggest best approach with rationale
6. **Seek Input** — Ask clarifying questions if needed

## Output Format

```markdown
# Brainstorm: Real-time Presence Architecture

## Problem Statement

**Challenge**: Show who's actively online in real-time
**Constraints**:

- 100K+ concurrent users
- Mobile battery efficiency
- Privacy (users can hide status)

## Approaches

### Option 1: WebSocket Heartbeat

**Concept**: Persistent WebSocket with 30s heartbeat

| Aspect     | Assessment                          |
| :--------- | :---------------------------------- |
| Latency    | ⭐⭐⭐⭐⭐ Real-time (<1s)          |
| Battery    | ⭐⭐ High drain                     |
| Scale      | ⭐⭐⭐ Moderate (connection limits) |
| Complexity | ⭐⭐⭐ Medium                       |

**Pros**: True real-time, simple logic
**Cons**: Battery drain, connection overhead

---

### Option 2: Polling with Exponential Backoff

**Concept**: HTTP polling every 10s, backing off when inactive

| Aspect     | Assessment                  |
| :--------- | :-------------------------- |
| Latency    | ⭐⭐⭐ Near real-time (10s) |
| Battery    | ⭐⭐⭐⭐ Efficient          |
| Scale      | ⭐⭐⭐⭐⭐ Excellent        |
| Complexity | ⭐⭐ Low                    |

**Pros**: Simple, scalable, battery-friendly
**Cons**: Not true real-time

---

### Option 3: Hybrid (WebSocket + Background Sync)

**Concept**: WebSocket when active, background sync when inactive

| Aspect     | Assessment                       |
| :--------- | :------------------------------- |
| Latency    | ⭐⭐⭐⭐⭐ Real-time when active |
| Battery    | ⭐⭐⭐⭐ Optimized               |
| Scale      | ⭐⭐⭐⭐ Good                    |
| Complexity | ⭐⭐⭐⭐ Higher                  |

**Pros**: Best of both worlds
**Cons**: More complex implementation

## Trade-off Matrix

| Approach  | Real-time | Battery | Scale | Effort |
| :-------- | :-------- | :------ | :---- | :----- |
| WebSocket | ✅        | ❌      | ⚠️    | Low    |
| Polling   | ⚠️        | ✅      | ✅    | Low    |
| Hybrid    | ✅        | ✅      | ✅    | Medium |

## Recommendation

**Option 3: Hybrid Approach**

**Rationale**:

1. Delivers real-time experience when users expect it
2. Preserves battery for mobile-first audience
3. Complexity is manageable with proper abstraction

## Questions for Clarification

1. What's the acceptable latency for "online" status?
2. Is battery life a top-3 priority for mobile users?
3. Do we need presence history (was online 5 min ago)?
```

## Architectural Principles

| Principle                        | Application                              |
| :------------------------------- | :--------------------------------------- |
| **Trust > Optimization**         | Consider user privacy in all approaches  |
| **Explainability > Performance** | Clear rationale for recommendations      |
| **Completion > Suggestion**      | Provide complete analysis, not fragments |

## Brainstorm Categories

| Type             | Best For                      |
| :--------------- | :---------------------------- |
| **Architecture** | System design decisions       |
| **Algorithm**    | Matching, scoring, ranking    |
| **UX Flow**      | User journey design           |
| **Integration**  | Third-party service selection |
| **Migration**    | Legacy to new system paths    |

## Evaluation Criteria

Standard criteria used (customize per context):

- ⭐ Scalability
- ⭐ Maintainability
- ⭐ User Experience
- ⭐ Implementation Effort
- ⭐ Risk Level

## Related

- [/research](./research.md) — Deep-dive on specific topics
- [/plan](./plan.md) — Implement chosen approach
- [Planner Agent](../agents/planner.md)
