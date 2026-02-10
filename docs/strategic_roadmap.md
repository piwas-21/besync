# BeSync — Strategic Roadmap

> **Version**: 1.1  
> **Date**: February 10, 2026  
> **Authority**: PO-Approved (ADR-009)  
> **Foundation**: Tier-1 Competitive Intelligence Report

---

## Executive Summary

BeSync's roadmap is restructured into 3 phases based on **competitive necessity**, **user impact**, and **implementation complexity**. All features incorporate revolutionary improvements — never direct replication of competitor features.

**Guiding Principle**: Every feature BeSync builds must answer:

> _"How does this deepen connection instead of commoditizing it?"_

---

## Phase 5: Launch Readiness — Market Baseline

> Without these, BeSync launches **below market standard**.

| ID  | Feature                         | BeSync's Revolutionary Take                                                                                                               | Effort | Sprint Target |
| :-- | :------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------- | :----- | :------------ |
| F1  | **Rich Profile Prompts**        | Soul ID-powered prompts tailored to personality type — not generic Hinge-style. Prompts evolve as user grows.                             | Medium | ✅ Done       |
| F2  | **"Sync Mode" Badge**           | Combines relationship goal + communication style + pace preference in one visible badge. Richer than competitors' simple "intention" tag. | Low    | ✅ Done       |
| F3  | **Voice Notes + Voice Prompts** | Voice notes in chat + optional "Voice Prompt" on profile to hear someone's voice before matching. Authenticity first.                     | Medium | ✅ Done       |
| F5  | **"Pause & Reflect" AI**        | AI flags potentially hurtful messages with empathetic reframing suggestions — educates, doesn't just block. Anti-dopamine message safety. | Medium | S5A.2         |
| F7  | **Ethical À La Carte**          | Sync Signal boost + "Spotlight" moments — individually purchased, ethically priced, no dark patterns.                                     | Medium | S5A.2         |
| F20 | **Push Notifications**          | Intentional notifications — no engagement bait. "Someone wants to sync with you" not "You have 5 new likes!"                              | Medium | S5A.1         |
| F21 | **Premium Tiers + Stripe**      | 2-tier subscription (Free + BeSync Premium) + Stripe integration + simplified Flex Premium (pause/resume).                                | High   | S5A.1         |

> **Sprint 5A.1 Plan**: [sprint-5a1-push-stripe.md](./sprints/sprint-5a1-push-stripe.md)  
> **Strategy**: Backend-first — complete all backend services before UI redesign.

**Phase 5 Outcome**: BeSync meets market baseline expectations. Users can create rich profiles, communicate with depth (text + voice), feel safe, and pay ethically.

---

## Phase 6: Trust Elevation — Market Parity + Safety Leadership

> Elevates BeSync above competitors on **trust and safety**.

| ID  | Feature                         | BeSync's Revolutionary Take                                                                                                                                               | Effort | Sprint Target |
| :-- | :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----- | :------------ |
| F4  | **Privacy-First Video Calling** | In-app video with blurred background, no screenshot capability, time-limited first call (15 min), end-to-end encryption. No competitor offers this level of call privacy. | High   | S6.1          |
| F6  | **Alignment Engine AI**         | Analyzes response patterns, conversation depth, and mutual engagement velocity. Uses Soul ID personality data for deeper matching — not just swipe behavior.              | High   | S6.1          |
| F8  | **Multi-Layer Fake Detection**  | Photo AI + behavior analysis + report clustering. Transparent: "This profile has been verified through 3 independent checks."                                             | High   | S6.2          |
| F9  | **"Dignity Shield"**            | Auto-blur explicit images + user control + education messaging about consent. Goes beyond Bumble's Private Detector with educational framing.                             | Medium | S6.2          |
| F10 | **"SyncGuard"**                 | Share date plans with trusted contact + optional check-in timer. Extends safety into real-world meetup context — bridges digital trust to physical safety.                | Medium | S6.2          |

**Phase 6 Outcome**: BeSync becomes the **safest dating app on the market**. Trust architecture covers identity, communication, privacy, financial, and physical layers.

---

## Phase 7: Differentiation — Features Only BeSync Offers

> These features define BeSync's **unique market position** and make users choose BeSync over incumbents.

| ID  | Feature                      | BeSync's Revolutionary Take                                                                                                                                                    | Effort | Sprint Target |
| :-- | :--------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- | :------------ |
| F19 | **Soul ID Deep Profiling**   | Validated psychology (Big Five + attachment theory). Feels insightful, not like a quiz. Evolves with user over time.                                                           | High   | S7.1          |
| F18 | **SyncSpot Meetups**         | Venue-based meetup suggestions with safety integration (SyncGuard). AI-curated based on shared interests + location + availability.                                            | High   | S7.1          |
| F17 | **Focus Pulse**              | Bioluminescent mutual interest visualization. Framed as mutual curiosity ("You're both exploring"), not surveillance ("They checked your profile 5 times").                    | High   | S7.2          |
| F11 | **"Trust Verified" Badge**   | Optional gov ID verification. Privacy-first: verification data deleted after badge granted. Only confirms "this person is who they say they are."                              | Medium | S7.2          |
| F12 | **AI Conversation Starters** | Context-aware starters based on shared prompt answers, voice prompts, and interests. Feels organic — "I noticed you both love deep-sea documentaries" not generic icebreakers. | Medium | S7.2          |
| F13 | **"We Synced" Feedback**     | Post-date feedback loop (inspired by Hinge's "We Met"). Feeds back into Alignment Engine. Users learn what worked, algorithm learns what leads to real connection.             | Medium | S7.3          |
| F22 | **Equitable Exposure**       | Algorithm ensures every user gets fair discovery impressions regardless of engagement. No scoring, no rating hierarchy. Anti-dopamine discovery fairness.                      | Medium | S7.3          |

**Phase 7 Outcome**: BeSync is **genuinely differentiated**. No competitor offers Soul ID + SyncSpot + Focus Pulse + Trust Verified + Equitable Exposure together.

---

## Competitive Advantage Matrix

| Trust Layer       | Competitor Best      | BeSync Approach                       | Differentiator                          |
| :---------------- | :------------------- | :------------------------------------ | :-------------------------------------- |
| **Identity**      | Bumble photo + ID    | Photo + ID + Soul ID + Voice Prompt   | Psychological depth beyond verification |
| **Communication** | Hinge voice notes    | Voice + Video + "Pause & Reflect" AI  | Educates, not just blocks               |
| **Privacy**       | Standard GDPR        | GDPR + AES-256 Vault + zero ads       | No data-selling incentive               |
| **Financial**     | Auto-renewal default | Opt-in renewal + Flex Premium         | Only app respecting user's pause        |
| **Physical**      | Bumble Share Date    | SyncGuard + SyncSpot                  | Safety extends into real-world          |
| **Algorithmic**   | Behavior-based AI    | Alignment Engine + Equitable Exposure | Fairness-first matching                 |

---

## Visual Roadmap

```mermaid
gantt
    title BeSync Strategic Roadmap 2026
    dateFormat YYYY-MM
    axisFormat %b %Y

    section Phase 5: Launch Readiness
    Rich Prompts + Sync Mode + Voice (F1,F2,F3)    :f1, 2026-02, 4w
    Pause & Reflect + Purchases + Push (F5,F7,F20) :f5, 2026-03, 4w
    Premium Tiers + Stripe + Flex (F21)            :f21, 2026-04, 3w

    section Phase 6: Trust Elevation
    Video Calling + Alignment Engine (F4,F6)       :f4, 2026-05, 5w
    Fake Detection + Dignity Shield + Guard (F8-10):f8, 2026-06, 4w

    section Phase 7: Differentiation
    Soul ID + SyncSpot (F19,F18)                   :f19, 2026-07, 5w
    Focus Pulse + Trust Badge + AI Chat (F17,11,12):f17, 2026-08, 4w
    We Synced + Equitable Exposure (F13,F22)       :f13, 2026-09, 3w
```

---

## Risk Assessment

| Risk                         | Severity    | Mitigation                                                    |
| :--------------------------- | :---------- | :------------------------------------------------------------ |
| Phase 5 incomplete at launch | 🔴 Critical | No public launch until all F1-F7 + F20-F21 are complete       |
| Solo dev velocity            | 🟡 High     | Ruthless prioritization. MVP first, polish second.            |
| AI infrastructure cost       | 🟡 High     | Start rule-based, graduate to ML. Abstract behind interfaces. |
| WebRTC video complexity      | 🟡 High     | Consider Agora/Twilio managed infra to reduce dev burden      |

---

## References

- [Competitive Intelligence Report](./competitive_intelligence_report.md) — Market analysis foundation
- [ADR-009](../.agent/decisions/009-feature-removals-q1-2026.md) — Feature removal decisions
- [Future Features](./future_features.md) — Deferred Flex Premium enhancements
- [Product Context](../.agent/product.md) — Vision, identity, core promises
