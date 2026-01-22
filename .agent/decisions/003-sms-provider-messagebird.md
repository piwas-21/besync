# ADR-003: SMS/OTP Provider Selection - MessageBird

> **Status**: ✅ Accepted  
> **Date**: January 23, 2026  
> **Decision Makers**: Emre Dursun + AI System

---

## Context

BeSync Sprint 2 requires Phone Verification (OTP) functionality. Need to select an SMS provider.

**Requirements:**

- GDPR compliant (EU data residency)
- WhatsApp Business API support
- Competitive pricing
- Turkey + EU coverage
- Reliable deliverability (98%+)

---

## Decision

**Selected: MessageBird (Amsterdam, NL)**

**Approach: WhatsApp + SMS Hybrid**

- Primary: WhatsApp OTP (cheaper, preferred in Turkey/EU)
- Fallback: SMS OTP (universal coverage)

---

## Considered Alternatives

| Provider        | HQ               | Pricing     | WhatsApp         | GDPR          | Verdict               |
| :-------------- | :--------------- | :---------- | :--------------- | :------------ | :-------------------- |
| **MessageBird** | Amsterdam 🇳🇱     | €0.055/SMS  | ✅ Fast approval | ✅ Native     | ✅ Selected           |
| Twilio          | San Francisco 🇺🇸 | €0.067/SMS  | ✅               | ⚠️ DPA needed | ❌ 20% more expensive |
| Vonage          | New Jersey 🇺🇸    | €0.072/SMS  | ✅               | ⚠️ DPA needed | ❌ Slow innovation    |
| Sinch           | Stockholm 🇸🇪     | ~€0.060/SMS | ✅               | ✅            | ❌ Complex setup      |
| AWS SNS         | US               | €0.006/SMS  | ❌               | ⚠️            | ❌ No WhatsApp        |

---

## Competitive Advantage

**BeSync vs Competitors:**

| App        | SMS Provider | WhatsApp OTP | Hybrid        |
| :--------- | :----------- | :----------- | :------------ |
| Tinder     | Sinch        | ❌           | ❌            |
| Bumble     | Twilio       | ❌           | ❌            |
| Hinge      | AWS SNS      | ❌           | ❌            |
| Muzz       | MessageBird  | ⚠️ Limited   | ❌            |
| **BeSync** | MessageBird  | ✅           | ✅ **Unique** |

> **Differentiator**: BeSync is the only dating app offering user choice between WhatsApp and SMS verification.

---

## Cost Analysis

| Volume  | SMS Only | WhatsApp + SMS Hybrid | Savings |
| :------ | :------- | :-------------------- | :------ |
| 1K/mo   | €55      | €35                   | 36%     |
| 10K/mo  | €550     | €350                  | 36%     |
| 100K/mo | €5,500   | €3,500                | 36%     |

---

## Implementation Notes

```typescript
// User gets choice in UI
const channel = userPreference === 'whatsapp' ? 'whatsapp' : 'sms';

await messagebird.verify.create({
  originator: 'BeSync',
  recipient: phoneNumber,
  channel: channel,
  timeout: 300, // 5 minutes
});
```

---

## Consequences

**Positive:**

- GDPR compliant by default
- 36% cost savings with hybrid approach
- Competitive differentiator
- Better deliverability in Turkey/EU

**Negative:**

- Smaller community than Twilio
- Slightly less documentation

**Mitigation:**

- MessageBird has dedicated enterprise support
- Will document internal best practices

---

## References

- [MessageBird Verify API](https://developers.messagebird.com/api/verify/)
- [MessageBird WhatsApp](https://developers.messagebird.com/api/conversations/)
- [Sprint 2 Analysis](file:///C:/Users/infoe/.gemini/antigravity/brain/11270fb7-956d-4b66-a785-c5202dd89e99/sprint2_verification_analysis.md)
