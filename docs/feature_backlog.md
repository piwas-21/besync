# BeSync — Feature Backlog

> **Last Updated**: February 10, 2026  
> **Purpose**: Central repository for ALL feature ideas — evaluated before implementation  
> **Rule**: ALL new ideas go here FIRST, never directly into code!

---

## 📋 Evaluation Criteria

### The 3-Question Test (Prioritization)

Before any feature is promoted to "Planned", it must pass this test:

| Question         | Criteria                                     |
| ---------------- | -------------------------------------------- |
| 1. **Trust?**    | Does it increase user TRUST in the platform? |
| 2. **Matching?** | Does it improve MATCHING quality or success? |
| 3. **Friction?** | Does it reduce FRICTION in the user journey? |

**Scoring**: 3/3 = HIGH priority | 2/3 = MEDIUM priority | 1/3 = Review needed | 0/3 = Reject

### Meta-Directive G: Feature Maturity Gate (Sprint Readiness)

Before any feature enters the **sprint backlog**, it must pass the Maturity Gate:

| Criteria               | Requirement                                                    |
| ---------------------- | -------------------------------------------------------------- |
| **Problem Definition** | Clear articulation of user pain point or business need         |
| **Value Proposition**  | Explicit explanation of how this feature differentiates BeSync |
| **Technical Spec**     | Architecture, data models, API contracts defined               |
| **Success Metrics**    | Measurable KPIs or acceptance criteria                         |
| **Edge Cases & Risks** | Identified failure modes and mitigation strategies             |
| **Privacy & Security** | Assessment of data handling, consent requirements              |

**Gate Status Legend**:

| Icon | Status  | Meaning                                      |
| :--: | :------ | :------------------------------------------- |
|  ✅  | Passed  | All 6 criteria met — sprint ready            |
|  🟡  | Partial | 3-5 criteria — needs targeted brainstorm     |
|  🔴  | Failed  | 0-2 criteria — needs full brainstorm session |
|  🔗  | Merged  | Consolidated into parent umbrella feature    |
|  ➖  | N/A     | Core principle, not implementable feature    |

---

## 🚨 Production Readiness Requirements

> **CRITICAL**: These requirements MUST be met before production deployment.

### Test Coverage Targets

| Metric         | Current | Target | Status     |
| -------------- | ------- | ------ | ---------- |
| **Statements** | 40.9%   | ≥80%   | 🔴 BLOCKED |
| **Branches**   | 46.3%   | ≥75%   | 🔴 BLOCKED |
| **Functions**  | 37.2%   | ≥80%   | 🔴 BLOCKED |
| **Lines**      | 42.0%   | ≥80%   | 🔴 BLOCKED |

### Coverage Improvement Plan

| Priority | Component            | Current | Work Needed                  |
| -------- | -------------------- | ------- | ---------------------------- |
| **P0**   | Controllers          | ~20%    | Add E2E tests with supertest |
| **P0**   | Gateways (WebSocket) | ~10%    | Add socket.io-client tests   |
| **P1**   | DTOs                 | ~30%    | Add validation tests         |
| **P1**   | Guards/Pipes         | ~40%    | Add unit tests               |
| **P2**   | Edge cases           | N/A     | Fuzz testing, error paths    |

### Pre-Production Sprint (Mandatory)

Before launch, a dedicated **"Quality Sprint"** must be scheduled:

- [ ] Achieve ≥80% line coverage
- [ ] All critical paths tested (auth, payment, verification)
- [ ] E2E tests for happy paths
- [ ] Load testing for 1000+ concurrent users
- [ ] Security audit (OWASP Top 10)
- [ ] GDPR compliance verification

---

## 🔴 MVP Features (Phase 1: Weeks 1-6)

| Feature                                  | Trust | Match | Friction | Score | Gate | Status         |
| ---------------------------------------- | ----- | ----- | -------- | ----- | :--: | -------------- |
| User Authentication (Email/Phone/Social) | ✅    | ❌    | ✅       | 2/3   |  ✅  | 🔄 Expanding   |
| Profile Creation & Management            | ❌    | ✅    | ✅       | 2/3   |  ✅  | ✅ Done        |
| Photo Upload & Gallery                   | ❌    | ✅    | ✅       | 2/3   |  🟡  | 📌 Planned     |
| Basic Matching (Alignment Engine)        | ❌    | ✅    | ✅       | 2/3   |  ✅  | ✅ Done        |
| Real-time Chat                           | ❌    | ✅    | ✅       | 2/3   |  ✅  | ✅ Done        |
| Push Notifications                       | ❌    | ❌    | ✅       | 1/3   |  ✅  | 📌 Sprint 5A.1 |
| Basic Search Filters                     | ❌    | ✅    | ✅       | 2/3   |  🔴  | 📌 MVP         |

---

## 🔵 Auth & Onboarding Transformation (Competitive Analysis Sprint)

> **Added**: February 7, 2026  
> **Source**: [Competitive Analysis](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/auth_flow_competitive_analysis.md) — Tinder, Bumble, Hinge, Happn, Muzz  
> **Status**: Approved for implementation — phased rollout

### Priority 1: Quick Wins (Current/Next Sprint)

| Feature                          | Trust | Match | Friction | Score | Gate | Sprint | Description                                              |
| -------------------------------- | ----- | ----- | -------- | ----- | :--: | :----: | -------------------------------------------------------- |
| **Welcome Screen**               | ✅    | ❌    | ✅       | 2/3   |  ✅  | S-NOW  | Brand-first entry point: tagline, mission, auth options  |
| **Progressive Profile Creation** | ❌    | ✅    | ✅       | 2/3   |  ✅  | S-NOW  | Single-question-per-screen guided flow                   |
| **Progress Indicators**          | ❌    | ❌    | ✅       | 1/3   |  ✅  | S-NOW  | Step counter during onboarding (reduces drop-off 15-20%) |
| **Microcopy Overhaul**           | ✅    | ❌    | ✅       | 2/3   |  ✅  | S-NOW  | Trust-building, privacy-transparent copy at each step    |

### Priority 2: Auth Expansion (Next Sprint)

| Feature                      | Trust | Match | Friction | Score | Gate | Sprint | Description                                    |
| ---------------------------- | ----- | ----- | -------- | ----- | :--: | :----: | ---------------------------------------------- |
| **Google Sign-In (OAuth)**   | ✅    | ❌    | ✅       | 2/3   |  🟡  |  S+1   | Fastest auth option, expected by 80%+ users    |
| **Apple Sign-In**            | ✅    | ❌    | ✅       | 2/3   |  🟡  |  S+1   | **Mandatory for iOS App Store** submission     |
| **Phone + OTP Primary Auth** | ✅    | ❌    | ✅       | 2/3   |  🟡  |  S+1   | Industry standard — all 5 competitors use this |

### Priority 3: Trust & Verification (Post-Launch)

| Feature                               | Trust | Match | Friction | Score | Gate | Sprint | Description                                             |
| ------------------------------------- | ----- | ----- | -------- | ----- | :--: | :----: | ------------------------------------------------------- |
| **Photo Verification (Selfie Match)** | ✅    | ✅    | ❌       | 2/3   |  ✅  |  S+2   | Backend exists — connect face scan to mobile            |
| **Email Verification Flow**           | ✅    | ❌    | ✅       | 2/3   |  ✅  |  S+2   | Account recovery, verification badge                    |
| **ID Verification (Badge)**           | ✅    | ✅    | ❌       | 2/3   |  🔴  |  S+3   | Premium trust signal — blue tick equivalent             |
| **Completion Celebration Screen**     | ❌    | ❌    | ✅       | 1/3   |  ✅  | S-NOW  | On-brand "Welcome to BeSync" with mission reinforcement |

### Success Metrics

| Metric                   | Target         | Industry Avg |
| ------------------------ | -------------- | ------------ |
| Sign-up completion rate  | >75%           | 60-70%       |
| Profile completion rate  | >65%           | 50-60%       |
| Time to first discovery  | <90s post-auth | 2-5 min      |
| Auth-to-profile drop-off | <15%           | 20-30%       |

---

## 🟡 Trust & Safety Features (Phase 2: Weeks 7-10)

| Feature                            | Trust | Match | Friction | Score | Gate | Status     |
| ---------------------------------- | ----- | ----- | -------- | ----- | :--: | ---------- |
| Phone Verification                 | ✅    | ❌    | ❌       | 1/3   |  ✅  | ✅ Done    |
| Photo Verification (Selfie Match)  | ✅    | ✅    | ❌       | 2/3   |  ✅  | ✅ Done    |
| Report & Block Users               | ✅    | ❌    | ✅       | 2/3   |  🟡  | 📌 Planned |
| AI Content Moderation              | ✅    | ❌    | ✅       | 2/3   |  ✅  | 📌 Planned |
| ID Verification ("Verified" Badge) | ✅    | ✅    | ❌       | 2/3   |  🟡  | 📌 Phase 3 |

---

## 🟢 Advanced Features (Phase 3: Weeks 11-16)

| Feature                       | Trust | Match | Friction | Score | Gate | Status         |
| ----------------------------- | ----- | ----- | -------- | ----- | :--: | -------------- |
| AI-Powered Matching Algorithm | ✅    | ✅    | ✅       | 3/3   |  ✅  | ✅ Done        |
| Video Profiles                | ✅    | ✅    | ✅       | 3/3   |  🔴  | 📌 Planned     |
| Voice Notes                   | ❌    | ✅    | ✅       | 2/3   |  ✅  | ✅ Done        |
| Video Calling                 | ✅    | ✅    | ✅       | 3/3   |  🟡  | 📌 Phase 6     |
| Location-Based Discovery      | ❌    | ✅    | ✅       | 2/3   |  🔴  | 📌 Planned     |
| Premium Subscription System   | ❌    | ❌    | ✅       | 1/3   |  ✅  | 📌 Sprint 5A.1 |

---

## 🎯 Competitive Gap Features (January 2026 Analysis)

> **Added**: January 23, 2026  
> **Source**: Dating App Feature Gap Analysis  
> **Status**: All approved for implementation

### Core Engagement Features

| Feature                       | Trust | Match | Friction | Score | Gate | Sprint | Description                       |
| ----------------------------- | ----- | ----- | -------- | ----- | :--: | :----: | --------------------------------- |
| **Sync Signal** ⭐            | ❌    | ✅    | ✅       | 2/3   |  🟡  |   S3   | Super Like equivalent, 1 FREE/day |
| **Sync Stories** (Prompts)    | ❌    | ✅    | ✅       | 2/3   |  🟡  |   S3   | 3 required profile prompts        |
| **First Sync** (Opening Move) | ❌    | ✅    | ✅       | 2/3   |  🟡  |   S4   | Pre-set first message templates   |
| **Daily Pulse**               | ❌    | ✅    | ✅       | 2/3   |  🟡  |   S4   | Daily question matching (24h)     |
| **Today's Sync** (Standouts)  | ❌    | ✅    | ✅       | 2/3   |  🟡  |   S5   | AI-curated daily picks (FREE!)    |
| **Rhythm Match** (Music)      | ❌    | ✅    | ❌       | 1/3   |  🟡  |   S5   | Spotify/Apple Music integration   |
| **Sync Dates**                | ❌    | ✅    | ✅       | 2/3   |  🔴  |  S6+   | AI date suggestions               |
| **Appreciation Notes**        | ✅    | ✅    | ✅       | 3/3   |  🟡  |  S6+   | Curated compliments system        |
| **Moments** (Stories)         | ❌    | ✅    | ✅       | 2/3   |  🔴  |  S6+   | 24h ephemeral content             |
| **Instagram Grid**            | ❌    | ✅    | ❌       | 1/3   |  🔴  |  S7+   | Curated IG photo import           |

### BeSync Competitive Advantages

| Feature      | Competitors               | BeSync Difference                              |
| ------------ | ------------------------- | ---------------------------------------------- |
| Sync Signal  | Premium only (Tinder: $5) | **1 FREE per day**                             |
| Today's Sync | Hinge: $3.99 per Rose     | **FREE for all users**                         |
| Rhythm Match | Tinder: Spotify only      | **Multi-platform** (Spotify + Apple + YouTube) |
| Daily Pulse  | Hinge Vibes               | **Aligned with Digital Entropy (24h)**         |

---

## ⭐ Revolutionary BeSync Features

### Core Differentiators (Unique to BeSync)

| #   | Feature                             | Trust | Match | Friction | Score | Gate | Status       | Notes                                         |
| --- | ----------------------------------- | ----- | ----- | -------- | ----- | :--: | ------------ | --------------------------------------------- |
| 1   | **Opt-In Auto-Renewal**             | ✅    | ❌    | ✅       | 2/3   |  ➖  | ✅ Confirmed | Core slogan: Default OFF, user choice         |
| 2   | **No Ads — Ever**                   | ✅    | ❌    | ✅       | 2/3   |  ➖  | ✅ Confirmed | Core slogan                                   |
| 3   | **Premium Freeze** ⭐               | ✅    | ❌    | ✅       | 2/3   |  ✅  | ✅ Confirmed | Revolutionary! See `premium_freeze_design.md` |
| 4   | **Personal Attraction Score**       | ✅    | ✅    | ❌       | 2/3   |  🔴  | 📌 Planned   | Needs algorithm definition                    |
| 5   | **Time Management Tracker**         | ❌    | ✅    | ✅       | 2/3   |  🔴  | 📌 Planned   | Technical spec missing                        |
| 6   | **Volunteer Support System**        | ✅    | ✅    | ❌       | 2/3   |  🔴  | 📌 Planned   | Safety/vetting concerns                       |
| 7   | **Low Profile Visibility Boost**    | ✅    | ✅    | ✅       | 3/3   |  🔴  | 📌 Planned   | Algorithm not defined                         |
| 8   | **Active User Highlighting** (FREE) | ❌    | ✅    | ✅       | 2/3   |  🔴  | 📌 Planned   | "Active" definition unclear                   |
| 9   | **Interactive Games**               | ❌    | ✅    | ✅       | 2/3   |  🔴  | 📌 Planned   | Which games? Integration?                     |
| 10  | **Mode Selection**                  | ✅    | ✅    | ✅       | 3/3   |  🟡  | 📌 Planned   | Schema exists, transition UX needed           |
| 11  | **72-Hour Auto-Queue Cleanup**      | ❌    | ✅    | ✅       | 2/3   |  🟡  | 📌 Planned   | Implemented concept, UX design needed         |
| 12  | ~~Chatbot Integration~~             | ❌    | ✅    | ✅       | 2/3   |  🔗  | 🔗 Merged    | → **AI Concierge** umbrella                   |
| 13  | **Streamlined Profile Creation**    | ❌    | ❌    | ✅       | 1/3   |  🔴  | ⏸️ Review    | Contradicts intentional friction?             |
| 14  | ~~Closeness Indicator~~             | ✅    | ✅    | ❌       | 2/3   |  🔗  | 🔗 Merged    | → **Focus Pulse** as "Emotional Proximity"    |
| 15  | **Universal Inclusivity**           | ✅    | ✅    | ✅       | 3/3   |  🔴  | 📌 Planned   | Philosophy, not implementable feature         |

---

## 🚀 Revolutionary Future Features

### ⭐ KILLER FEATURES (Top Priority)

| Feature                       | Trust | Match | Friction | Score | Gate | Status     | Description                               |
| ----------------------------- | ----- | ----- | -------- | ----- | :--: | ---------- | ----------------------------------------- |
| **The Focus Pulse** ⭐ KILLER | ✅    | ✅    | ✅       | 3/3   |  ✅  | 📌 Planned | Mutual attention indicator with Gold Mode |
| **SyncSpot** ⭐ KILLER        | ✅    | ✅    | ✅       | 3/3   |  ✅  | 📌 Planned | Spontaneous venue-based meetups (S6-S7)   |

> **Full Spec**: [feature_focus_pulse_design.md](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/feature_focus_pulse_design.md)

### High Priority (Phase 4+)

| Feature                        | Trust | Match | Friction | Score | Gate | Status     | Description                        |
| ------------------------------ | ----- | ----- | -------- | ----- | :--: | ---------- | ---------------------------------- |
| **TripSync Travel Mode** ✈️    | ✅    | ✅    | ✅       | 3/3   |  ✅  | 📌 Planned | See `feature_tripsync_design.md`   |
| **Video Speed Dating**         | ✅    | ✅    | ✅       | 3/3   |  🟡  | 📌 Planned | WebRTC spec needed                 |
| **Date Safety Buddy**          | ✅    | ❌    | ✅       | 2/3   |  🔴  | 📌 Planned | Privacy implications               |
| **Verified Reviews**           | ✅    | ✅    | ❌       | 2/3   |  🔴  | 📌 Planned | Abuse potential, moderation needed |
| **AI Conversation Starters**   | ❌    | ✅    | ✅       | 2/3   |  🟡  | 📌 Planned | Covered in `ai_integration.md`     |
| **Match Chemistry Prediction** | ✅    | ✅    | ✅       | 3/3   |  🟡  | 📌 Planned | ML model spec needed               |
| **Real Date Planning**         | ❌    | ✅    | ✅       | 2/3   |  🔴  | 💡 Concept | Venue API integration complex      |

### TripSync Sub-Features

| Feature                           | Trust | Match | Friction | Score | Status     | Description                         |
| --------------------------------- | ----- | ----- | -------- | ----- | ---------- | ----------------------------------- |
| **Trip Planner**                  | ❌    | ✅    | ✅       | 2/3   | 📌 Planned | Plan trips up to 6 months ahead     |
| **Traveler-to-Traveler Matching** | ✅    | ✅    | ✅       | 3/3   | 📌 Planned | Match with overlapping travel dates |
| **Local Guide Program**           | ✅    | ✅    | ✅       | 3/3   | 📌 Planned | Locals volunteer to show visitors   |
| **Trip Groups**                   | ✅    | ✅    | ✅       | 3/3   | 💡 Concept | Create/join group adventures        |
| **Same Flight Matching**          | ✅    | ✅    | ✅       | 3/3   | 💡 Concept | Match people on your flight         |
| **Last Minute Mode**              | ❌    | ✅    | ✅       | 2/3   | 💡 Concept | "I'm here now!" matching            |

### Medium Priority

| Feature                      | Trust | Match | Friction | Score | Status     | Description                |
| ---------------------------- | ----- | ----- | -------- | ----- | ---------- | -------------------------- |
| ~~Anti-Ghosting System~~     | ✅    | ❌    | ✅       | 2/3   | 🔗 Merged  | → **Ghost-Free Guarantee** |
| **Mutual Friends Indicator** | ✅    | ✅    | ❌       | 2/3   | 💡 Concept | Social graph trust         |
| ~~Voice Profile Bio~~        | ❌    | ✅    | ✅       | 2/3   | 🔗 Merged  | → **Sensory Profile**      |
| **Compatibility Quiz**       | ❌    | ✅    | ❌       | 1/3   | 💡 Concept | Personality matching       |
| **Premium Gifting**          | ❌    | ❌    | ✅       | 1/3   | 💡 Concept | Gift premium to friends    |

### Nice to Have

| Feature                   | Trust | Match | Friction | Score | Status  | Description          |
| ------------------------- | ----- | ----- | -------- | ----- | ------- | -------------------- |
| **Spotify Integration**   | ❌    | ✅    | ❌       | 1/3   | 💡 Idea | Music taste matching |
| **Instagram Integration** | ❌    | ✅    | ❌       | 1/3   | 💡 Idea | Photo gallery sync   |
| **Event Discovery**       | ❌    | ✅    | ✅       | 2/3   | 💡 Idea | Local singles events |
| **Group Dating Mode**     | ❌    | ✅    | ✅       | 2/3   | 💡 Idea | Double dates         |

---

## 🆕 Newly Scored Features (January 2026 Review)

> **Review Date**: January 13, 2026  
> **Features Scored**: 28 → 23 product features + 5 non-product items  
> **Scoring Method**: 3-Question Test (Trust, Match, Friction)

### ⭐ Killer Features (3/3 Score) — Immediate Priority

| Feature                       | Trust | Match | Friction | Score | Gate | Status     | Description                                       |
| ----------------------------- | ----- | ----- | -------- | ----- | :--: | ---------- | ------------------------------------------------- |
| **Sync Mode** ⭐              | ✅    | ✅    | ✅       | 3/3   |  🟡  | 📌 Planned | Real-time shared activity architecture needed     |
| **The Vault**                 | ✅    | ✅    | ✅       | 3/3   |  ✅  | ✅ Done    | Backend + Mobile UI (AES-256-GCM, sliders, chips) |
| **Slot System** (5 Max Chats) | ✅    | ✅    | ✅       | 3/3   |  ✅  | ✅ Done    | Implemented in chat foundation                    |
| **Serendipity Engine**        | ✅    | ✅    | ✅       | 3/3   |  ✅  | 📌 Planned | See `feature-encyclopedia.md#2.2`                 |
| **Photo Privacy Control**     | ✅    | ✅    | ✅       | 3/3   |  🟡  | 📌 Planned | Blur algorithm, reveal logic needed               |

### 🟢 High Priority (2/3 Score) — Phase 3-4

| Feature                               | Trust | Match | Friction | Score | Gate | Status     | Description                                  |
| ------------------------------------- | ----- | ----- | -------- | ----- | :--: | ---------- | -------------------------------------------- |
| ~~Resonance Score~~                   | ✅    | ✅    | ❌       | 2/3   |  🔗  | 🔗 Merged  | → **Focus Pulse** RAR enhancement            |
| ~~Connection Health Dashboard~~       | ✅    | ✅    | ❌       | 2/3   |  🔗  | 🔗 Merged  | → **Focus Pulse** (Premium)                  |
| **Ghost-Free Guarantee** ⭐ UMBRELLA  | ✅    | ❌    | ✅       | 2/3   |  ✅  | 📌 Planned | See `feature_ghost_free_guarantee_design.md` |
| **Intentional Friction Points**       | ✅    | ❌    | ✅       | 2/3   |  🟡  | 📌 Planned | Implementation points defined                |
| **Message Entropy** (Digital Entropy) | ✅    | ❌    | ✅       | 2/3   |  ✅  | ✅ Done    | Implemented in ChatService (24h expiry)      |
| **Blind Voice Lounge**                | ✅    | ✅    | ❌       | 2/3   |  ✅  | 📌 Planned | See `feature-encyclopedia.md#3.3`            |
| **Gentleman/Lady Badges**             | ✅    | ✅    | ❌       | 2/3   |  ✅  | 📌 Planned | See `feature-encyclopedia.md#4.1`            |
| ~~Silence Penalty~~                   | ✅    | ❌    | ✅       | 2/3   |  🔗  | 🔗 Merged  | → **Ghost-Free Guarantee** mechanic          |
| **Guardian Mode**                     | ✅    | ❌    | ✅       | 2/3   |  🟡  | 📌 Planned | Weekly summary generation needed             |
| **Screenshot Prevention**             | ✅    | ❌    | ✅       | 2/3   |  🟡  | 📌 Planned | Platform API constraints documented          |
| **Values & Lifestyle Filters**        | ✅    | ✅    | ❌       | 2/3   |  🟡  | 📌 Planned | Data model, weighting needed                 |
| **Fading Connections** (Visual)       | ❌    | ✅    | ✅       | 2/3   |  🟡  | 📌 Planned | Animation spec, accessibility                |
| ~~Conversation CPR~~                  | ❌    | ✅    | ✅       | 2/3   |  🔗  | 🔗 Merged  | → **AI Concierge** Revival module            |
| **Edge AI (On-Device)**               | ✅    | ❌    | ✅       | 2/3   |  🔴  | 💡 Concept | Device compatibility, models                 |
| **Couple Mode** (Sunset Feature)      | ❌    | ✅    | ✅       | 2/3   |  ✅  | 💡 Concept | See `feature-encyclopedia.md#5.1`            |

### 🟡 Review Needed (1/3 Score) — Deferred

| Feature                          | Trust | Match | Friction | Score | Status      | Concern                               |
| -------------------------------- | ----- | ----- | -------- | ----- | ----------- | ------------------------------------- |
| **Attachment Theory Algorithm**  | ❌    | ✅    | ❌       | 1/3   | ⏸️ Deferred | Complex psychology; accuracy concerns |
| **Voice Frequency Personality**  | ❌    | ✅    | ❌       | 1/3   | ⏸️ Deferred | Voice analysis may feel intrusive     |
| **Jungian Shadow Self Analysis** | ✅    | ❌    | ❌       | 1/3   | ⏸️ Deferred | Therapy-adjacent; too complex         |
| **Pay-to-Donate**                | ✅    | ❌    | ❌       | 1/3   | ⏸️ Deferred | Nice-to-have; limited dating value    |

### 📋 Non-Product Items (Moved)

| Item                              | Category        | Destination                   |
| --------------------------------- | --------------- | ----------------------------- |
| **Waitlist/Invite-Only Launch**   | Growth Strategy | → `seo_prelaunch_strategy.md` |
| **City-by-City Rollout**          | Launch Strategy | → `seo_prelaunch_strategy.md` |
| **Ghosting Museum Campaign**      | Viral Marketing | → `seo_prelaunch_strategy.md` |
| **Karma Unpurchasable Principle** | Core Philosophy | → `rules.md` (already exists) |

---

## ❌ Rejected Features

| Feature                           | Reason for Rejection                                   | Date       |
| --------------------------------- | ------------------------------------------------------ | ---------- |
| **Blur-to-Reveal** (Bulanık Foto) | Gamification: dopamine loop via "unlock with messages" | 2026-01-10 |
| **Live Quiz Düellosu**            | Gamification: competition and instant rewards          | 2026-01-10 |

---

## 📊 Feature Priority Summary

### By Phase

| Priority                    | Count  | Phase                |
| --------------------------- | ------ | -------------------- |
| 🔴 MVP                      | 7      | Phase 1              |
| 🔵 Auth & Onboarding        | 11     | Cross-Phase (CA)     |
| 🟡 Trust & Safety           | 5      | Phase 2              |
| 🟢 Advanced                 | 6      | Phase 3              |
| ⭐ Revolutionary            | 15     | Built-in             |
| 🚀 Future (High Priority)   | 5      | Phase 4 (Killer 3/3) |
| 🚀 Future (Medium Priority) | 15     | Phase 4-5 (2/3)      |
| ⏸️ Deferred                 | 4      | Review Later         |
| **Total Planned**           | **68** | -                    |

### By Gate Status (Meta-Directive G)

| Gate | Count | Sprint Ready?                          |
| :--: | :---: | :------------------------------------- |
|  ✅  |  15   | Yes - Ready for implementation         |
|  🟡  |  14   | Needs targeted brainstorm (30 min)     |
|  🔴  |  14   | Needs full brainstorm session (60 min) |
|  🔗  |   8   | Consolidated into umbrella feature     |
|  ➖  |   2   | Core principles (not implementable)    |
|  ⏸️  |   4   | Deferred (low priority)                |

---

## Version History

| Date       | Changes                                                                                                                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-01-03 | Initial document created with 44+ features                                                                                                                                              |
| 2026-01-03 | Added Premium Freeze as revolutionary feature                                                                                                                                           |
| 2026-01-03 | Added TripSync travel mode with 6 sub-features                                                                                                                                          |
| 2026-01-08 | Added **The Focus Pulse** as Killer Feature ⭐                                                                                                                                          |
| 2026-01-10 | Added 4 AI brainstormed features: Resonance Score, Intentional Friction, Connection Health, Ghost-Free Guarantee                                                                        |
| 2026-01-10 | Master List analysis: +5 features (The Vault, Slot System, Fading Connections, Conversation CPR, Karma Unpurchasable), +2 rejected                                                      |
| 2026-01-10 | Strategic Vision: +6 features (Attachment Theory, Voice Frequency, Waitlist Launch, City-by-City, Ghosting Museum, Edge AI)                                                             |
| 2026-01-10 | Anthropology Session: +8 features (Shadow Self, Serendipity Engine, Message Entropy, Blind Voice Lounge, Badges, Silence Penalty, Pay-to-Donate, Couple Mode)                           |
| 2026-01-10 | Market Research: +1 feature (Sync Mode ⭐) - brand-aligned real-time shared activity experience                                                                                         |
| 2026-01-10 | Muzz Research: +4 features (Guardian Mode, Photo Privacy Control, Screenshot Prevention, Values Filters)                                                                                |
| 2026-01-13 | **SCORED 28 features** using 3-Question Test: 5 Killer (3/3), 15 High Priority (2/3), 4 Deferred (1/3), 4 moved to non-product                                                          |
| 2026-01-22 | **META-DIRECTIVE G INTEGRATION**: Added Gate column to all tables, created feature request template, marked 14 features as gate-passed, 18 partial, 21 failed                           |
| 2026-01-22 | **FEATURE CONSOLIDATION**: Merged 8 overlapping features into 4 umbrella features (Focus Pulse, Ghost-Free Guarantee, AI Concierge, Sensory Profile)                                    |
| 2026-02-07 | **PROFILE COMPLETION**: Mobile UI connected to backend API (create/edit/view). Fixed pre-existing JWT bug (`req.user.sub` vs `req.user.id`). The Vault → ✅ Done                        |
| 2026-02-07 | Commit `1ede2b4`: 8 files changed (2 new, 6 modified), 114/114 backend tests, browser E2E verified                                                                                      |
| 2026-02-07 | **AUTH COMPETITIVE ANALYSIS**: Analyzed 5 competitors (Tinder, Bumble, Hinge, Happn, Muzz). Added 11 backlog items across 3 priority tiers. Auth status → 🔄 Expanding                  |
| 2026-02-10 | **F1 DONE**: Rich Profile Prompts (3 slots). **F2 DONE**: Sync Mode Badge (6 intentions). **F3 DONE**: Voice Prompts (schema, backend, mobile). All TypeScript + 209/209 tests passing. |
| 2026-02-10 | **SPRINT 5A.1 PLANNED**: Push Notifications (Expo Push API) + Stripe Premium (checkout, webhooks, Flex Premium freeze). See [sprint plan](./sprints/sprint-5a1-push-stripe.md).         |

---

## 📝 New Feature Request Template

When adding a new feature, fill out this template:

```markdown
### [Feature Name]

**3-Question Score**: \_/3 (Trust: ✅/❌, Match: ✅/❌, Friction: ✅/❌)

**Problem Definition**: What user pain point does this solve?

**Value Proposition**: How does this differentiate BeSync?

**Technical Overview**:

- Data models required
- API endpoints
- Integration points

**Success Metrics**: How do we measure success?

**Edge Cases & Risks**: What could go wrong?

**Privacy & Security**: Any GDPR/consent implications?

**References**: Links to specs, competitor examples, research
```

---

> **Rule 1**: Before coding ANY new feature, it MUST be in this backlog with a score of 2/3 or higher!  
> **Rule 2**: Before entering SPRINT BACKLOG, feature MUST have Gate status ✅ (Meta-Directive G)!
