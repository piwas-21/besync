# BeSync — Future Features Backlog

> **Purpose**: Post-launch feature enhancements archived for future implementation  
> **Created**: February 10, 2026  
> **Status**: 🗄️ Archived — implement after product-market fit

---

## 1. Flex Premium Advanced Tier System

**Context**: The original `premium_freeze_design.md` contains a comprehensive 5-tier freeze system. For MVP, we ship a single "pause/resume" mechanism. These enhancements should be added incrementally after launch.

### 1.1 Multi-Tier Packages

| Package   | Premium Days | Freeze Window | Max Freezes | Grace Period |
| :-------- | :----------- | :------------ | :---------- | :----------- |
| Weekly    | 7 days       | 30 days       | 3           | 7 days       |
| Monthly   | 30 days      | 90 days       | 5           | 14 days      |
| Quarterly | 90 days      | 180 days      | 8           | 30 days      |
| 6-Month   | 180 days     | 270 days      | 10          | 45 days      |
| Yearly    | 365 days     | 365 days      | 12          | 60 days      |

**Priority**: HIGH — implement as first post-launch monetization expansion  
**Prerequisite**: MVP Flex Premium working + Stripe integration complete  
**Reference**: [premium_freeze_design.md](./premium_freeze_design.md) §Package Structure

### 1.2 Freeze Token System

Users earn extra freezes through engagement:

| Action                    | Tokens | Converts To      |
| :------------------------ | :----- | :--------------- |
| Complete profile (100%)   | +1     | +1 extra freeze  |
| Verify photo              | +1     | +1 extra freeze  |
| Verify phone              | +1     | +1 extra freeze  |
| First successful match    | +1     | +1 extra freeze  |
| Refer a friend (signs up) | +2     | +2 extra freezes |
| Leave app review          | +1     | +1 extra freeze  |
| 30 days active user       | +1     | +1 extra freeze  |

**Bonus caps per package**: Weekly +1, Monthly +2, Quarterly +3, 6-Month +3, Yearly +4

> [!WARNING]
> Freeze Tokens must be carefully evaluated against anti-dopamine principles. Token earning must feel like **natural rewards**, not gamification hooks. Consider renaming to "Trust Credits" to align with BeSync's philosophy.

**Priority**: MEDIUM — adds engagement loop but must not conflict with anti-dopamine  
**Reference**: [premium_freeze_design.md](./premium_freeze_design.md) §Freeze Tokens

### 1.3 Rollover Days (Loyalty Reward)

If user renews BEFORE freeze window expires:

- **10% bonus days** added to new package
- Monthly (30 days) → 30 + 3 = **33 days**
- Yearly (365 days) → 365 + 36 = **401 days**

**Priority**: MEDIUM — reduces churn, rewards loyalty  
**Reference**: [premium_freeze_design.md](./premium_freeze_design.md) §Rollover Days

### 1.4 Smart Freeze Suggestions (AI)

AI detects user inactivity (3+ days) and proactively suggests freezing to save remaining premium days.

**Priority**: LOW — requires AI inference pipeline, nice-to-have  
**Reference**: [premium_freeze_design.md](./premium_freeze_design.md) §Smart Freeze Suggestions

### 1.5 Freeze Calendar UI

Visual calendar showing:

- Days used (filled)
- Days remaining (empty)
- Freeze window deadline (marked)
- Projected end date

**Priority**: LOW — aesthetic enhancement, simple progress bar sufficient for MVP  
**Reference**: [premium_freeze_design.md](./premium_freeze_design.md) §Freeze Calendar

### 1.6 Advanced Notification System

| Trigger                        | Message                                   |
| :----------------------------- | :---------------------------------------- |
| Daily Reminder                 | "1 premium day used. 6 days left."        |
| Low Days Warning (2 left)      | "Only 2 premium days left!"               |
| Last Day Alert                 | "Last premium day! Make it count."        |
| Window Warning (7 days before) | "Your freeze window expires in 7 days"    |
| Window Final (1 day before)    | "Last chance! Premium expires tomorrow"   |
| Expiration                     | "Premium pack expired. Unused days lost." |

**Priority**: MEDIUM — MVP ships with basic freeze/unfreeze confirmation + last day alert only  
**Reference**: [premium_freeze_design.md](./premium_freeze_design.md) §Notification System

### 1.7 Extended Grace Periods

Package-specific grace periods (7-60 days) giving users extra time before final expiry.

**Priority**: LOW — single 7-day grace period sufficient for MVP  
**Reference**: [premium_freeze_design.md](./premium_freeze_design.md) §Grace Period

---

## 2. Feature Redesigns (Deferred from MVP)

These features were flagged in the Competitive Intelligence Report (Feb 9, 2026) for redesign. Original concepts were over-engineered or conflicted with anti-dopamine principles.

### 2.1 Loyalty & Reliability Signals

**Original**: Pie charts showing loyalty metrics (gamification, surveillance feel)  
**Redesign direction**: Subtle "Responsive" badge — indicates user replies to 70%+ of conversations within 24h. No charts, no numbers displayed to other users. Internal metric only.

**Priority**: MEDIUM — trust signal for matches  
**Implementation when**: After "We Met" feedback loop (F13) provides data

### 2.2 Equitable Exposure Algorithm

**Original**: "Low Profile Visibility Boost" — boosted profiles with low scores (problematic rating hierarchy)  
**Redesign direction**: Algorithm ensures diverse exposure without any scoring. Each user gets a baseline discovery impression count per day regardless of engagement metrics. No user ever knows their "score."

**Priority**: HIGH — fairness in discovery is a core trust principle  
**Implementation when**: After AI Match Quality (F6, Phase 6) is built

### 2.3 Time Tracker → Connection Depth Insights

**Original**: Clinical time tracking per match  
**Redesign direction**: Private personal insight — "Your deepest conversations this week" showing which matches had the most meaningful exchanges (message length, response time, mutual engagement). Never shown to matches, only to the user themselves as self-reflection.

**Priority**: LOW — self-awareness tool, not critical for launch  
**Implementation when**: After Soul ID (F19, Phase 7) provides personality context

---

## Implementation Order Recommendation

After BeSync achieves product-market fit, implement in this order:

```
Post-Launch Sprint 1: Monetization Expansion
├── 1.1 Multi-Tier Packages (HIGH)
├── 1.6 Advanced Notifications (MEDIUM)
└── 2.2 Equitable Exposure Algorithm (HIGH)

Post-Launch Sprint 2: Engagement & Loyalty
├── 1.3 Rollover Days (MEDIUM)
├── 1.2 Freeze Token System (MEDIUM — careful anti-dopamine review)
└── 2.1 Loyalty & Reliability Signals (MEDIUM)

Post-Launch Sprint 3: Intelligence & Polish
├── 1.4 Smart Freeze Suggestions (LOW)
├── 1.5 Freeze Calendar UI (LOW)
├── 1.7 Extended Grace Periods (LOW)
└── 2.3 Connection Depth Insights (LOW)
```

---

> **Authoritative Reference**: [premium_freeze_design.md](./premium_freeze_design.md)  
> **Decision Record**: [ADR-009](../.agent/decisions/009-feature-removals-q1-2026.md)
