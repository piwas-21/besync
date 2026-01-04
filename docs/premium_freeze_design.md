# TrueMatch — Premium Freeze: Enhanced Smart Subscription System

> **Version**: 2.0  
> **Date**: January 3, 2026  
> **Status**: Feature Design Document

---

## 🎯 Core Concept: "Flex Premium"

Instead of just "Premium Freeze," we're introducing **Flex Premium** — a revolutionary subscription model that gives users complete control while maintaining business sustainability.

---

## 📦 Package Structure with Freeze Windows

### Tiered Expiration System

| Package | Premium Days | Freeze Window | Max Freezes | Bonus Freezes | Grace Period |
|---------|--------------|---------------|-------------|---------------|-------------|
| **Weekly** | 7 days | 30 days | 3 | +1 earnable | 7 days |
| **Monthly** | 30 days | 90 days | 5 | +2 earnable | 14 days |
| **Quarterly** | 90 days | 180 days | 8 | +3 earnable | 30 days |
| **6-Month** | 180 days | 270 days | 10 | +3 earnable | 45 days |
| **Yearly** | 365 days | 365 days | 12 | +4 earnable | 60 days |

> **Note**: Lifetime subscription planned as future Phase 2 feature with enhanced benefits.

### Why These Limits?

| Package | Reasoning |
|---------|----------|
| **Weekly (3)** | Short pack = fewer pauses needed. Still generous for 7 days! |
| **Monthly (5)** | ~1 freeze per week if needed. Covers most life situations |
| **Quarterly (8)** | ~1 freeze per 11 days. Plenty for 3-month period |
| **6-Month (10)** | ~1 freeze per 18 days. Great for long-term users |
| **Yearly (12)** | 1 per month average. Best value for committed users |

### Earning Extra Freezes (Freeze Tokens)

| Action | Tokens Earned | Converts To |
|--------|---------------|-------------|
| Complete profile (100%) | +1 token | +1 extra freeze |
| Verify photo | +1 token | +1 extra freeze |
| Verify phone | +1 token | +1 extra freeze |
| First successful match | +1 token | +1 extra freeze |
| Refer a friend (signs up) | +2 tokens | +2 extra freezes |
| Leave app review | +1 token | +1 extra freeze |
| 30 days active user | +1 token | +1 extra freeze |

**Maximum Bonus Freezes Per Package:**
- Weekly: +1 (total max: 4)
- Monthly: +2 (total max: 7)
- Quarterly: +3 (total max: 11)
- 6-Month: +3 (total max: 13)
- Yearly: +4 (total max: 16)

### What This Means for Users

- **Weekly Pack**: 3 freezes for 7 days (very generous!)
- **Monthly Pack**: 5 freezes + up to 2 bonus = 7 total possible
- **Quarterly Pack**: 8 freezes + up to 3 bonus = 11 total possible
- **6-Month Pack**: 10 freezes + up to 3 bonus = 13 total possible
- **Yearly Pack**: 12 freezes + up to 4 bonus = 16 total possible

---

## 🔄 How Flex Premium Works

### User Journey Flow

```
┌────────────────────────────────────────────────────────────────────────────┐
│                        FLEX PREMIUM USER JOURNEY                            │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   ┌─────────────┐                                                          │
│   │   PURCHASE  │  User buys Weekly Pack (7 days)                          │
│   │   Jan 1st   │  Freeze Window: Jan 1 → Jan 31 (30 days)                 │
│   └──────┬──────┘                                                          │
│          │                                                                  │
│          ▼                                                                  │
│   ┌─────────────┐                                                          │
│   │   ACTIVE    │  Day 1: Premium features ON                              │
│   │   Day 1/7   │  Counter: 6 days remaining                               │
│   └──────┬──────┘                                                          │
│          │                                                                  │
│          ▼  ← User taps "Freeze" (busy with work)                          │
│   ┌─────────────┐                                                          │
│   │   FROZEN    │  Counter PAUSED at 6 days                                │
│   │   Day 1/7   │  User can browse but no premium features                 │
│   └──────┬──────┘                                                          │
│          │                                                                  │
│          │  ← 2 weeks pass...                                              │
│          │                                                                  │
│          ▼  ← User taps "Unfreeze" (ready to date again)                   │
│   ┌─────────────┐                                                          │
│   │   ACTIVE    │  Counter RESUMES: 6 days remaining                       │
│   │   Day 1/7   │  Premium features back ON                                │
│   └──────┬──────┘                                                          │
│          │                                                                  │
│          ▼                                                                  │
│   ┌─────────────┐                                                          │
│   │   COMPLETE  │  All 7 days used                                         │
│   │   Day 7/7   │  OR Freeze window expired (Jan 31)                       │
│   └─────────────┘                                                          │
│                                                                             │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 🔔 Smart Notification System

### Notification Timeline

| Trigger | When | Message | Actions |
|---------|------|---------|---------|
| **Daily Reminder** | End of each active day | "1 premium day used. 6 days left." | Dismiss / Freeze |
| **Low Days Warning** | 2 days remaining | "Only 2 premium days left!" | Dismiss / Freeze / Buy More |
| **Last Day Alert** | 1 day remaining | "Last premium day! Make it count." | Dismiss / Freeze / Buy More |
| **Window Warning** | 7 days before freeze window ends | "Your freeze window expires in 7 days" | Use Days / Buy New Pack |
| **Window Final** | 1 day before freeze window ends | "Last chance! Premium expires tomorrow" | Use Now / Extend Window |
| **Expiration** | Freeze window ended | "Premium pack expired. Unused days lost." | Buy New Pack |

### Notification Design

```
┌─────────────────────────────────────────────────────┐
│ 🌟 Premium Day Complete                             │
├─────────────────────────────────────────────────────┤
│                                                     │
│   You've used 1 of 7 premium days today!           │
│                                                     │
│   ┌─────────────────────────────────────┐          │
│   │ ████████░░░░░░░░░░░░░░░░░░░░ 1/7    │          │
│   └─────────────────────────────────────┘          │
│                                                     │
│   Days Remaining: 6                                 │
│   Freeze Window: 25 days left                       │
│                                                     │
│   ┌──────────────┐  ┌──────────────────┐           │
│   │   Dismiss    │  │  ⏸️ Freeze Now   │           │
│   └──────────────┘  └──────────────────┘           │
│                                                     │
└─────────────────────────────────────────────────────┘
```

---

## ⏸️ Freeze States

### Premium Status States

| State | Icon | Description | Features Available |
|-------|------|-------------|-------------------|
| **Active** | 🟢 | Premium days counting down | All premium features |
| **Frozen** | ⏸️ | Premium paused, days preserved | Basic free features only |
| **Expired** | 🔴 | Freeze window ended | Basic free features only |
| **Grace Period** | 🟡 | Extra time to use remaining days | All premium features |

### What Happens When Frozen

```yaml
Available (Frozen State):
  - Browse profiles (limited daily likes)
  - View matches
  - Send messages to existing matches
  - Basic filters

Not Available (Frozen State):
  - Unlimited likes
  - See who liked you
  - Advanced filters
  - Profile boost
  - Incognito mode
  - Read receipts
  - Other premium features
```

---

## 🎁 Revolutionary Additions

### 1. "Rollover Days" (Loyalty Reward)

If user renews BEFORE freeze window expires:
- **10% bonus days** added to new package
- Weekly (7 days) → 7 + 1 = **8 days** next time
- Monthly (30 days) → 30 + 3 = **33 days** next time

```
┌─────────────────────────────────────────────────────┐
│ 🎉 Loyalty Bonus Unlocked!                          │
├─────────────────────────────────────────────────────┤
│                                                     │
│   You renewed before your window expired!           │
│                                                     │
│   Regular Pack: 30 days                             │
│   Loyalty Bonus: +3 days FREE                       │
│   Your Total: 33 days ⭐                            │
│                                                     │
└─────────────────────────────────────────────────────┘
```

### 2. Freeze Tokens (Earn Extra Freezes)

Users can earn extra freezes through engagement:

| Action | Tokens | Example |
|--------|--------|--------|
| Complete profile 100% | +1 | Upload all photos, fill bio, answer prompts |
| Verify photo | +1 | Selfie verification |
| Verify phone | +1 | SMS verification |
| First match | +1 | Make your first connection |
| Refer friend | +2 | Friend signs up with your code |
| App review | +1 | Rate us on App Store/Play Store |
| 30-day streak | +1 | Active for 30 consecutive days |

**1 Token = 1 Extra Freeze** (up to package max bonus)

### 3. "Smart Freeze Suggestions"

AI detects inactivity and suggests:

```
┌─────────────────────────────────────────────────────┐
│ 💡 Smart Suggestion                                 │
├─────────────────────────────────────────────────────┤
│                                                     │
│   We noticed you haven't been active for 3 days.   │
│                                                     │
│   Would you like to freeze your premium to         │
│   save your remaining 4 days?                       │
│                                                     │
│   ┌──────────────┐  ┌──────────────────┐           │
│   │   Keep Active │  │  ⏸️ Freeze Now   │           │
│   └──────────────┘  └──────────────────┘           │
│                                                     │
└─────────────────────────────────────────────────────┘
```

### 4. "Freeze Calendar"

Visual calendar showing:
- Days used (filled)
- Days remaining (empty)
- Freeze window deadline (marked)
- Projected end date

---

## 💰 Business Model Protection

### Why Freeze Limits Work for Everyone

| Feature | User Benefit | Business Protection |
|---------|--------------|---------------------|
| **Max Freezes** | Enough for real life situations | Prevents indefinite holding |
| **Bonus Freezes** | Rewards engagement | Increases user activity |
| **Freeze Window** | Flexibility to use days | Users eventually repurchase |
| **Grace Period** | Fair last chance | Drives urgency without pressure |

### Cost Analysis: Why These Limits Work

| Package | Price | Freezes | Cost Per Freeze |
|---------|-------|---------|----------------|
| Weekly | €4.99 | 3 (+1 bonus) | €1.25 |
| Monthly | €14.99 | 5 (+2 bonus) | €2.14 |
| Quarterly | €34.99 | 8 (+3 bonus) | €3.18 |
| Yearly | €99.99 | 12 (+4 bonus) | €6.25 |

**User Psychology**: Limits create perceived value. "I have 5 freezes" feels more valuable than "unlimited."

### Revenue Considerations

- **Freeze Limits**: Users value what's scarce — limited freezes feel precious
- **Bonus Freezes via Engagement**: Users complete profiles, verify, refer friends
- **Rollover Incentive**: Reduces churn, increases renewals
- **Grace Period**: Fair notice builds trust
- **No Refunds on Expiry**: Clear policy, unused days are lost

---

## 📱 UI/UX Design

### Premium Dashboard

```
┌─────────────────────────────────────────────────────┐
│            ⭐ YOUR PREMIUM STATUS ⭐                 │
├─────────────────────────────────────────────────────┤
│                                                     │
│   Package: Monthly (30 days)                        │
│   Status: 🟢 ACTIVE                                 │
│                                                     │
│   ┌─────────────────────────────────────────────┐  │
│   │                                              │  │
│   │    DAYS USED        DAYS LEFT               │  │
│   │       12               18                   │  │
│   │                                              │  │
│   │   ████████████░░░░░░░░░░░░░░░░░░  40%       │  │
│   │                                              │  │
│   └─────────────────────────────────────────────┘  │
│                                                     │
│   Freeze Window Expires: March 15, 2026            │
│   (68 days remaining)                              │
│                                                     │
│   ┌─────────────────────────────────────────────┐  │
│   │     ⏸️ FREEZE PREMIUM     │    📊 HISTORY  │  │
│   └─────────────────────────────────────────────┘  │
│                                                     │
└─────────────────────────────────────────────────────┘
```

### Freeze Confirmation

```
┌─────────────────────────────────────────────────────┐
│            ⏸️ FREEZE PREMIUM?                        │
├─────────────────────────────────────────────────────┤
│                                                     │
│   Your premium will be paused.                      │
│                                                     │
│   ✓ Your 18 remaining days are SAVED               │
│   ✓ Resume anytime with one tap                    │
│   ✓ Freeze window: 68 days left                    │
│                                                     │
│   While frozen:                                     │
│   • Basic features only                             │
│   • You won't appear in premium searches            │
│   • Existing matches preserved                      │
│                                                     │
│   ┌──────────────┐  ┌──────────────────────────┐   │
│   │    Cancel    │  │  ⏸️ Confirm Freeze       │   │
│   └──────────────┘  └──────────────────────────┘   │
│                                                     │
└─────────────────────────────────────────────────────┘
```

---

## 🔧 Technical Implementation

### Database Schema (Conceptual)

```typescript
interface UserPremium {
  userId: string;
  packageType: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  
  // Days tracking
  totalDays: number;          // e.g., 30 for monthly
  daysUsed: number;           // e.g., 12
  daysRemaining: number;      // e.g., 18
  
  // Freeze tracking
  status: 'active' | 'frozen' | 'expired' | 'grace';
  freezeCount: number;        // For weekly pack limit
  
  // Window tracking
  purchaseDate: Date;         // When bought
  windowExpiresAt: Date;      // When freeze window ends
  graceEndsAt: Date | null;   // Grace period end (if applicable)
  
  // Loyalty
  rolloverDays: number;       // Bonus days earned
  pauseTokens: number;        // Earned tokens
  
  // History
  freezeHistory: FreezeEvent[];
}

interface FreezeEvent {
  action: 'freeze' | 'unfreeze';
  timestamp: Date;
  daysRemainingAtEvent: number;
}
```

### Cron Jobs Required

| Job | Frequency | Purpose |
|-----|-----------|---------|
| `checkDailyUsage` | Every midnight | Increment daysUsed if was active |
| `sendNotifications` | Hourly | Check and send all notification types |
| `checkWindowExpiry` | Daily | Expire packages past freeze window |
| `grantLoyaltyBonus` | On renewal | Add rollover days for early renewals |

---

## 📣 Marketing Angle

### Taglines for Flex Premium

| Tagline | Where to Use |
|---------|--------------|
| **"Your Time, Your Rules"** | App Store description |
| **"Pause Life, Not Love"** | Social media ads |
| **"Premium That Waits for You"** | Website hero |
| **"The Only Dating App That Respects Your Schedule"** | PR/Press |
| **"Freeze, Unfreeze, Repeat"** | In-app onboarding |

### Comparison Ad

```
OTHER APPS:
❌ Pay $30/month
❌ Use it or lose it
❌ No pausing allowed
❌ Auto-renews without asking

TRUEMATCH:
✅ Pay €14.99/month
✅ Use your days whenever
✅ Freeze anytime
✅ Never auto-renews
```

---

## ✅ Summary: Flex Premium Features

| Feature | Description |
|---------|-------------|
| **Tiered Freeze Windows** | Longer packages = longer freeze windows |
| **Smart Notifications** | Daily, low-days, window warnings |
| **Grace Period** | Extra days before final expiry |
| **Rollover Bonus** | 10% extra days for early renewals |
| **Pause Tokens** | Earned through engagement |
| **Smart Freeze Suggestions** | AI detects inactivity |
| **Freeze Calendar** | Visual tracking |
| **Premium Dashboard** | Clear status at a glance |

---

## Version History

| Date | Changes |
|------|---------|
| 2026-01-03 | Initial Flex Premium design document |
