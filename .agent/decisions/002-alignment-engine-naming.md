# ADR-002: AI Service → Alignment Engine Naming

**Status**: Accepted  
**Date**: 2026-01-10  
**Deciders**: Emre Dursun (Founder), AI Agent

---

## Context

During the BeSync brand migration (ADR-001), we needed to rename the AI/ML service component. The original naming was:

- Service Name: "TrueMatch AI Service"
- Description: "AI Wingman / Concierge service for matching"

This naming was inconsistent with the new BeSync philosophy and terminology.

---

## Decision

Rename the AI service to **BeSync Alignment Engine** with the following rationale:

### New Identity
- **Service Name**: BeSync Alignment Engine
- **Description**: "High-Frequency Alignment Engine for intelligent social synchronization"
- **Modules**: alignment, sync, moderation (was: concierge, matching, moderation)

### Philosophy Alignment
- "Alignment" = finding compatibility through shared values
- "Engine" = high-performance, precision engineering
- "High-Frequency" = responsive, real-time, quality-focused

---

## Consequences

### Positive
- ✅ Consistent with BeSync terminology
- ✅ "Alignment" emphasizes value-matching over appearance
- ✅ Professional, technical naming
- ✅ Differentiates from generic "AI Service"

### Negative
- ⚠️ Required updates to 7 files in ai-service/

### Neutral
- Internal module structure unchanged
- API endpoints will be designed with new naming

---

## Implementation

Files modified:
- `services/ai-service/src/main.py`
- `services/ai-service/Dockerfile`
- `services/ai-service/requirements.txt`

Commit: `3e521d1`

---

## Related

- [ADR-001: BeSync Branding](./001-besync-branding.md)
- Session #5 log in PROGRESS.md
