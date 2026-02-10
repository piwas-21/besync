# ADR-009: Feature Removals & Roadmap Restructuring (Q1 2026)

> **Status**: ✅ Accepted  
> **Date**: 2026-02-10  
> **Decision Makers**: Product Owner (Emre Dursun), AI Orchestrator  
> **Context**: Tier-1 Competitive Intelligence Report review

---

## Decision

Following the Competitive Intelligence Report (Feb 9, 2026) analyzing Tinder, Bumble, Hinge, Happn, and Muzz, the Product Owner approved the following actions:

### Features REMOVED

| Feature                       | Reason                                                                                                           | Original PRD Ref |
| :---------------------------- | :--------------------------------------------------------------------------------------------------------------- | :--------------- |
| **Personal Attraction Score** | Scoring beauty/career is psychologically harmful, contradicts anti-dopamine philosophy. No competitor does this. | Feature 1        |
| **Volunteer Support System**  | Implies desirability hierarchy. Patronizing. No market precedent.                                                | Feature 3        |

### Features REDESIGNED

| Feature                          | Original Problem                                       | New Direction                                                                   |
| :------------------------------- | :----------------------------------------------------- | :------------------------------------------------------------------------------ |
| **Loyalty & Reliability Chart**  | Pie charts = gamification + surveillance anxiety       | Subtle "Responsive" badge (deferred to post-launch)                             |
| **Time Management Tracker**      | Clinical, controlling. Contradicts organic connection. | Removed for MVP. Future: "Connection Depth Insights" (private, self-reflection) |
| **Low Profile Visibility Boost** | Rating hierarchy. "Low-rated" profiles is problematic. | Equitable exposure algorithm without scoring (deferred to Phase 6)              |

### Features SIMPLIFIED for MVP

| Feature                 | Original Complexity                                                                             | MVP Version                                                                              |
| :---------------------- | :---------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| **Flex Premium Freeze** | 5 tiers, token system, rollover, smart suggestions, calendar, 6 notification types, 4 cron jobs | Single pause/resume, 1 freeze per billing cycle, 7-day grace period, basic notifications |

Advanced Flex Premium features archived in [future_features.md](../../docs/future_features.md) for post-launch implementation.

### Vision Statements REVISED

- **Mission**: "Design technology that deepens human connection instead of commoditizing it."
- **Vision**: "A world where dating apps help you find someone worth knowing — not just someone worth swiping on."
- **Tagline**: "Don't just match. Be Sync." (retained) + "Depth, not speed." (internal anchor)
- **Core Promise**: "No Ads. No Auto-Renewal. No games. Just real people, real intentions, real connection."

### Roadmap RESTRUCTURED

Full authority granted to restructure roadmap with competitor features + revolutionary differentiation (not replication). New 3-phase structure:

- **Phase 5**: Launch Readiness (market baseline — 7 features)
- **Phase 6**: Trust Elevation (market parity — 5 features)
- **Phase 7**: Differentiation (BeSync unique — 7 features)

See [strategic_roadmap.md](../../docs/strategic_roadmap.md) for full implementation plan.

## Consequences

- PRD must be updated to remove/redesign listed features
- `premium_freeze_design.md` remains as reference; MVP implementation follows simplified spec
- All future feature proposals validated against competitive intelligence findings
- No feature enters sprint backlog without CI report validation
