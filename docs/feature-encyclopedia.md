# BeSync Feature Encyclopedia

> **Version**: 1.1 (Umbrella Features Edition)  
> **Last Updated**: January 22, 2026

---

## Overview

This document contains the complete feature specifications for BeSync, organized by domain. Each feature includes its philosophy, technical requirements, and UX considerations.

---

# SECTION 1: ARCHITECTURE & SECURITY

## 1.1 Soul ID (Zero-Knowledge Biometric Passport)

### Philosophy

Traditional verification asks: "Send us your data." We ask: "Prove you're real without sending us anything."

### Description

Blockchain-based Zero-Knowledge Proof (ZKP) technology. The user's identity, age, and "realness" are verified **on-device**. The server only receives a cryptographic "True" token—never personal data.

### User Experience

- Users see "Verified by Blockchain" badge on verified profiles
- 100% catfish-free environment guarantee
- No bot accounts possible

### Technical Requirements

```
Phase 1 (MVP):
- On-device liveness detection
- Server receives only proof token
- SHA-256 hashed storage

Phase 2 (v1.5):
- ZKP for age verification
- Integration with ZK-SNARK library

Phase 3 (v2.0):
- Full ZKP identity layer
- Decentralized verification
```

### Database Schema

```prisma
model User {
  soulIdVerified Boolean
  soulIdToken    String?  // Cryptographic proof only
}

model SoulIdChallenge {
  id        String
  userId    String
  challenge String
  expiresAt DateTime
}
```

---

## 1.2 Referral Chain (Trust Network)

### Philosophy

Trust is not given, it's earned. New members must be vouched for or prove themselves worthy.

### Description

New users without a referral receive "Limited Access." Full access requires either:

1. A referral from an existing trusted member
2. Completing a waiting period + questionnaire
3. Passing an "interview" (AI-assisted chat evaluation)

### User Experience

- "Referred by @username" visible on profile
- Trust score inherits partially from referrer
- Referrers gain karma for quality referrals

### Technical Requirements

```prisma
model User {
  accessLevel    AccessLevel  // WAITLIST | LIMITED | FULL
  referralCode   String       @unique
  referredById   String?
  referredBy     User?        @relation("Referrals")
  referrals      User[]       @relation("Referrals")
}

model Referral {
  id           String
  referrerId   String
  refereeId    String
  status       ReferralStatus // PENDING | ACCEPTED | REVOKED
  createdAt    DateTime
}

enum AccessLevel {
  WAITLIST
  LIMITED
  FULL
}
```

---

## 1.3 The Vault 2.0 (Shadow Self Analysis)

### Philosophy

People know what they want. They don't always know what they _don't_ want—especially patterns that hurt them.

### Description

Jungian psychology-based filtering. Users enter not just dealbreakers, but their **fears and triggers** through specialized questionnaires. The algorithm filters out people who would trigger toxic patterns—even if the user finds them superficially attractive.

### User Experience

- Private "Shadow Self" questionnaire
- Never shown to matches
- Encrypted storage, user-deletable

### Technical Requirements

```prisma
model Vault {
  id                    String
  userId                String  @unique
  dealbreakersEncrypted String  // Basic dealbreakers
  shadowProfileEncrypted String? // Jungian shadow analysis
  triggersEncrypted      String? // Personal triggers
}
```

---

# SECTION 2: MATCHING MECHANICS

## 2.1 Sensory Profile (Neuro-Aesthetic Experience) ⭐ UMBRELLA

> **🔗 Umbrella Feature**: Consolidates Voice Profile Bio, Voice Notes  
> **Full Spec**: [feature_sensory_profile_design.md](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/design/feature_sensory_profile_design.md)  
> **Gate Status**: ✅ Passed

### Philosophy

Attraction is multisensory. Photos lie. Voices don't.

### Description

A multi-sensory profile where:

- **Voice Signature**: 5-second audio clip is the PRIMARY profile element
- **Music DNA**: Spotify/Apple Music integration analyzes not just genres, but listening times and emotional modes
- **Living Aura**: Mandatory 3-second micro-videos (like Live Photos) showing natural movement

### User Experience

- Hear voice before seeing face
- "You both listen to jazz in the mornings and techno at night"
- See someone's genuine smile, not a posed photo

### Technical Requirements

```prisma
model Profile {
  voiceNoteUrl     String?   // Primary 5s voice
  voiceSignature   String?   // Audio fingerprint
  musicDnaHash     String?   // Spotify analysis
  spotifyConnected Boolean   @default(false)
  livePhotoUrl     String?   // 3s micro-video
  sensoryPrimary   Boolean   @default(false) // Voice-first mode
}
```

### API Integrations

- Spotify Web API
- Apple Music API
- Audio analysis service

---

## 2.2 Serendipity Engine

### Philosophy

The best meetings are accidents. We engineer accidents.

### Description

Not location-based, but **routine-based** matching. Analyzes anonymized GPS patterns to find people whose life rhythms align—not their current locations.

### User Experience

> "You both get coffee in Kadıköy on Tuesday mornings but have never met. Maybe this Tuesday?"

### Technical Requirements

```prisma
model Profile {
  routinePatterns  String?  // Encrypted JSON
  routineHash      String?  // For matching (no raw GPS)
}

// Neo4j Cypher for routine matching
MATCH (me:User), (other:User)
WHERE me.routineHash = other.routineHash
RETURN other
```

---

## 2.3 Curated Picks (Anti-Dopamine Protocol)

### Philosophy

Scarcity creates value. Infinite choice creates paralysis.

### Description

Users receive only 3-5 high-quality matches per day. When depleted, the app displays: "See you tomorrow. Go live your life now." and becomes temporarily inaccessible.

### User Experience

- Morning notification: "3 new people to meet today"
- Each profile feels precious
- No "one more swipe" addiction loop

### Technical Requirements

```prisma
model DailyPicks {
  id           String   @id
  userId       String   @unique
  date         DateTime @db.Date
  totalPicks   Int      @default(5)
  remaining    Int      @default(5)
  shownUserIds Json     // Array of shown user IDs
  resetAt      DateTime
}
```

---

# SECTION 3: COMMUNICATION

## 3.1 AI Concierge

### Philosophy

A good friend doesn't just give advice—they take action.

### Description

Proactive AI assistant that:

- Accesses both users' calendars (with permission)
- Suggests dates when both are free
- Makes restaurant reservations directly
- Intervenes when conversations stall

### User Experience

> "I see you're both free Thursday evening and love Italian food. Want me to book a table at Luigi's for 8 PM?"

### Technical Requirements

- Google Calendar API integration
- OpenTable / Resy API integration
- NLP for conversation analysis
- Gemini Pro for suggestions

---

## 3.2 Digital Entropy (Message Decay) + Ghost-Free Guarantee ⭐ UMBRELLA

> **🔗 Related Umbrella Feature**: Ghost-Free Guarantee  
> **Full Spec**: [feature_ghost_free_guarantee_design.md](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/design/feature_ghost_free_guarantee_design.md)  
> **Consolidates**: Anti-Ghosting System, Silence Penalty  
> **Gate Status**: ✅ Passed

### Philosophy

Now or never. Procrastination kills connections.

### Description

Messages that go unanswered for 24 hours begin to visually "decay"—letters fade and disappear. This eliminates "I'll reply later" behavior.

### User Experience

- Messages start fading at 24h
- Fully gone by 48h
- Forces present-moment engagement

### Technical Requirements

```prisma
model Message {
  expiresAt DateTime  // 24h from creation
  fadedAt   DateTime? // When decay began
  isRead    Boolean
}
```

---

## 3.3 Blind Voice Lounge

### Philosophy

Voice reveals what photos hide.

### Description

Clubhouse-style but 1-on-1. Users enter "Live Mode" and are matched with someone compatible who's also online. 5 minutes of voice-only conversation. If both say "Continue," profiles are revealed.

### User Experience

- "Someone wants to talk. Accept?"
- 5-minute timer visible
- Mutual reveal or graceful exit

### Technical Requirements

```prisma
model VoiceSession {
  id         String
  user1Id    String
  user2Id    String
  status     VoiceSessionStatus // WAITING | ACTIVE | REVEAL | ENDED
  startedAt  DateTime
  revealedAt DateTime?
  duration   Int       // seconds
}

enum VoiceSessionStatus {
  WAITING
  ACTIVE
  REVEAL_PENDING
  REVEALED
  ENDED
}
```

---

# SECTION 4: BEHAVIORAL ECONOMICS

## 4.1 Reputation Protocol (Gentleman/Lady Badge)

### Philosophy

Kindness should be visible and rewarded.

### Description

Post-date feedback includes not just ratings, but **badges**: "Great Listener," "Punctual," "Trustworthy." Ghosting or rude behavior results in a temporary "Silence" penalty visible to others.

### User Experience

- Badges visible on profile
- "This user hasn't been responding lately. Proceed with caution."
- Positive badges boost visibility

### Technical Requirements

```prisma
model Profile {
  karmaScore     Decimal  // 0-10
  gentlemanBadge Boolean
  ladyBadge      Boolean
  ghostingFlag   Boolean  @default(false)
  ghostingUntil  DateTime?
  badges         Json     // Array of earned badges
}
```

---

## 4.2 Pay-to-Donate

### Philosophy

Spending money to get attention should feel good, not sleazy.

### Description

50% of Super Like and Boost payments go to a charity of the user's choice (animal rescue, education, etc.).

### User Experience

- "Your Super Like helped donate €2.50 to animal rescue."
- Harder to reject someone who donated to charity for your attention

### Technical Requirements

```prisma
model User {
  preferredCharityId String?
}

model Charity {
  id          String
  name        String
  category    String
  logoUrl     String
  totalRaised Decimal
}

model Donation {
  id            String
  userId        String
  charityId     String
  amount        Decimal
  transactionId String  // For Super Like, Boost, etc.
  createdAt     DateTime
}
```

---

# SECTION 5: POST-DATE

## 5.1 Couple Mode (The Sunset Feature)

### Philosophy

Most apps consider a relationship their failure. We consider it our success—and our next opportunity.

### Description

When two users declare "We're together," the app transforms from Dating Mode to Couple Mode. No more matching. Instead:

- Anniversary reminders
- Date night suggestions
- Relationship coaching
- Activity recommendations

### User Experience

- "Congratulations! 🎉 Ready to switch to Couple Mode?"
- "Your 6-month anniversary is coming up!"
- Zero churn, infinite LTV

### Technical Requirements

```prisma
model Relationship {
  id            String
  user1Id       String
  user2Id       String
  mode          RelationshipMode
  startDate     DateTime
  anniversaries Json            // Custom anniversaries
  activities    Json            // Suggested/completed activities
  createdAt     DateTime
}

enum RelationshipMode {
  DATING
  EXCLUSIVE
  ENGAGED
  MARRIED
}
```

---

# SECTION 6: KILLER FEATURES

## 6.1 The Focus Pulse (Transparency Engine) ⭐ KILLER FEATURE

### Philosophy

The best relationships happen when two people are fully present with each other. Instead of showing "online status," we show "attention status."

### Description

A revolutionary behavioral analytics feature that visualizes "Mutual Interest" without violating privacy. Uses bio-luminescent UI (light, color, texture) to show when someone is focused on YOU — and triggers "Gold Mode" when both people are mutually focused.

> **Full Specification**: See [feature_focus_pulse_design.md](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/feature_focus_pulse_design.md)

### The Problem We Solve

- "Is s/he talking to others?" anxiety
- "Hard to get" toxic games
- Uncertainty about mutual interest

### User Experience

- **No numbers, no percentages** — only light and color
- **Low Focus**: Normal appearance
- **Growing Interest**: Subtle halo around avatar
- **Deep Focus**: Visible breathing pulse animation
- **Mutual Resonance (GOLD MODE)**: Chat background transforms to premium Velvet/Gold gradient + haptic heartbeat

### Algorithm: Relative Attention Ratio (RAR)

```
RAR = (Msgs_to_B / Total_Msgs) × 0.5
    + (Time_in_Chat_B / Total_Time) × 0.3
    + (Sentiment_Score) × 0.2
```

- Rolling 48-hour window
- Thresholds: Low (<0.3), Growing (0.3-0.7), Deep Focus (>0.7)
- Gold Mode: Both users >0.7

### Technical Requirements

```prisma
model AttentionMetrics {
  id                    String   @id
  userId                String
  matchId               String
  rarScore              Decimal  // 0.0 to 1.0
  focusLevel            FocusLevel
  isMutualPulse         Boolean
  pulseStreak           Int
  updatedAt             DateTime

  @@unique([userId, matchId])
}

enum FocusLevel {
  LOW
  GROWING
  DEEP_FOCUS
}
```

### Privacy-First Design

- Only ratios calculated, never raw chat data exposed
- 48-hour rolling window (older data purged)
- User can disable feature entirely
- GDPR compliant

---

## Version History

| Version | Date       | Changes                                  |
| ------- | ---------- | ---------------------------------------- |
| 1.0     | 2026-01-07 | Complete Digital Renaissance feature set |
| 1.1     | 2026-01-08 | Added The Focus Pulse (Killer Feature)   |
