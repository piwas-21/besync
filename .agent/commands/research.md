---
description: Structured web research with source validation, synthesis, and actionable recommendations.
agent: knowledge-agent
---

# /research Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Structured research with validated sources and synthesis  
> **Updated**: February 4, 2026

Conduct structured research on technical topics with source validation, multi-perspective analysis, and actionable recommendations.

## Usage

```
/research [topic or question]
/research Compare React vs Vue for mobile-first apps
/research Best practices for rate limiting in Node.js
/research MessageBird vs Twilio for OTP verification
```

## Examples

```
/research Firebase vs Supabase for real-time features
/research OAuth 2.0 PKCE implementation patterns
/research Prisma vs TypeORM for PostgreSQL
/research WebSocket scaling strategies
```

## What This Command Does

1. **Define Scope** — Clarify research question and boundaries
2. **Gather Sources** — Search documentation, articles, and repositories
3. **Validate Sources** — Assess credibility and recency
4. **Synthesize Findings** — Extract key insights across sources
5. **Compare Options** — Create structured comparison if applicable
6. **Recommend** — Provide actionable recommendation with rationale

## Output Format

```markdown
# Research: Firebase vs Supabase for Real-time Features

## Research Scope

**Question**: Which backend is better for BeSync's real-time presence features?
**Context**: Social discovery platform, 100K+ concurrent users target
**Decision Criteria**: Real-time performance, cost, developer experience

## Source Summary

| Source                  | Type      | Credibility | Date |
| :---------------------- | :-------- | :---------- | :--- |
| Firebase Docs           | Official  | ✅ High     | 2024 |
| Supabase Docs           | Official  | ✅ High     | 2024 |
| ThoughtWorks Tech Radar | Analysis  | ✅ High     | 2024 |
| Dev.to comparison       | Community | ⚠️ Medium   | 2023 |

## Key Findings

### Firebase Realtime Database

- ✅ Proven scale (millions of connections)
- ✅ Excellent mobile SDK
- ⚠️ Proprietary, vendor lock-in
- ⚠️ Complex pricing at scale

### Supabase Realtime

- ✅ Open source, PostgreSQL-based
- ✅ Predictable pricing
- ⚠️ Newer, less proven at scale
- ⚠️ Fewer mobile-specific features

## Comparison Matrix

| Criteria            | Firebase  | Supabase  | Winner   |
| :------------------ | :-------- | :-------- | :------- |
| Real-time latency   | 50-100ms  | 100-200ms | Firebase |
| Cost at 100K users  | ~$500/mo  | ~$300/mo  | Supabase |
| Mobile SDK          | Excellent | Good      | Firebase |
| Vendor lock-in      | High      | Low       | Supabase |
| PostgreSQL features | ❌        | ✅        | Supabase |

## Recommendation

**For BeSync: Supabase**

**Rationale**:

1. PostgreSQL enables complex social queries
2. Open source aligns with Trust-Grade principles
3. Cost savings significant at scale
4. Real-time latency acceptable for social features

**Caveats**:

- Monitor real-time performance at scale
- Have Firebase as fallback plan
```

## Architectural Principles

| Principle                        | Application                               |
| :------------------------------- | :---------------------------------------- |
| **Trust > Optimization**         | Validate source credibility before citing |
| **Explainability > Performance** | Show reasoning, not just conclusions      |
| **Safety > Growth**              | Flag risks and vendor lock-in concerns    |

## Research Types

| Type               | Command Example                                    |
| :----------------- | :------------------------------------------------- |
| **Comparison**     | `/research A vs B for [use case]`                  |
| **Best Practices** | `/research Best practices for [topic]`             |
| **How-to**         | `/research How to implement [feature]`             |
| **Evaluation**     | `/research Is [technology] suitable for [context]` |

## Quality Indicators

- ✅ High — Official docs, peer-reviewed, recent
- ⚠️ Medium — Reputable blogs, community consensus
- ❌ Low — Outdated, single opinion, unverified

## Related

- [/brainstorm](./brainstorm.md) — Multi-perspective ideation
- [/scout](./scout.md) — Codebase exploration
- [Knowledge Agent](../agents/knowledge-agent.md)
