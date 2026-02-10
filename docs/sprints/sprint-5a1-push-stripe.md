# Sprint 5A.1 — Push Notifications + Stripe Premium

> **Sprint**: 5A.1  
> **Phase**: 5A (Backend Completeness)  
> **Date Created**: February 10, 2026  
> **Status**: 📌 Ready for Implementation  
> **Strategy**: Backend-first (no UI changes in this sprint)  
> **Quality Gate**: ✅ Research covered by [competitive_intelligence_report.md](../competitive_intelligence_report.md)

---

## Sprint Goal

Deliver backend infrastructure for **F20 (Push Notifications)** and **F21 (Premium + Stripe)**. Backend APIs only — mobile UI integration is Phase 5B/5C.

---

## Features

### F20: Push Notifications (Expo Push API)

> [!IMPORTANT]
> BeSync anti-dopamine principle: notifications are **intentional**, not engagement bait.
>
> - ✅ "Someone wants to sync with you"
> - ❌ "You have 5 new likes!"

#### Schema Changes

```prisma
model PushToken {
  id        String   @id @default(cuid())
  userId    String
  token     String   @unique
  platform  String   // ios | android | web
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}

model NotificationPreference {
  id              String  @id @default(cuid())
  userId          String  @unique
  newMatch        Boolean @default(true)
  newMessage      Boolean @default(true)
  syncSignal      Boolean @default(true)
  profileLike     Boolean @default(true)
  appUpdates      Boolean @default(false)
  user            User    @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

#### New Files

| File                                                          | Purpose                           |
| ------------------------------------------------------------- | --------------------------------- |
| `domains/notification/notification.module.ts`                 | Domain module                     |
| `domains/notification/services/notification.service.ts`       | Core: send, register, preferences |
| `domains/notification/controllers/notification.controller.ts` | REST endpoints                    |
| `domains/notification/dto/register-token.dto.ts`              | Token registration DTO            |
| `domains/notification/dto/notification-preferences.dto.ts`    | Preferences DTO                   |

#### API Endpoints

| Method   | Path                         | Description                       |
| -------- | ---------------------------- | --------------------------------- |
| `POST`   | `/notifications/token`       | Register push token               |
| `DELETE` | `/notifications/token`       | Deregister on logout              |
| `GET`    | `/notifications/preferences` | Get user notification preferences |
| `PATCH`  | `/notifications/preferences` | Update preferences                |

#### Dependency

```
npm install expo-server-sdk
```

---

### F21: Premium Tiers + Stripe

#### Schema Changes

```prisma
model Subscription {
  id                 String             @id @default(cuid())
  userId             String             @unique
  stripeCustomerId   String             @unique
  stripeSubId        String?            @unique
  plan               SubscriptionPlan   @default(FREE)
  status             SubscriptionStatus @default(ACTIVE)
  currentPeriodStart DateTime?
  currentPeriodEnd   DateTime?
  frozenAt           DateTime?
  frozenUntil        DateTime?
  createdAt          DateTime           @default(now())
  updatedAt          DateTime           @updatedAt
  user               User               @relation(fields: [userId], references: [id], onDelete: Cascade)
}

enum SubscriptionPlan {
  FREE
  PREMIUM
}

enum SubscriptionStatus {
  ACTIVE
  PAST_DUE
  FROZEN
  CANCELLED
}
```

#### New Files

| File                                                          | Purpose                             |
| ------------------------------------------------------------- | ----------------------------------- |
| `domains/subscription/services/subscription.service.ts`       | Stripe integration, freeze/unfreeze |
| `domains/subscription/controllers/subscription.controller.ts` | REST endpoints                      |
| `domains/subscription/guards/premium.guard.ts`                | Premium-only access guard           |
| `domains/subscription/dto/checkout.dto.ts`                    | Checkout session DTO                |
| `domains/subscription/dto/subscription.dto.ts`                | Subscription status DTO             |
| `common/config/stripe.config.ts`                              | Stripe SDK config                   |

#### API Endpoints

| Method | Path                      | Description                       |
| ------ | ------------------------- | --------------------------------- |
| `POST` | `/subscriptions/checkout` | Create Stripe Checkout session    |
| `GET`  | `/subscriptions/me`       | Get current subscription status   |
| `POST` | `/subscriptions/freeze`   | Pause subscription (Flex Premium) |
| `POST` | `/subscriptions/unfreeze` | Resume subscription               |
| `POST` | `/subscriptions/webhook`  | Stripe webhook handler (raw body) |

#### Service Methods

- `createCustomer()` — Create Stripe customer on registration
- `createCheckoutSession()` — Generate Stripe Checkout URL
- `handleWebhook()` — Process Stripe events (checkout.completed, invoice.paid, sub.deleted)
- `getSubscription()` — Get current plan status
- `freezeSubscription()` — Flex Premium pause (1 per billing cycle)
- `unfreezeSubscription()` — Resume subscription

#### Dependencies

```
npm install stripe
```

#### Environment Variables

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_PREMIUM=price_...
EXPO_ACCESS_TOKEN=...  # Optional, for authenticated push
```

---

## Verification Plan

### Automated Tests

- `notification.service.spec.ts` — mock Expo SDK, verify send/register/preferences
- `subscription.service.spec.ts` — mock Stripe SDK, verify checkout/webhook/freeze
- `premium.guard.spec.ts` — verify access control for free vs premium users
- `npx tsc --noEmit` — zero TypeScript errors
- `pnpm test` — all existing + new tests pass

### Manual Testing

- Stripe webhook: `stripe listen --forward-to localhost:3000/subscriptions/webhook`
- Push token registration via Postman/curl

---

## Definition of Done

- [ ] Schema changes applied (`prisma db push`)
- [ ] Notification domain module created with service + controller
- [ ] Subscription domain module created with service + controller + guard
- [ ] Stripe webhook handler tested
- [ ] All new unit tests passing
- [ ] TypeScript compiles with zero errors
- [ ] API documented in Swagger

---

## References

- [Strategic Roadmap](../strategic_roadmap.md) — Phase 5 context
- [Competitive Intelligence Report](../competitive_intelligence_report.md) — Market research
- [Feature Backlog](../feature_backlog.md) — F20, F21 entries
- [Premium Freeze Design](../premium_freeze_design.md) — Flex Premium spec
- [Future Features](../future_features.md) — Post-launch Flex Premium tiers
