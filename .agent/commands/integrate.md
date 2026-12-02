---
description: Third-party service integration planning with API design, error handling, and fallback strategies.
agent: architect
---

# /integrate Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Third-party service integration planning and implementation  
> **Updated**: February 4, 2026

Plan and implement third-party service integrations with proper error handling, fallback strategies, and security considerations.

## Usage

```
/integrate [service] [purpose]
/integrate Stripe payment processing
/integrate MessageBird OTP verification
/integrate Firebase push notifications
/integrate Cloudinary image optimization
```

## Examples

```
/integrate Brevo transactional emails
/integrate Sentry error monitoring
/integrate PostHog analytics
/integrate RevenueCat subscriptions
```

## What This Command Does

1. **Analyze Requirements** — Understand integration needs
2. **Research Service** — Review API docs and best practices
3. **Design Interface** — Create abstraction layer
4. **Plan Error Handling** — Define failure modes and fallbacks
5. **Security Review** — Check credential handling
6. **Generate Implementation** — Create service wrapper

## Output Format

```markdown
# Integration Plan: MessageBird OTP

## Service Overview

**Service**: MessageBird
**Purpose**: SMS OTP verification for phone authentication
**API Type**: REST
**Pricing**: Pay-per-message (~$0.05/SMS)

## Integration Architecture
```

┌─────────────────────────────────────────────────────────┐
│ Application Layer │
├─────────────────────────────────────────────────────────┤
│ │
│ ┌─────────────────┐ ┌─────────────────────────────┐ │
│ │ AuthService │───▶│ OtpVerificationService │ │
│ └─────────────────┘ └─────────────┬───────────────┘ │
│ │ │
│ ┌─────────────▼───────────────┐ │
│ │ SmsProviderInterface │ │
│ │ (Abstraction Layer) │ │
│ └─────────────┬───────────────┘ │
│ │ │
├───────────────────────────────────────┼──────────────────┤
│ Provider Layer │ │
│ │ │
│ ┌─────────────────┐ ┌─────────────▼───────────────┐ │
│ │ TwilioProvider │ │ MessageBirdProvider │ │
│ │ (Fallback) │ │ (Primary) │ │
│ └─────────────────┘ └─────────────────────────────┘ │
│ │
└─────────────────────────────────────────────────────────┘

````

## Interface Design

```typescript
// Abstraction interface
interface SmsProvider {
  sendOtp(phone: string, code: string): Promise<SmsResult>;
  verifyDelivery(messageId: string): Promise<DeliveryStatus>;
}

// Implementation
class MessageBirdProvider implements SmsProvider {
  constructor(private apiKey: string) {}

  async sendOtp(phone: string, code: string): Promise<SmsResult> {
    // Implementation with retry logic
  }
}

// Service using abstraction
class OtpVerificationService {
  constructor(
    private primary: SmsProvider,
    private fallback: SmsProvider
  ) {}

  async send(phone: string): Promise<void> {
    const code = this.generateCode();
    try {
      await this.primary.sendOtp(phone, code);
    } catch (error) {
      await this.fallback.sendOtp(phone, code);
    }
  }
}
````

## Error Handling Strategy

| Error Type      | Action           | Fallback              |
| :-------------- | :--------------- | :-------------------- |
| Rate limited    | Wait + retry     | Use fallback provider |
| Invalid number  | Return error     | N/A                   |
| Network timeout | Retry 3x         | Use fallback provider |
| API down        | Alert + fallback | Twilio                |

## Security Considerations

| Aspect          | Implementation                        |
| :-------------- | :------------------------------------ |
| API Key Storage | Environment variable / Secret manager |
| Request Signing | HMAC signature where supported        |
| Rate Limiting   | 3 OTPs per phone per hour             |
| Logging         | Mask phone numbers in logs            |

## Environment Variables

```env
MESSAGEBIRD_API_KEY=your-api-key
MESSAGEBIRD_ORIGINATOR=BeSync
SMS_FALLBACK_PROVIDER=twilio
```

## Testing Strategy

| Test Type   | Approach                   |
| :---------- | :------------------------- |
| Unit        | Mock SmsProvider interface |
| Integration | MessageBird sandbox        |
| E2E         | Real SMS to test numbers   |

## Monitoring

- Track delivery success rate
- Alert on failure rate > 5%
- Log message IDs for debugging

## Cost Estimation

| Volume        | Monthly Cost |
| :------------ | :----------- |
| 1,000 users   | ~$50         |
| 10,000 users  | ~$500        |
| 100,000 users | ~$5,000      |

```

## Architectural Principles

| Principle | Application |
|:----------|:------------|
| **Trust > Optimization** | Always have fallback providers |
| **Safety > Growth** | Secure credential management |
| **Explainability > Performance** | Clear error messages |
| **Consistency > Speed** | Standard interface pattern |

## Integration Checklist

- [ ] Review API documentation
- [ ] Design abstraction interface
- [ ] Implement primary provider
- [ ] Implement fallback provider
- [ ] Add error handling
- [ ] Secure credentials
- [ ] Add monitoring
- [ ] Write tests
- [ ] Document integration

## Related

- [/db](./db.md) — Database schema for integration data
- [/research](./research.md) — Compare service providers
- [/security-scan](./security-scan.md) — Verify security
- [Architect Agent](../agents/architect.md)
```
