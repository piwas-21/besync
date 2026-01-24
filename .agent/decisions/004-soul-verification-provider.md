# ADR-004: Soul Verification Provider Selection

**Status**: Accepted  
**Date**: 2026-01-24  
**Decision Makers**: Emre Dursun (Founder), Trust-Grade AI Orchestrator

---

## Context

BeSync requires photo verification ("Soul Verification") to increase user trust and combat fake profiles. This aligns with Sprint 2: Trust & Safety features.

## Decision Drivers

1. **Cost efficiency** for MVP stage
2. **GDPR compliance** (EU user base)
3. **Implementation speed**
4. **Scalability path** for future growth

## Options Considered

### Option A: AWS Rekognition ✅ (Selected for Phase 1)

| Factor             | Value                  |
| ------------------ | ---------------------- |
| Cost               | $0.001/image           |
| Face Comparison    | ✅ CompareFaces API    |
| Liveness Detection | ⚠️ Basic               |
| GDPR               | ✅ EU-Frankfurt region |
| Implementation     | ~1 day                 |

### Option B: Yoti (Planned for Phase 2/3)

| Factor                  | Value                      |
| ----------------------- | -------------------------- |
| Cost                    | ~$0.50-0.70/check          |
| Face Comparison         | ✅ MyFace Technology       |
| Liveness Detection      | ✅ Advanced (97% accuracy) |
| ID Verification         | ✅ Integrated              |
| Deepfake Detection      | ✅ Built-in                |
| Dating App Track Record | ✅ Muzz, DateID            |

## Decision

**Phase 1 (MVP)**: AWS Rekognition

- Implemented January 2026
- 9/9 TDD tests passing
- Badge: 🔮 Soul Verified

**Phase 2 (Scale)**: Evaluate Yoti

- Trigger: User base > 50K or premium tier demand
- Timeline: Q3 2026
- Use case: Edge cases, manual review queue

**Phase 3 (Premium)**: Yoti for Premium Tier

- Badge: 💎 Soul Verified + (with ID verification)
- Revenue model: Premium subscription feature

## Consequences

### Positive

- 500x cost savings vs Yoti for MVP
- Fast implementation (completed in 1 session)
- Clear upgrade path when scale demands

### Negative

- Basic liveness detection in Phase 1
- No ID verification until Phase 3

### Mitigations

- Phase 1 sufficient for MVP trust building
- Manual review queue for edge cases
- Clear roadmap for premium verification

---

## Implementation Status

| Component                         | Status         |
| --------------------------------- | -------------- |
| `soul-verification.service.ts`    | ✅ Implemented |
| `soul-verification.controller.ts` | ✅ Implemented |
| `soul-verification.dto.ts`        | ✅ Implemented |
| TDD Tests                         | ✅ 9/9 passing |
| Identity Module Registration      | ✅ Complete    |

---

## References

- [AWS Rekognition Pricing](https://aws.amazon.com/rekognition/pricing/)
- [Yoti Business Solutions](https://www.yoti.com/business/)
- Competitive Research: Tinder Face Check, Bumble AI+Human, Hinge Liveness, Muzz Yoti
