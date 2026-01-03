# TrueMatch — GDPR Compliance Checklist

> **Last Updated**: January 3, 2026  
> **Purpose**: Ensure full GDPR compliance from Day 1  
> **Region**: EU (Netherlands primary, Europe-wide)

---

## 📋 GDPR Requirements Overview

### The 7 Principles

| Principle | Description | TrueMatch Implementation |
|-----------|-------------|-------------------------|
| **Lawfulness** | Legal basis for processing | Consent + Contract |
| **Fairness** | Transparent processing | Clear privacy policy |
| **Purpose limitation** | Specific purposes only | Dating/matching only |
| **Data minimization** | Only necessary data | Minimal profile fields |
| **Accuracy** | Keep data correct | User can edit anytime |
| **Storage limitation** | Don't keep forever | Retention policy |
| **Integrity** | Secure storage | Encryption + access control |

---

## ✅ Pre-Launch Compliance Checklist

### Legal Documents

- [ ] **Privacy Policy** — Plain language, explains all data processing
- [ ] **Terms of Service** — User agreement
- [ ] **Cookie Policy** — What cookies we use and why
- [ ] **Data Processing Agreements (DPA)** — With all third parties
- [ ] **Data Protection Impact Assessment (DPIA)** — Risk analysis

### Consent Management

- [ ] **Explicit consent** — Checkbox for terms (not pre-checked)
- [ ] **Cookie consent banner** — With reject option
- [ ] **Marketing consent** — Separate from terms
- [ ] **Location consent** — Clear explanation
- [ ] **Photo consent** — For AI processing

### User Rights Implementation

| Right | Implementation | Status |
|-------|----------------|--------|
| **Right to Access** | "Download my data" button | [ ] |
| **Right to Rectification** | Edit profile anytime | [ ] |
| **Right to Erasure** | "Delete my account" with full removal | [ ] |
| **Right to Portability** | Export data as JSON/CSV | [ ] |
| **Right to Object** | Opt-out of AI profiling | [ ] |
| **Right to Restrict** | Pause account (freeze) | [ ] |

---

## 🔐 Technical Requirements

### Data Encryption

| Layer | Encryption | Standard |
|-------|------------|----------|
| **In Transit** | TLS 1.3 | HTTPS everywhere |
| **At Rest** | AES-256 | Cloud SQL encryption |
| **Backups** | AES-256 | Encrypted backup storage |
| **Passwords** | Argon2id | Never plain text |

### Data Minimization

| Data Category | What We Collect | Why |
|---------------|-----------------|-----|
| **Required** | Email, name, DOB, photos | Core functionality |
| **Optional** | Bio, interests, preferences | Better matching |
| **Never** | Government ID (unless verified) | Not needed |
| **Sensitive** | Sexual orientation (optional) | Only if user volunteers |

### Retention Policy

| Data Type | Retention Period | After Deletion |
|-----------|------------------|----------------|
| Active account | While active + 30 days | Full erasure |
| Inactive account | 12 months inactivity warning | Delete after 14 months |
| Chat messages | Match duration + 30 days | Permanent deletion |
| Photos | Account duration | Immediate deletion |
| Analytics | 26 months | Anonymized |
| Backups | 30 days rolling | Auto-expire |

---

## 🏢 Third-Party Data Processors

### Required DPAs

| Service | Data Shared | DPA Status |
|---------|------------|------------|
| **Google Cloud** | All user data | [ ] Signed |
| **Stripe** | Payment data | [ ] Signed |
| **Twilio** | Phone numbers | [ ] Signed |
| **SendGrid** | Email addresses | [ ] Signed |
| **Firebase Auth** | Auth credentials | [ ] Signed |
| **Sentry** | Error logs (anonymized) | [ ] Signed |

### Data Transfer Outside EU

| Service | Location | Safeguard |
|---------|----------|-----------|
| Google Cloud | EU (Netherlands) | ✅ EU data residency |
| Stripe | US | Standard Contractual Clauses |
| Twilio | US | Standard Contractual Clauses |

---

## 🚨 Breach Notification Plan

### Timeline Requirements

| Action | Deadline |
|--------|----------|
| Detect breach | ASAP (automated monitoring) |
| Internal assessment | Within 24 hours |
| Notify Authority (AP) | Within 72 hours |
| Notify Users (if high risk) | Without undue delay |

### Breach Response Checklist

- [ ] Identify scope of breach
- [ ] Contain the breach
- [ ] Assess risk to users
- [ ] Document everything
- [ ] Notify Dutch DPA (Autoriteit Persoonsgegevens) if required
- [ ] Notify affected users if high risk
- [ ] Implement prevention measures
- [ ] Post-incident review

### Contact Information

| Entity | Contact |
|--------|---------|
| Dutch DPA (AP) | autoriteitpersoonsgegevens.nl |
| Email | | 
| Phone | +31 70 888 8500 |

---

## 📝 Privacy Policy Requirements

### Must Include

- [ ] Identity of data controller (TrueMatch)
- [ ] Contact details (email, address)
- [ ] Types of data collected
- [ ] Purposes of processing
- [ ] Legal basis for each purpose
- [ ] Third parties receiving data
- [ ] Data transfers outside EU
- [ ] Retention periods
- [ ] User rights
- [ ] How to exercise rights
- [ ] Right to complain to DPA
- [ ] Automated decision-making info
- [ ] Cookie information

### Language

- [ ] Plain language (no legal jargon)
- [ ] Available in English, Dutch, other supported languages
- [ ] Accessible (screen reader friendly)

---

## 🔄 Ongoing Compliance

### Regular Reviews

| Task | Frequency | Owner |
|------|-----------|-------|
| Privacy policy review | Quarterly | Legal |
| Data retention cleanup | Monthly | Engineering |
| DPA status verification | Annually | Operations |
| DPIA update | On major changes | All |
| Staff training | Annually | HR |

### Documentation Requirements

- [ ] Record of Processing Activities (ROPA)
- [ ] Consent logs
- [ ] Data access request logs
- [ ] Breach incident log
- [ ] DPIA documentation

---

## ✅ Launch Readiness

### Before Alpha Launch

- [ ] Privacy policy published
- [ ] Terms of service published
- [ ] Cookie consent implemented
- [ ] Data export feature working
- [ ] Account deletion feature working
- [ ] All DPAs signed

### Before Public Launch

- [ ] DPIA completed
- [ ] All user rights implemented
- [ ] Breach notification plan tested
- [ ] Legal review completed
- [ ] Dutch DPA notification (if required)

---

## Version History

| Date | Changes |
|------|---------|
| 2026-01-03 | Initial GDPR compliance checklist created |
