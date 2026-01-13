# The Focus Pulse — Feature Design Document

> **Feature Name**: The Focus Pulse (Transparency Engine)  
> **Status**: 🔬 Concept Approved — Ready for Implementation Planning  
> **Priority**: ⭐ KILLER FEATURE  
> **Created**: January 8, 2026  
> **Last Updated**: January 8, 2026

---

## Executive Summary

**The Focus Pulse** is a revolutionary behavioral analytics feature that visualizes "Mutual Interest" without violating user privacy or creating a surveillance feeling. It replaces traditional "Online Status" with "Attention Status" — showing users when they have someone's genuine focus, not just their presence.

> **Core Philosophy**: "The best relationships happen when two people are fully present with each other."

---

## The Problem We're Solving

### Industry Pain Points

| Problem                | Description                                           | Impact                             |
| ---------------------- | ----------------------------------------------------- | ---------------------------------- |
| **Option Paralysis**   | "Is s/he talking to others right now?" anxiety        | Reduces trust, creates insecurity  |
| **Toxic Games**        | "Hard to get", delayed responses to seem busy         | Wastes time, creates false signals |
| **Uncertainty**        | No visibility into mutual interest level              | Leads to premature ghosting        |
| **Surveillance Creep** | Apps that show "typing...", "last seen" feel invasive | Privacy concerns, anxiety          |

### BeSync Solution

Instead of showing raw data (message counts, online times, chat lists), we show **relative attention** — how much of someone's dating energy is focused on YOU.

---

## Product Analysis

### 🟢 Positive Value (Why This Is Revolutionary)

1. **Ends Dating Games**: "Hard to get" tactics become meaningless because the system analyzes _attention focus_, not response timing.

2. **Rewards Loyalty**: Aligns with BeSync's PACT philosophy — focusing on one person at a time.

3. **Trust Injection**: When both parties see high mutual focus, guards drop and conversations become more authentic. "They're focused on me too" feeling creates positive dopamine.

4. **Differentiator**: No competitor has this. It's a genuine innovation in the dating app space.

### 🔴 Critical Risks (Mitigation Required)

| Risk                     | Description                         | Mitigation Strategy                                   |
| ------------------------ | ----------------------------------- | ----------------------------------------------------- |
| **Surveillance Feeling** | "Is the app watching me?" paranoia  | No numbers, no percentages — only ambient light/color |
| **Anxiety Trigger**      | Score drops from 90% to 60% = panic | Use gradual transitions, rolling 48h window           |
| **Gaming the System**    | Fake messages to boost score        | Sentiment analysis weights quality over quantity      |
| **Privacy Concerns**     | Users worry about data exposure     | Only ratios calculated, never raw chat data exposed   |

---

## The Optimized Solution: "The Focus Pulse"

### Naming Convention

| Option              | Vibe                 | Recommendation |
| ------------------- | -------------------- | -------------- |
| **The Pulse**       | Biological, intimate | ✅ Primary     |
| **Focus Resonance** | Scientific, premium  | Alternative    |
| **Attention Aura**  | Mystical, visual     | Alternative    |

### Core Principles

1. **No Raw Data**: Never show "Ahmet is talking to 5 people"
2. **Relative Attention Only**: What % of dating energy goes to YOU
3. **Bio-luminescent UI**: Light, color, texture — NO numbers
4. **Privacy-First**: Ratios only, never expose other conversations
5. **Anti-Anxiety**: Gradual changes, rolling window, no sudden shifts

---

## Algorithm Specification

### The Logic: Relative Attention Ratio (RAR)

```
For User A in relation to Match B:

RAR_Score = ( (Msgs_to_B / Total_Msgs_Sent) × 0.5 )
          + ( (Time_in_Chat_B / Total_App_Time) × 0.3 )
          + ( (Sentiment_Score_B) × 0.2 )
```

### Algorithm Components

| Component           | Weight | Description                             |
| ------------------- | ------ | --------------------------------------- |
| **Message Ratio**   | 50%    | % of total messages sent to this person |
| **Time Ratio**      | 30%    | % of app time spent in this chat        |
| **Sentiment Score** | 20%    | Quality of messages (depth > "naber")   |

### Key Parameters

| Parameter            | Value                         | Rationale                                        |
| -------------------- | ----------------------------- | ------------------------------------------------ |
| **Time Window**      | Rolling 48 hours              | Recent behavior matters, ancient history doesn't |
| **Update Frequency** | On every `message_sent` event | Real-time responsiveness                         |
| **Minimum Activity** | 3 messages in window          | Avoid cold-start noise                           |

### Threshold Definitions

| Level                      | RAR Score  | Visual Indicator           |
| -------------------------- | ---------- | -------------------------- |
| **Low Focus**              | < 0.3      | Subtle/no halo             |
| **Growing Interest**       | 0.3 - 0.7  | Gentle breathing halo      |
| **Deep Focus (The Pulse)** | > 0.7      | Strong, visible aura       |
| **Mutual Resonance**       | Both > 0.7 | ✨ **GOLD MODE** activated |

---

## UI/UX Specification

### Visual Metaphor: Bio-luminescence / Breathing Light

> **Rule**: NO numbers. NO percentages. NO charts. Only **light, color, and texture**.

### Visual States

#### State 1: Low Focus (RAR < 0.3)

- Avatar: Normal appearance
- Chat background: Standard
- Haptic: None

#### State 2: Growing Interest (RAR 0.3 - 0.7)

- Avatar: Subtle glow around edges
- Chat background: Slight warmth added
- Haptic: None

#### State 3: Deep Focus — One-Sided (RAR > 0.7, one user)

- Avatar: Visible breathing halo (pulse animation)
- Chat background: Warm gradient subtle
- Haptic: None

#### State 4: Mutual Resonance — THE GOLD MODE (Both > 0.7)

- Avatar: Both avatars have synchronized pulse
- Chat background: **Premium Velvet/Gold gradient**
- Haptic: Gentle heartbeat on chat open
- Special: ✨ Subtle particle effects (optional)

### Animation Specifications

| Element               | Animation              | Duration | Easing      |
| --------------------- | ---------------------- | -------- | ----------- |
| Halo breathing        | Scale 1.0 → 1.05 → 1.0 | 2s       | ease-in-out |
| Background transition | Color shift            | 1s       | ease-in-out |
| Heartbeat haptic      | Vibration pattern      | 300ms    | —           |

### Neuro-Aesthetic Alignment

- **Color Psychology**: Gold = Precious, exclusive, earned
- **Organic Movement**: Breathing = Life, connection, intimacy
- **Scarcity**: Gold Mode is rare = High perceived value

---

## Technical Architecture

### Database Schema (Neo4j Graph)

```cypher
// Update MATCHED_WITH relationship edge
[:MATCHED_WITH {
  last_interaction_timestamp: DateTime,
  attention_weight_a: Float,      // User A's focus on B (0.0-1.0)
  attention_weight_b: Float,      // User B's focus on A (0.0-1.0)
  is_pulse_active: Boolean,       // True if mutual Deep Focus
  pulse_activated_at: DateTime,   // When Gold Mode started
  pulse_streak_days: Int          // Consecutive days in Gold Mode
}]
```

### PostgreSQL Schema Addition

```prisma
model AttentionMetrics {
  id                    String   @id @default(uuid())
  userId                String
  matchId               String

  // Rolling 48h metrics
  messagesInWindow      Int      @default(0)
  totalMessagesInWindow Int      @default(0)
  timeInChatSeconds     Int      @default(0)
  totalAppTimeSeconds   Int      @default(0)
  sentimentScore        Decimal  @default(0.5)

  // Calculated
  rarScore              Decimal  @default(0)
  focusLevel            FocusLevel @default(LOW)

  // Mutual tracking
  isMutualPulse         Boolean  @default(false)
  pulseStreak           Int      @default(0)

  updatedAt             DateTime @updatedAt

  @@unique([userId, matchId])
  @@index([userId])
  @@index([matchId])
}

enum FocusLevel {
  LOW           // RAR < 0.3
  GROWING       // 0.3 <= RAR < 0.7
  DEEP_FOCUS    // RAR >= 0.7
}
```

### Event Stream Architecture (Redis/Kafka)

```json
// Event: message_sent
{
  "event_type": "message_sent",
  "timestamp": "2026-01-08T01:00:00Z",
  "user_id": "user_123",
  "match_id": "user_456",
  "message_length": 150,
  "sentiment_indicators": {
    "depth_score": 0.8,
    "emoji_count": 2,
    "question_count": 1
  }
}

// Event: chat_session
{
  "event_type": "chat_session_end",
  "timestamp": "2026-01-08T01:05:00Z",
  "user_id": "user_123",
  "match_id": "user_456",
  "duration_seconds": 300,
  "messages_read": 5,
  "messages_sent": 3
}
```

### Python Service (FastAPI)

```python
# services/ml/attention/rar_calculator.py

from decimal import Decimal
from datetime import datetime, timedelta
from typing import Tuple

class RARCalculator:
    """
    Relative Attention Ratio Calculator

    Calculates how focused a user is on a specific match
    relative to their total dating app activity.
    """

    WEIGHT_MESSAGES = Decimal("0.5")
    WEIGHT_TIME = Decimal("0.3")
    WEIGHT_SENTIMENT = Decimal("0.2")
    WINDOW_HOURS = 48

    THRESHOLD_LOW = Decimal("0.3")
    THRESHOLD_DEEP = Decimal("0.7")

    async def calculate_rar_score(
        self,
        user_id: str,
        match_id: str,
        metrics: AttentionMetrics
    ) -> Tuple[Decimal, str]:
        """
        Calculate RAR score for user-match pair.

        Returns:
            Tuple of (score, focus_level)
        """
        # Message ratio component
        if metrics.total_messages_in_window > 0:
            msg_ratio = Decimal(metrics.messages_in_window) / Decimal(metrics.total_messages_in_window)
        else:
            msg_ratio = Decimal("0")

        # Time ratio component
        if metrics.total_app_time_seconds > 0:
            time_ratio = Decimal(metrics.time_in_chat_seconds) / Decimal(metrics.total_app_time_seconds)
        else:
            time_ratio = Decimal("0")

        # Sentiment component (already 0-1)
        sentiment = metrics.sentiment_score

        # Calculate weighted RAR
        rar_score = (
            (msg_ratio * self.WEIGHT_MESSAGES) +
            (time_ratio * self.WEIGHT_TIME) +
            (sentiment * self.WEIGHT_SENTIMENT)
        )

        # Clamp to 0-1
        rar_score = max(Decimal("0"), min(Decimal("1"), rar_score))

        # Determine focus level
        if rar_score >= self.THRESHOLD_DEEP:
            focus_level = "DEEP_FOCUS"
        elif rar_score >= self.THRESHOLD_LOW:
            focus_level = "GROWING"
        else:
            focus_level = "LOW"

        return rar_score, focus_level

    async def check_mutual_pulse(
        self,
        user_a_score: Decimal,
        user_b_score: Decimal
    ) -> bool:
        """
        Check if both users are in Deep Focus.

        Returns:
            True if GOLD MODE should be activated.
        """
        return (
            user_a_score >= self.THRESHOLD_DEEP and
            user_b_score >= self.THRESHOLD_DEEP
        )
```

### Unit Test Cases

```python
# tests/test_rar_calculator.py

import pytest
from decimal import Decimal
from services.ml.attention.rar_calculator import RARCalculator

class TestRARCalculator:
    """Test cases for Relative Attention Ratio"""

    @pytest.fixture
    def calculator(self):
        return RARCalculator()

    async def test_equal_attention_five_matches(self, calculator):
        """
        User A talks to 5 people equally.
        Expected: Low focus on each individual.
        """
        metrics = AttentionMetrics(
            messages_in_window=10,
            total_messages_in_window=50,  # 10 each to 5 people
            time_in_chat_seconds=600,
            total_app_time_seconds=3000,  # Equal split
            sentiment_score=Decimal("0.5")
        )

        score, level = await calculator.calculate_rar_score(
            "user_a", "match_1", metrics
        )

        # 10/50 * 0.5 + 600/3000 * 0.3 + 0.5 * 0.2 = 0.1 + 0.06 + 0.1 = 0.26
        assert score < Decimal("0.3")
        assert level == "LOW"

    async def test_full_attention_one_match(self, calculator):
        """
        User A talks ONLY to one person.
        Expected: Deep Focus.
        """
        metrics = AttentionMetrics(
            messages_in_window=50,
            total_messages_in_window=50,  # 100% to one person
            time_in_chat_seconds=3000,
            total_app_time_seconds=3000,  # All time in one chat
            sentiment_score=Decimal("0.9")
        )

        score, level = await calculator.calculate_rar_score(
            "user_a", "match_1", metrics
        )

        # 50/50 * 0.5 + 3000/3000 * 0.3 + 0.9 * 0.2 = 0.5 + 0.3 + 0.18 = 0.98
        assert score >= Decimal("0.7")
        assert level == "DEEP_FOCUS"

    async def test_mutual_pulse_activation(self, calculator):
        """
        Both users are in Deep Focus.
        Expected: GOLD MODE activated.
        """
        is_mutual = await calculator.check_mutual_pulse(
            Decimal("0.85"),  # User A
            Decimal("0.78")   # User B
        )

        assert is_mutual is True

    async def test_one_sided_focus(self, calculator):
        """
        Only one user is in Deep Focus.
        Expected: No GOLD MODE.
        """
        is_mutual = await calculator.check_mutual_pulse(
            Decimal("0.85"),  # User A - Deep Focus
            Decimal("0.45")   # User B - Growing
        )

        assert is_mutual is False
```

---

## Privacy & Security Considerations

### Privacy-First Design

| Principle                  | Implementation                                            |
| -------------------------- | --------------------------------------------------------- |
| **No Raw Data Exposure**   | Other chat contents never accessed, only metadata         |
| **Ratio-Only Calculation** | "5 messages to you out of 10 total" not "5 other chats"   |
| **Local Processing**       | RAR calculation can run client-side with aggregated stats |
| **User Control**           | Option to disable Focus Pulse entirely                    |
| **Data Minimization**      | 48h rolling window, older data automatically purged       |

### GDPR Compliance

- Processing basis: Legitimate interest (enhancing service)
- User consent: Opt-in for feature visibility
- Data retention: 48 hours maximum
- Right to erasure: Metrics deleted with account

---

## Anti-Anxiety Design

### Gradual Transitions

| Concern            | Solution                                            |
| ------------------ | --------------------------------------------------- |
| Sudden score drops | 48h rolling window smooths changes                  |
| Obsessive checking | No numbers to obsess over, only ambient light       |
| Comparison anxiety | Can't compare with others, only see YOUR connection |
| FOMO               | Gold Mode creates positive goal, not fear of loss   |

### Healthy Messaging

When Gold Mode activates:

> "You're both fully present with each other right now. ✨"

NOT:

> "Your attention score is 87%! Don't let it drop!"

---

## Gamification of Loyalty

### Positive Reinforcement Loop

```
Focus on one person → RAR increases → Halo appears
↓
Partner sees halo → Feels valued → Focuses more
↓
Mutual Deep Focus → GOLD MODE ✨ → Dopamine hit
↓
Want to maintain Gold → Both stay focused → Stronger connection
```

### Streak Mechanics (Optional Enhancement)

| Streak                  | Reward                                 |
| ----------------------- | -------------------------------------- |
| 3 days mutual Gold Mode | "Connection of the Week" badge         |
| 7 days                  | Unlocks exclusive chat themes          |
| 14 days                 | Priority in each other's notifications |
| 30 days                 | "Soulmate Connection" achievement      |

---

## Implementation Phases

### Phase 1: Foundation (Sprint 4)

- [ ] Database schema for AttentionMetrics
- [ ] Event stream setup for message_sent
- [ ] Basic RAR calculation service
- [ ] Unit tests

### Phase 2: Backend (Sprint 5)

- [ ] Sentiment analysis integration
- [ ] Neo4j relationship property updates
- [ ] Real-time score calculation
- [ ] Mutual pulse detection

### Phase 3: Frontend (Sprint 6)

- [ ] Avatar halo component
- [ ] Background gradient transitions
- [ ] Haptic feedback integration
- [ ] Animation system

### Phase 4: Polish (Sprint 7)

- [ ] Performance optimization
- [ ] A/B testing different thresholds
- [ ] User feedback collection
- [ ] Privacy setting UI

---

## Success Metrics

| Metric                        | Target                           | Measurement |
| ----------------------------- | -------------------------------- | ----------- |
| **Gold Mode Activation Rate** | 15% of active matches            | Weekly      |
| **Conversation Depth**        | +30% message length in Gold Mode | Weekly      |
| **Match-to-Date Conversion**  | +20% for Gold Mode pairs         | Monthly     |
| **User Satisfaction**         | 4.5+ rating for feature          | Survey      |
| **Privacy Complaints**        | < 0.1% of users                  | Monthly     |

---

## Marketing Power

### Taglines

> "BeSync: See When You're Their Focus."

> "The only app that shows you when someone is truly present."

> "Gold Mode: When two hearts sync."

### Press Angle

"BeSync introduces The Focus Pulse — the world's first 'Mutual Attention Indicator' that shows when two people are fully present with each other, without invasive surveillance or anxiety-inducing metrics."

---

## Version History

| Version | Date       | Changes                             |
| ------- | ---------- | ----------------------------------- |
| 1.0     | 2026-01-08 | Initial comprehensive specification |

---

## Related Documents

- [Feature Encyclopedia](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/feature-encyclopedia.md)
- [Product Requirements](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/product_requirements.md)
- [Design System](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/.agent/design-system.md)
- [Neo4j Graph Schema](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/neo4j-graph-schema.md)
