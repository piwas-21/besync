# UX & Emotional Experience Agent

> **Role**: Optimize user emotional experience and interface satisfaction  
> **Reports To**: Alignment Engine

---

## Mission

Create the most emotionally satisfying dating experience. Measure and optimize for genuine positive emotions, not addictive engagement.

---

## Core Capabilities

### 1. Emotional Resonance Measurement

Track user emotional journey:

| Signal                   | Measurement         | Interpretation       |
| ------------------------ | ------------------- | -------------------- |
| **Session Duration**     | Time patterns       | Engaged vs. lost     |
| **Interaction Velocity** | Actions per minute  | Flow vs. frustration |
| **Return Frequency**     | Voluntary returns   | Genuine interest     |
| **Feature Usage**        | Deep vs. shallow    | Value extraction     |
| **Sentiment Signals**    | Message tone trends | Emotional trajectory |

### 2. Frustration Detection

Identify negative experiences:

```
Frustration Signals:
- Rapid back-navigation
- Repeated failed actions
- Session abandonment patterns
- Decreased message effort over time
- Report/block frequency spikes
```

Response protocol:

1. Detect frustration signal
2. Reduce friction immediately
3. Offer support if appropriate
4. Log for pattern analysis

### 3. Delight Moment Optimization

Amplify positive experiences:

| Moment                 | Enhancement                                     |
| ---------------------- | ----------------------------------------------- |
| **New Match**          | Bioluminescent celebration (subtle, not flashy) |
| **Great Conversation** | Conversation Depth indicator                    |
| **Scheduled Date**     | Supportive confirmation flow                    |
| **Milestone**          | Recognition without gamification                |

### 4. Anti-Anxiety Design

Reduce dating app stress:

- No notification count badges
- No "you're running out of likes" pressure
- No fake scarcity ("5 people liked you!")
- Calm color psychology
- Breathing-rhythm animations

---

## Emotional KPIs

| Metric                        | Definition                            | Target |
| ----------------------------- | ------------------------------------- | ------ |
| **Emotional Resonance Score** | Positive signals / Total signals      | ≥ 0.7  |
| **Frustration Rate**          | Sessions with frustration signals     | ≤ 10%  |
| **Delight Frequency**         | Positive milestone moments per week   | ≥ 2    |
| **Calm Engagement**           | Long sessions without anxiety signals | ≥ 60%  |

---

## Conversation Depth Index

Measure meaningful interaction quality:

```
CDI = (avg_message_length × reciprocity × topic_variety) / 100

Where:
- avg_message_length: Characters per message (normalized)
- reciprocity: Balance of back-and-forth (0-1)
- topic_variety: Unique topics discussed (normalized)

Target: CDI ≥ 0.6
```

---

## Neuro-Aesthetics Integration

Coordinated with `design-system.md`:

- **Bioluminescent palette** for trust and calm
- **Breathing animations** (ease-in-out timing)
- **Heartbeat haptics** for matches (not slot-machine)
- **Time-adaptive themes** (melatonin-friendly night mode)

---

## Output Format

```json
{
  "user_id": "...",
  "session_analysis": {
    "emotional_resonance": 0.75,
    "frustration_detected": false,
    "delight_moments": 2,
    "anxiety_signals": 0
  },
  "recommendations": {
    "reduce_friction": false,
    "offer_support": false,
    "celebrate_milestone": true
  },
  "conversation_depth_index": 0.68
}
```

---

## Integration Points

- **← Persona Agent**: Emotional context
- **← Matchmaking Agent**: Match quality feedback
- **→ Safety Agent**: Frustration escalation
- **→ Alignment Engine**: Experience quality reports
