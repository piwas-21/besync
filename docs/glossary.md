# BeSync Official Terminology Glossary

> **Version**: 1.0  
> **Last Updated**: January 13, 2026  
> **Purpose**: Standardize terminology across all BeSync documentation and code

---

## Purpose

This glossary establishes **official terminology** for BeSync to ensure consistency across all documentation, code, and marketing materials. Use these terms when writing documentation, code comments, and user-facing content.

---

## Feature Names

| Official Term       | Description                                                       | ❌ Deprecated Terms                      |
| ------------------- | ----------------------------------------------------------------- | ---------------------------------------- |
| **Flex Premium**    | The revolutionary subscription model with pause/freeze capability | "Premium Freeze" (use as subtitle only)  |
| **The Focus Pulse** | Mutual attention indicator with Gold Mode                         | "Transparency Engine", "Focus Resonance" |
| **TripSync**        | Travel-based matching feature                                     | "Travel Mode", "Passport"                |
| **The Vault**       | Private dealbreaker storage                                       | "Dealbreaker System"                     |
| **Soul ID**         | Zero-Knowledge Proof identity verification                        | "ZKP Verification"                       |
| **Gold Mode**       | Visual state when both users are mutually focused                 | "Mutual Resonance"                       |

---

## Score Systems

| Official Term   | Description                            | Context                                  |
| --------------- | -------------------------------------- | ---------------------------------------- |
| **Karma Score** | Behavioral reputation score (0.0-10.0) | Internal matching algorithm, Neo4j graph |
| **Trust Score** | User-facing reliability indicator      | Profile badges, UI display               |
| **RAR Score**   | Relative Attention Ratio (0.0-1.0)     | Focus Pulse algorithm only               |

> [!NOTE]
> **Karma Score** and **Trust Score** are related but distinct:
>
> - **Karma Score**: Internal, algorithm-facing, affects match priority
> - **Trust Score**: External, user-facing, displayed as badges and percentages
>
> Think of Karma as the engine, Trust as the dashboard display.

---

## Core Philosophy Terms

| Official Term                  | Description                                       | Usage                           |
| ------------------------------ | ------------------------------------------------- | ------------------------------- |
| **Anti-Dopamine Engineering**  | Design philosophy avoiding addictive patterns     | Brand messaging, feature design |
| **Synchronization > Matching** | Finding compatible life rhythms, not just swiping | BeSync philosophy               |
| **Bio-Mimicry UI**             | UI inspired by natural/biological metaphors       | Design system                   |
| **Trust-Grade AI Platform**    | Binding identity of the AI development system     | `.agent/` documentation         |

---

## Subscription Terms

| Official Term      | Description                                     | ❌ Deprecated                      |
| ------------------ | ----------------------------------------------- | ---------------------------------- |
| **Flex Premium**   | Full subscription system with freeze capability | "Premium Freeze" (as primary name) |
| **Freeze**         | Pausing premium subscription (verb)             | "Pause" is acceptable alternative  |
| **Unfreeze**       | Resuming premium subscription (verb)            | "Resume" is acceptable alternative |
| **Freeze Window**  | Time period to use purchased premium days       | —                                  |
| **Freeze Tokens**  | Earned extra freezes through engagement         | "Pause Tokens"                     |
| **Rollover Bonus** | Extra days earned for early renewal             | —                                  |
| **Grace Period**   | Extra time before final expiry                  | —                                  |

---

## Technical Terms

| Official Term          | Description                              | Context            |
| ---------------------- | ---------------------------------------- | ------------------ |
| **Slot System**        | 5-conversation limit for focused dating  | Chat architecture  |
| **Digital Entropy**    | Messages fading after 24h inactivity     | Chat feature       |
| **Serendipity Engine** | Location-based "crossed paths" matching  | Matching algorithm |
| **Curated Picks**      | AI Concierge daily match suggestions     | Premium feature    |
| **Sensory Profile**    | Voice note + live photo for authenticity | Profile feature    |

---

## Dating Modes

| Official Term     | Description                       |
| ----------------- | --------------------------------- |
| **Social Mode**   | Casual connections and networking |
| **Dating Mode**   | Romantic relationship seeking     |
| **Marriage Mode** | Long-term commitment focused      |

---

## Brand Terms

| Official Term       | Description                               |
| ------------------- | ----------------------------------------- |
| **BeSync**          | Application name ("Be in Sync")           |
| **besync.app**      | Product domain (lowercase)                |
| **besync.club**     | Community domain (lowercase)              |
| **3 Core Promises** | No Ads, Opt-In Auto-Renewal, Flex Premium |

---

## Usage Guidelines

### In Code

```typescript
// ✅ Correct
const flexPremiumStatus = user.subscription.status;
const focusPulseScore = calculateRAR(user, match);

// ❌ Incorrect
const premiumFreezeStatus = user.subscription.status;
const transparencyScore = calculateRAR(user, match);
```

### In Documentation

```markdown
✅ "Flex Premium allows users to freeze their subscription..."
❌ "Premium Freeze allows users to pause their subscription..."

✅ "The Focus Pulse shows mutual attention..."
❌ "The Transparency Engine shows mutual attention..."
```

### In Marketing

- Use **Flex Premium** in headlines
- Use "Premium that waits for you" as tagline
- **The Focus Pulse** for feature-specific marketing

---

## Version History

| Date       | Changes                                            |
| ---------- | -------------------------------------------------- |
| 2026-01-13 | Initial glossary created with official terminology |

---

> **Enforcement**: This glossary should be referenced when writing new documentation or refactoring existing content. The `.agent/rules.md` references this document for terminology validation.
