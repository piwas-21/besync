# TrueMatch Neo4j Graph Schema

> **Database**: Neo4j 5 Community  
> **Purpose**: Relationship-centric data for matching, reputation, and social connections

---

## 1. Node Types (Düğümler)

### User Node
```cypher
(:User {
  id: UUID,                    // PostgreSQL user ID reference
  displayName: String,
  datingMode: String,          // "SOCIAL" | "DATING" | "MARRIAGE"
  
  // Reputation Protocol
  karmaScore: Float,           // 0.0 - 10.0 (default: 5.0)
  isGentleman: Boolean,        // Badge
  isLady: Boolean,             // Badge
  
  // Sensory Profile
  hasSensoryProfile: Boolean,  // Voice note + Live photo
  
  // Serendipity Engine (hashed for privacy)
  routineHash: String,         // Encrypted routine patterns
  
  // Status
  isActive: Boolean,
  isPremium: Boolean,
  lastActiveAt: DateTime,
  
  // Soul ID verification
  isSoulVerified: Boolean
})
```

### Location Node (Privacy-Preserved)
```cypher
(:Location {
  id: UUID,
  areaHash: String,            // Hashed area (not exact location)
  city: String,
  country: String
})
```

### Interest Node
```cypher
(:Interest {
  id: UUID,
  name: String,
  category: String             // "HOBBY" | "LIFESTYLE" | "CAREER" | "MUSIC"
})
```

### Conversation Node
```cypher
(:Conversation {
  id: UUID,
  slotNumber: Int,             // 1-5 (Slot System)
  isActive: Boolean,
  messagesCount: Int,
  lastMessageAt: DateTime,
  aiInterventionCount: Int     // AI Wingman activations
})
```

---

## 2. Relationship Types (İlişki Kenarları)

### Connection Relationships

```cypher
// Like (expires in 72 hours - Anti-Dopamine)
(u1:User)-[:LIKES {
  createdAt: DateTime,
  expiresAt: DateTime,         // 72 hours from creation
  isSuper: Boolean             // Premium feature
}]->(u2:User)

// Match (mutual like)
(u1:User)-[:MATCHED {
  matchedAt: DateTime,
  compatibilityScore: Float,   // 0-100
  isSerendipity: Boolean,      // Serendipity Engine match
  serendipityReason: String    // "routine_overlap" | "mutual_interests"
}]->(u2:User)

// Block
(u1:User)-[:BLOCKED {
  blockedAt: DateTime,
  reason: String
}]->(u2:User)

// Chat (references Conversation node)
(u1:User)-[:CHATS_WITH {
  conversationId: UUID,
  slotNumber: Int,             // 1-5
  startedAt: DateTime,
  karmaImpact: Float           // How this chat affects karma
}]->(u2:User)
```

### Reputation Relationships

```cypher
// Post-date feedback (Reputation Protocol)
(u1:User)-[:RATED {
  type: String,                // "COMMUNICATION" | "PUNCTUALITY" | etc.
  score: Int,                  // 1-5
  isPostDate: Boolean,
  comment: String,
  createdAt: DateTime
}]->(u2:User)

// Ghost detection
(u1:User)-[:GHOSTED {
  detectedAt: DateTime,
  messageCount: Int,           // Messages before ghosting
  karmaDeduction: Float        // Karma penalty applied
}]->(u2:User)
```

### Interest & Location Relationships

```cypher
// User interests
(u:User)-[:HAS_INTEREST {
  importance: Int              // 1-5
}]->(i:Interest)

// User location (privacy-preserved)
(u:User)-[:LOCATED_IN {
  isPrimary: Boolean,
  visitFrequency: String       // Serendipity: "DAILY" | "WEEKLY" | etc.
}]->(l:Location)
```

---

## 3. Karma Score System

### Score Calculation

```cypher
// Karma increases when:
karmaBoost = {
  "mutual_match": +0.1,
  "positive_rating": +0.2,
  "conversation_quality": +0.15,  // Based on message exchange
  "successful_date": +0.5,
  "verified_soulid": +1.0
}

// Karma decreases when:
karmaPenalty = {
  "ghosting": -0.5,
  "reported": -1.0,
  "unmatched_quickly": -0.1,
  "negative_rating": -0.3,
  "chat_timeout": -0.2          // Digital Entropy trigger
}
```

### Karma Impact on Matching

```cypher
// High karma users see other high karma users first
MATCH (me:User {id: $userId})
MATCH (other:User)
WHERE NOT (me)-[:BLOCKED]->(other)
  AND NOT (other)-[:BLOCKED]->(me)
  AND NOT (me)-[:MATCHED]-(other)
  AND other.datingMode = me.datingMode
  AND other.isActive = true
RETURN other
ORDER BY 
  // Karma similarity bonus
  abs(me.karmaScore - other.karmaScore) ASC,
  // Serendipity bonus
  CASE WHEN me.routineHash = other.routineHash THEN 0 ELSE 1 END,
  // Activity recency
  other.lastActiveAt DESC
LIMIT 20
```

---

## 4. Common Cypher Queries

### Get Potential Matches (with Karma impact)

```cypher
// Find matches for user, weighted by karma
MATCH (me:User {id: $userId})
MATCH (other:User)
WHERE me <> other
  AND other.isActive = true
  AND other.datingMode = me.datingMode
  AND NOT (me)-[:BLOCKED]->(other)
  AND NOT (other)-[:BLOCKED]->(me)
  AND NOT (me)-[:LIKES]->(other)
  AND NOT (me)-[:MATCHED]-(other)
WITH me, other,
  // Calculate compatibility
  CASE 
    WHEN abs(me.karmaScore - other.karmaScore) < 1 THEN 20
    WHEN abs(me.karmaScore - other.karmaScore) < 2 THEN 10
    ELSE 0
  END AS karmaBonus,
  CASE WHEN other.isSoulVerified THEN 15 ELSE 0 END AS soulBonus,
  CASE WHEN other.hasSensoryProfile THEN 10 ELSE 0 END AS sensoryBonus
RETURN other, (karmaBonus + soulBonus + sensoryBonus) AS score
ORDER BY score DESC, other.lastActiveAt DESC
LIMIT 20
```

### Detect Ghosting (Digital Entropy)

```cypher
// Find conversations without response for 24h+
MATCH (u1:User)-[c:CHATS_WITH]->(u2:User)
MATCH (conv:Conversation {id: c.conversationId})
WHERE conv.lastMessageAt < datetime() - duration('P1D')
  AND conv.isActive = true
RETURN u1, u2, conv, c.slotNumber
```

### Serendipity Engine Match

```cypher
// Find users with routine overlaps
MATCH (me:User {id: $userId})
MATCH (other:User)
WHERE me <> other
  AND me.routineHash IS NOT NULL
  AND other.routineHash IS NOT NULL
  AND me.routineHash = other.routineHash
  AND NOT (me)-[:MATCHED]-(other)
RETURN other, "routine_overlap" AS reason
LIMIT 5
```

---

## 5. Constraints & Indexes

```cypher
// Unique constraints
CREATE CONSTRAINT user_id IF NOT EXISTS FOR (u:User) REQUIRE u.id IS UNIQUE;
CREATE CONSTRAINT interest_name IF NOT EXISTS FOR (i:Interest) REQUIRE i.name IS UNIQUE;
CREATE CONSTRAINT location_hash IF NOT EXISTS FOR (l:Location) REQUIRE l.areaHash IS UNIQUE;
CREATE CONSTRAINT conversation_id IF NOT EXISTS FOR (c:Conversation) REQUIRE c.id IS UNIQUE;

// Performance indexes
CREATE INDEX user_karma IF NOT EXISTS FOR (u:User) ON (u.karmaScore);
CREATE INDEX user_mode IF NOT EXISTS FOR (u:User) ON (u.datingMode);
CREATE INDEX user_active IF NOT EXISTS FOR (u:User) ON (u.isActive, u.lastActiveAt);
CREATE INDEX user_routine IF NOT EXISTS FOR (u:User) ON (u.routineHash);
```

---

## 6. Privacy Considerations

| Data | Storage | Note |
|------|---------|------|
| Exact location | ❌ Never | Only hashed area |
| Routine patterns | 🔒 Hashed | For Serendipity only |
| Chat content | PostgreSQL | Not in graph |
| Karma Score | ✅ Graph | For matching algorithm |

---

## 7. Integration with PostgreSQL

```
┌─────────────────┐         ┌─────────────────┐
│   PostgreSQL    │         │     Neo4j       │
├─────────────────┤         ├─────────────────┤
│ Users           │◄───────►│ :User nodes     │
│ Profiles        │   UUID  │ :Interest nodes │
│ Messages        │  sync   │ :LIKES edges    │
│ Subscriptions   │         │ :MATCHED edges  │
│ Vault (encrypt) │         │ :RATED edges    │
└─────────────────┘         └─────────────────┘
```
