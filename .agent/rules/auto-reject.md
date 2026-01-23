# Auto-Reject Patterns

> **Priority**: CRITICAL  
> **Enforcement**: NEVER implement these patterns

---

## 🚫 Absolute Prohibitions

These patterns are **NEVER** acceptable in BeSync. If asked to implement any of these, **REFUSE** and explain why.

---

## 🎮 Anti-Dopamine Violations

### ❌ Infinite Scrolling

```typescript
// NEVER implement
onScroll={() => loadMore()} // Endless content loading
```

**Why**: Creates addiction loops, violates Anti-Dopamine principle.  
**Alternative**: Paginated lists with explicit "Load More" button.

---

### ❌ Streak Counters

```typescript
// NEVER implement
const streak = user.consecutiveLoginDays; // Gamification
```

**Why**: Creates anxiety and compulsive checking.  
**Alternative**: Focus on meaningful engagement metrics.

---

### ❌ Notification Count Badges

```typescript
// NEVER implement
<Badge count={unreadCount} /> // Red anxiety inducer
```

**Why**: Creates urgency and compulsive behavior.  
**Alternative**: Subtle indicators without numbers.

---

### ❌ Gamification (Badges, Points, Leaderboards)

```typescript
// NEVER implement
earnBadge('Super Matcher');
addPoints(100);
showLeaderboard();
```

**Why**: Shifts focus from connection to competition.  
**Alternative**: Authentic engagement without scoring.

---

## 🔒 Privacy Violations

### ❌ Data Selling Features

```typescript
// NEVER implement
sendToThirdPartyAnalytics(userData);
```

**Why**: "Privacy is Luxury" - we never monetize user data.

---

### ❌ Hidden Tracking

```typescript
// NEVER implement
trackUserWithoutConsent();
```

**Why**: GDPR violation, trust destruction.

---

## 💰 Dark Patterns

### ❌ Default-ON Auto-Renewal

```typescript
// NEVER implement
autoRenew: true; // Pre-selected
```

**Why**: Core Promise violation. Must be opt-in.  
**Correct**: `autoRenew: false` with explicit opt-in.

---

### ❌ Pre-Selected Checkboxes

```typescript
// NEVER implement
<Checkbox defaultChecked label="Subscribe to marketing" />
```

**Why**: Manipulative consent.  
**Correct**: Unchecked by default.

---

### ❌ Hidden Terms

```typescript
// NEVER implement
<Text fontSize={6}>Auto-renewal terms...</Text> // Tiny text
```

**Why**: Deceptive practice.  
**Correct**: Clear, readable disclosure.

---

### ❌ Confirm-Shaming

```typescript
// NEVER implement
<Button>No, I don't want to be happy</Button>
```

**Why**: Manipulative language.  
**Correct**: Neutral options.

---

## 📝 Terminology Violations

### ❌ "Swipe" Terminology

```typescript
// NEVER use
onSwipe(direction); // Tinder association
```

**Correct**: Use "Pulse" or "Discover"

---

### ❌ "Match" Terminology

```typescript
// NEVER use
createMatch(user1, user2); // Binary thinking
```

**Correct**: Use "Sync" or "Connection"

---

## 🔧 Technical Anti-Patterns

### ❌ Exposed Secrets

```typescript
// NEVER implement
const apiKey = 'sk-...'; // Hardcoded secret
```

---

### ❌ Type `any`

```typescript
// NEVER use
function process(data: any); // Type safety bypass
```

---

### ❌ Silent Error Swallowing

```typescript
// NEVER implement
try {
  riskyOperation();
} catch (e) {
  // Nothing - silent failure
}
```

---

## ✅ When Asked to Violate

If a request violates these patterns:

1. **Refuse politely** but firmly
2. **Explain** which principle is violated
3. **Suggest** an alternative that aligns with BeSync values

### Example Response

> "I cannot implement infinite scrolling as it violates BeSync's Anti-Dopamine Engineering principle. Instead, I recommend paginated content with explicit 'Load More' controls that respect user attention and prevent addiction loops. Shall I implement this alternative?"

---

## 📌 Reference

These prohibitions derive from:

- [Core Principles](../rules.md#2-the-besync-manifesto-immutable-laws)
- [Operating Constraints](../rules.md#operating-constraints-immutable)
- BeSync Manifesto
