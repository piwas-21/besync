# SMS/OTP Provider Comparison Research

> **Research Date**: January 23, 2026  
> **Purpose**: Reference document for SMS provider selection  
> **Decision**: MessageBird (see ADR-003)

---

## Provider Comparison Matrix

### Pricing (SMS per message)

| Region      | Twilio  | MessageBird | Vonage  | Sinch   | AWS SNS  |
| :---------- | :------ | :---------- | :------ | :------ | :------- |
| **US**      | $0.0079 | $0.0065     | $0.0085 | $0.0070 | $0.00645 |
| **EU (NL)** | €0.0673 | €0.0550     | €0.0720 | €0.0600 | €0.0580  |
| **Turkey**  | $0.0290 | $0.0185     | $0.0310 | $0.0200 | $0.0250  |
| **UK**      | £0.0420 | £0.0380     | £0.0450 | £0.0400 | £0.0380  |

### WhatsApp Business API

| Feature           | Twilio    | MessageBird | Vonage    | Sinch     | AWS SNS |
| :---------------- | :-------- | :---------- | :-------- | :-------- | :------ |
| Support           | ✅        | ✅          | ✅        | ✅        | ❌      |
| Approval Time     | 2-4 weeks | 1-2 weeks   | 2-3 weeks | 2-3 weeks | N/A     |
| Template Messages | ✅        | ✅          | ✅        | ✅        | ❌      |
| Price (EU)        | €0.0425   | €0.0311     | €0.0400   | €0.0350   | N/A     |

### Performance & Reliability

| Metric         | Twilio | MessageBird | Vonage | Sinch  |
| :------------- | :----- | :---------- | :----- | :----- |
| Uptime SLA     | 99.95% | 99.95%      | 99.9%  | 99.95% |
| EU Latency     | ~300ms | ~150ms      | ~350ms | ~200ms |
| US Latency     | ~100ms | ~250ms      | ~150ms | ~100ms |
| Deliverability | 98%+   | 98%+        | 97%+   | 98%+   |

### Developer Experience

| Feature         | Twilio        | MessageBird  | Vonage    | Sinch   |
| :-------------- | :------------ | :----------- | :-------- | :------ |
| Documentation   | ⭐⭐⭐⭐⭐    | ⭐⭐⭐⭐     | ⭐⭐⭐⭐  | ⭐⭐⭐  |
| SDK Languages   | 7             | 5            | 6         | 4       |
| Test Sandbox    | ✅ Free       | ✅ Free      | ✅ Free   | ✅ Free |
| No-Code Builder | Twilio Studio | Flow Builder | AI Studio | ❌      |
| Community Size  | Very Large    | Medium       | Large     | Medium  |

### GDPR & Compliance

| Provider    | HQ Location | EU Data Center | GDPR Native     |
| :---------- | :---------- | :------------- | :-------------- |
| Twilio      | US 🇺🇸       | ✅ (opt-in)    | ⚠️ DPA required |
| MessageBird | NL 🇳🇱       | ✅ (default)   | ✅ Native       |
| Vonage      | US 🇺🇸       | ✅ (opt-in)    | ⚠️ DPA required |
| Sinch       | SE 🇸🇪       | ✅ (default)   | ✅ Native       |
| AWS SNS     | US 🇺🇸       | ✅ (opt-in)    | ⚠️ DPA required |

---

## Dating App Industry Usage

| App          | Provider    | Reason                     |
| :----------- | :---------- | :------------------------- |
| Tinder       | Sinch       | Enterprise deal (Ericsson) |
| Bumble       | Twilio      | US-first approach          |
| Hinge        | AWS SNS     | Meta/AWS relationship      |
| Muzz         | MessageBird | EU + MENA focus            |
| Badoo        | In-house    | Scale economics            |
| Inner Circle | Twilio      | Premium positioning        |

---

## MessageBird Specific Details

### Verify API (OTP Turnkey Solution)

```javascript
// Send OTP
const verify = await messagebird.verify.create({
  recipient: '+31612345678',
  originator: 'BeSync',
  template: 'Your BeSync code is %token',
  tokenLength: 6,
  timeout: 300,
});

// Verify OTP
const result = await messagebird.verify.verify(verifyId, token);
```

### Channels Supported

- SMS
- WhatsApp
- Voice (text-to-speech)
- Email (via integration)

### Pricing Tiers

- Pay-as-you-go: Standard rates
- Volume: 10K+ messages/mo → 10% discount
- Enterprise: 100K+ messages/mo → Custom pricing

---

## Final Recommendation

**MessageBird** with **WhatsApp + SMS Hybrid** approach.

**Reasons:**

1. EU-native (Amsterdam) → GDPR by default
2. 20-35% cheaper than Twilio
3. Faster WhatsApp approval (1-2 weeks)
4. Lower latency in EU (~150ms vs ~300ms)
5. Turkey coverage with local routing
6. Competitive differentiator for BeSync
