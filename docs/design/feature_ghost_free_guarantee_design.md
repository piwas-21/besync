# Ghost-Free Guarantee Design Specification

> **Feature**: Ghost-Free Guarantee (Umbrella Feature)  
> **Status**: Gate ✅ Passed (after this spec)  
> **Last Updated**: January 22, 2026  
> **Consolidated Features**: Anti-Ghosting System, Silence Penalty

---

## Executive Summary

The Ghost-Free Guarantee is BeSync's commitment to dignified closure. When conversations stall, the system intervenes with gentle prompts before auto-archiving — ensuring users are never left wondering why someone stopped responding.

---

## Meta-Directive G Maturity Criteria

### 1. Problem Definition ✅

**User Pain Points**:

- Being "ghosted" — sudden silence with no explanation
- Anxiety from waiting for responses that never come
- Uncertainty: "Did they lose interest? Are they busy? Dead battery?"
- Emotional labor of unresolved connections

**Evidence**:

- 78% of dating app users report being ghosted (Hinge 2024)
- Ghosting cited as #1 frustration in dating apps
- Mental health research: Ghosting triggers rejection sensitivity

---

### 2. Value Proposition ✅

**BeSync Differentiation**:

- **72-hour auto-pause**: Inactive conversations auto-archive with notice
- **Dignified Closure**: Pre-written closure messages (opt-in)
- **Silence Visibility**: Profile shows responsiveness level
- **No judgment**: Supports "I'm just not feeling it" closure

**Alignment with BeSync Philosophy**:

- Anti-Dopamine: Closes loops rather than leaving them open
- Trust: Builds platform trust through predictable behavior
- Synchronization: Matches who sync → respond; those who don't → closure

---

### 3. Technical Specification ✅

#### Data Models

```prisma
model Conversation {
  // --- Ghost-Free Guarantee Fields ---
  lastMessageAt       DateTime
  lastResponderId     String?
  silenceStartedAt    DateTime?    // When inactivity began
  ghostFreeStatus     GhostFreeStatus @default(ACTIVE)
  closureMessageSent  Boolean      @default(false)
  autoArchiveAt       DateTime?    // Calculated: lastMessageAt + 72h
}

model Profile {
  // --- Responsiveness Metrics ---
  responsivenessScore Float        @default(1.0)  // 0.0 - 1.0
  ghostingCount       Int          @default(0)    // Times user ghosted
  ghostedCount        Int          @default(0)    // Times user was ghosted
  closureMessagesSent Int          @default(0)    // Times sent closure
}

model ClosureTemplate {
  id          String   @id @default(uuid())
  category    ClosureCategory
  text        String
  isDefault   Boolean  @default(false)
}

enum GhostFreeStatus {
  ACTIVE           // Normal conversation
  WARNING_SENT     // 48h silence, reminder sent
  PENDING_CLOSURE  // 72h silence, awaiting closure
  ARCHIVED         // Auto-archived after 72h
  CLOSED_GRACEFULLY // One party sent closure message
}

enum ClosureCategory {
  NOT_FEELING_IT      // "I'm not feeling a connection"
  BUSY_NOW            // "I'm too busy right now"
  MET_SOMEONE         // "I've met someone else"
  TAKING_BREAK        // "I'm taking a break from dating"
  CUSTOM              // User-written
}
```

#### API Endpoints

| Method | Endpoint                              | Description                   |
| :----- | :------------------------------------ | :---------------------------- |
| `GET`  | `/api/conversations/pending-closure`  | Get conversations nearing 72h |
| `POST` | `/api/conversations/:id/send-closure` | Send a closure message        |
| `POST` | `/api/conversations/:id/extend`       | Give 24h extension            |
| `GET`  | `/api/profiles/:id/responsiveness`    | Get responsiveness score      |
| `GET`  | `/api/closure-templates`              | Get available templates       |

#### Ghost-Free Timer Logic

```typescript
// Cron job: runs every hour
async function processGhostFreeTimers(): Promise<void> {
  const now = new Date();

  // 1. Send 48h warnings
  const warningConversations = await prisma.conversation.findMany({
    where: {
      ghostFreeStatus: 'ACTIVE',
      lastMessageAt: { lt: subHours(now, 48) },
    },
  });

  for (const conv of warningConversations) {
    await sendSilenceReminder(conv);
    await prisma.conversation.update({
      where: { id: conv.id },
      data: { ghostFreeStatus: 'WARNING_SENT' },
    });
  }

  // 2. Auto-archive at 72h
  const archiveConversations = await prisma.conversation.findMany({
    where: {
      ghostFreeStatus: 'WARNING_SENT',
      lastMessageAt: { lt: subHours(now, 72) },
    },
  });

  for (const conv of archiveConversations) {
    await archiveConversation(conv);
    await updateResponsivenessScores(conv);
  }
}
```

#### Responsiveness Score Algorithm

```typescript
function calculateResponsivenessScore(userId: string): number {
  // Factors:
  // - Average response time (faster = higher)
  // - Ghosting rate (lower = higher)
  // - Closure rate (higher = higher, shows accountability)

  const avgResponseTime = await getAverageResponseTime(userId);
  const ghostingRate = user.ghostingCount / totalConversations;
  const closureRate = user.closureMessagesSent / (user.ghostingCount + 1);

  // Weighted calculation
  const timeScore = Math.max(0, 1 - avgResponseTime / 48); // 48h = 0
  const ghostScore = 1 - ghostingRate;
  const closureBonus = closureRate * 0.2;

  return Math.min(1.0, timeScore * 0.4 + ghostScore * 0.4 + closureBonus);
}
```

---

### 4. Success Metrics ✅

| Metric                    | Target   | Measurement                              |
| :------------------------ | :------- | :--------------------------------------- |
| Ghost rate reduction      | -40%     | Conversations archived without closure   |
| Closure message adoption  | >25%     | Users sending closure instead of silence |
| Response time improvement | -20% avg | Hours between messages                   |
| User satisfaction         | >4.2/5   | Post-interaction survey                  |
| Repeat match rate         | +10%     | Users who rematch after closure          |

**Acceptance Criteria**:

- [ ] 48h silence warning sent automatically
- [ ] 72h auto-archive with notification to both parties
- [ ] Closure templates available in chat UI
- [ ] Responsiveness score visible on profile (Premium)
- [ ] Extension button allows 24h extra time

---

### 5. Edge Cases & Risks ✅

| Risk                           | Severity | Mitigation                                    |
| :----------------------------- | :------: | :-------------------------------------------- |
| Pressure to respond            |  Medium  | Tone messages as "gentle reminder", not guilt |
| Vacation/illness               |   High   | Allow "pause" mode to suspend timers          |
| Abusing closure for harassment |  Medium  | Rate limit closure messages                   |
| Gaming responsiveness score    |   Low    | Weight recent behavior higher                 |

**Edge Cases**:

- **User on vacation**: Profile "Pause" mode suspends all Ghost-Free timers
- **Both parties stop responding**: Both receive warning, no penalty
- **Closure sent but ignored**: No follow-up, clean archive

---

### 6. Privacy & Security Assessment ✅

| Question                       | Answer                                  |
| :----------------------------- | :-------------------------------------- |
| Does this feature collect PII? | No (behavioral only)                    |
| Is explicit consent required?  | No (core feature)                       |
| Does data leave EU?            | No                                      |
| Retention period?              | Score: indefinite, Messages: per policy |
| Can user delete their data?    | Yes                                     |

**Privacy Notes**:

- Responsiveness score is aggregate, non-identifiable
- Closure messages are standard chat messages (same retention)
- No third-party sharing of responsiveness data

---

## UX Specifications

### 48h Warning Notification

```
💭 Your conversation with [Name] is quieting down.
   Last message: 2 days ago

   [Send a message] [Send closure] [Extend 24h]

   If no activity in 24h, this chat will archive.
```

### Closure Message UI

```
📝 Send a closure message to [Name]?

   Choose a message:
   ○ "I'm not feeling a connection, but I wish you well!"
   ○ "I've been really busy — taking a dating break."
   ○ "I've started seeing someone else. Best of luck!"
   ○ [Write your own...]

   [Cancel] [Send & Archive]
```

### Profile Responsiveness Indicator (Premium)

```
⚡ Responsiveness: High
   Usually responds within 4 hours
   Has sent 3 graceful closures
```

---

## Implementation Roadmap

### Phase 1: Core Timer (Sprint 4)

- 48h/72h timer logic
- Auto-archive flow
- Basic notifications

### Phase 2: Closure Templates (Sprint 4)

- Template selection UI
- Send closure endpoint
- Archive with closure

### Phase 3: Responsiveness Score (Sprint 5)

- Score calculation
- Profile display (Premium)
- Badge system integration

---

## Related Documentation

- [Digital Entropy / Message Fade](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/feature-encyclopedia.md#3.2) - Complementary feature
- [Reputation Protocol](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/feature-encyclopedia.md#4.1) - Badge integration

---

## Gate Review

| Criteria                | Status |
| :---------------------- | :----: |
| Problem Definition      |   ✅   |
| Value Proposition       |   ✅   |
| Technical Specification |   ✅   |
| Success Metrics         |   ✅   |
| Edge Cases & Risks      |   ✅   |
| Privacy & Security      |   ✅   |

**Gate Status**: ✅ **PASSED**
