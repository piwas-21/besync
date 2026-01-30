# ADR-013: Email Service Provider Selection

**Status**: Accepted  
**Date**: 2026-01-30  
**Deciders**: Emre Dursun, BeSync AI

---

## Context

BeSync needs an email service provider for:

1. **Waitlist confirmation emails** — User signs up → receives confirmation
2. **Contact form notifications** — User submits form → admin notified
3. **Future marketing campaigns** — Newsletter, announcements

### Requirements

- Firebase Extension compatibility (SMTP)
- Generous free tier for pre-launch
- Multilingual email support
- Scalable pricing for growth

---

## Decision

**Selected Provider: Brevo (formerly Sendinblue)**

### Alternatives Considered

| Provider   | Free Tier              | Annual Cost | Firebase  | Decision             |
| ---------- | ---------------------- | ----------- | --------- | -------------------- |
| **Brevo**  | 9,000/mo (300/day)     | ~$108-216   | ✅ SMTP   | ✅ Selected          |
| MailerSend | 500/mo                 | ~$80-200    | ✅ SMTP   | ❌ Too low free tier |
| SendGrid   | 100/day (60-day trial) | ~$360-660   | ✅ Native | ❌ Trial expires     |
| Amazon SES | Pay-as-you-go          | ~$36-50     | ✅ SMTP   | ❌ Complex setup     |
| Postmark   | Small free tier        | ~$180-360   | ✅ SMTP   | ❌ No marketing      |

---

## Rationale

### Why Brevo?

1. **18x more free emails** than MailerSend (9,000 vs 500/month)
2. **Permanent free tier** (not a trial like SendGrid)
3. **Marketing + Transactional** in one platform
4. **Firebase SMTP compatible** via `smtp-relay.brevo.com`
5. **Competitive paid plans** when scaling (€7/mo for 100K emails)

### Configuration

```
SMTP Server: smtp-relay.brevo.com
Port: 587 (TLS) or 465 (SSL)
Username: <brevo-account-email>
Password: <brevo-smtp-key>

Firebase Extension URI:
smtps://<EMAIL>:<SMTP_KEY>@smtp-relay.brevo.com:465
```

---

## Consequences

### Positive

- Zero cost during pre-launch phase
- Built-in marketing capabilities for future use
- GDPR-compliant (EU company)
- Aura AI for content optimization

### Negative

- Brevo branding on free tier emails
- Single user limit on free plan
- Must migrate if exceeding 300 emails/day

### Risks & Mitigations

| Risk                    | Mitigation                                     |
| ----------------------- | ---------------------------------------------- |
| Volume exceeds 300/day  | Upgrade to Starter (€7/mo)                     |
| Deliverability issues   | Monitor SendGrid dashboard, implement DKIM/SPF |
| Service discontinuation | Standard SMTP → easy provider switch           |

---

## References

- [Brevo Pricing](https://www.brevo.com/pricing/)
- [Firebase Trigger Email Extension](https://extensions.dev/extensions/firebase/firestore-send-email)
- [Email Infrastructure Blueprint](../../../.agent/knowledge/email_infrastructure_blueprint.md)
