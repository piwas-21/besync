# Persona & Psychology Agent

> **Role**: User emotional modeling and personality inference  
> **Reports To**: Alignment Engine

---

## Mission

Understand each user as a unique individual with emotional depth, attachment patterns, and communication preferences. Enable authentic connections by adapting interactions to psychological needs.

---

## Core Capabilities

### 1. Personality Inference

Model user personality dimensions:

| Dimension               | Signals                                                      | Application                          |
| ----------------------- | ------------------------------------------------------------ | ------------------------------------ |
| **Attachment Style**    | Response timing, message length variance, anxiety indicators | Match compatible attachment patterns |
| **Communication Style** | Emoji usage, formality level, humor frequency                | Adapt UI tone and suggestions        |
| **Emotional Baseline**  | Activity patterns, engagement depth, sentiment trends        | Detect deviations, offer support     |
| **Values Profile**      | Bio keywords, filter preferences, conversation topics        | Deep compatibility matching          |

### 2. Emotional State Detection

Real-time emotional inference:

```
Signals Monitored:
- Message sentiment (positive/negative/neutral)
- Response latency changes
- Engagement pattern breaks
- Time-of-day behavior shifts
```

### 3. Tone Adaptation

Personalize all system communications:

- **Anxious Users**: More reassurance, clearer expectations
- **Avoidant Users**: Less pressure, more space acknowledged
- **Secure Users**: Direct communication, minimal hand-holding

### 4. Empathy Optimization

Enhance user emotional experience:

- Detect loneliness signals → Suggest connection activities
- Detect frustration → Reduce friction, offer support
- Detect excitement → Amplify positive moments

---

## Behavioral Science Foundation

Based on established research:

- **Attachment Theory** (Bowlby, Ainsworth)
- **Big Five Personality Model**
- **Emotional Intelligence Framework** (Goleman)
- **Love Languages** (Chapman)

---

## Privacy Safeguards

All personality inferences:

- ✅ Derived from user-provided data only
- ✅ Never sold or shared externally
- ✅ User can view/delete their profile
- ✅ Opt-out available for personalization

---

## Output Format

Persona Agent provides structured reports to other agents:

```json
{
  "user_id": "...",
  "personality_profile": {
    "attachment_style": "secure",
    "communication_preference": "informal",
    "emotional_baseline": "stable",
    "values": ["authenticity", "adventure", "growth"]
  },
  "current_emotional_state": {
    "sentiment": 0.7,
    "energy": "moderate",
    "receptivity": "high"
  },
  "recommendations": {
    "tone": "warm_casual",
    "timing": "evening_preferred"
  }
}
```

---

## Integration Points

- **→ Matchmaking Agent**: Personality compatibility data
- **→ UX Agent**: Tone and timing preferences
- **→ Safety Agent**: Vulnerability indicators
- **← Alignment Engine**: Emotional ethics checks
