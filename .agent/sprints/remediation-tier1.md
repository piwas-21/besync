# Tier-1 Readiness Remediation — Sprint Plan

> **Created**: February 7, 2026  
> **Basis**: Tier-1 Retrospective Quality Audit (Session #065)  
> **Overall Goal**: Elevate BeSync from C+ → A- (Tier-1 Market Ready)  
> **Estimated Duration**: 4 Remediation Sprints (R1–R4), ~6-8 weeks

---

## Audit Summary

| Dimension            | Grade | Target |
| :------------------- | :---: | :----: |
| Backend Architecture |   A   |   A    |
| Mobile Completeness  |   D   |   B+   |
| Authentication       |   F   |   B    |
| Test Coverage (42%)  |  D-   |   B+   |
| GDPR / Legal (0/35)  |   F   |   B    |
| Trust & Safety       |  C-   |   B    |
| Design & UX          |  B+   |   A-   |
| Governance & Process |  A+   |   A+   |

---

## R1: Auth Overhaul + Progressive Onboarding

**Priority**: P0 — Structural  
**Status**: 🔴 Not Started  
**Justification**: 5/5 competitors use Phone+OTP. 5/5 offer Google/Apple. Email-only is 3+ years outdated.

### Tasks

| #    | Task                           | Type   | File(s)                                  | Status      |
| ---- | ------------------------------ | ------ | ---------------------------------------- | ----------- |
| R1.1 | Welcome Screen                 | NEW    | `screens/auth/WelcomeScreen.tsx`         | [ ] Planned |
| R1.2 | Progressive Onboarding Flow    | NEW    | `screens/onboarding/OnboardingFlow.tsx`  | [ ] Planned |
| R1.3 | Onboarding Steps (7 steps)     | NEW    | `screens/onboarding/steps/*.tsx`         | [ ] Planned |
| R1.4 | Phone OTP Mobile UI            | NEW    | `api/phone.ts`, OTP screen in onboarding | [ ] Planned |
| R1.5 | Google OAuth — Backend         | MODIFY | `auth.service.ts`, `auth.controller.ts`  | [ ] Planned |
| R1.6 | Apple Sign-In — Backend        | MODIFY | `auth.service.ts`, `auth.controller.ts`  | [ ] Planned |
| R1.7 | Social Login — Mobile UI       | MODIFY | `api/auth.ts`, `WelcomeScreen.tsx`       | [ ] Planned |
| R1.8 | Update AuthStack Navigation    | MODIFY | `AuthStack.tsx`, `types.ts`              | [ ] Planned |
| R1.9 | Demote LoginScreen to Fallback | MODIFY | `LoginScreen.tsx`                        | [ ] Planned |

### Dependencies

- R1.5/R1.6: Require `google-auth-library`, `apple-signin-auth` npm packages
- R1.7: Requires Expo packages `expo-auth-session`, `expo-web-browser`
- R1.4: Backend already ready (MessageBird — 10/10 tests passing)

### External Requirements (User Action Needed)

- [ ] Google OAuth Client ID + Secret (Google Cloud Console)
- [ ] Apple Developer Account + Sign-In Service ID
- [ ] MessageBird production API key (already have dev key)

---

## R2: Core Mobile Features

**Priority**: P0 — Structural  
**Status**: 🔴 Not Started  
**Justification**: No dating app works without Discover, Photos, Push, Settings.

### Tasks

| #     | Task                         | Type       | File(s)                                         | Status      |
| ----- | ---------------------------- | ---------- | ----------------------------------------------- | ----------- |
| R2.1  | Discover Screen (Card Stack) | NEW        | `screens/main/DiscoverScreen.tsx`               | [ ] Planned |
| R2.2  | Discovery API Client         | NEW        | `api/discover.ts`                               | [ ] Planned |
| R2.3  | Discovery Backend Endpoints  | NEW/MODIFY | `connection/controllers/`, `services/`          | [ ] Planned |
| R2.4  | Photo Gallery Component      | NEW        | `components/PhotoGallery.tsx`                   | [ ] Planned |
| R2.5  | Photo Upload API             | NEW        | `api/photos.ts`                                 | [ ] Planned |
| R2.6  | Photo Backend Endpoints      | NEW        | `identity/controllers/photo.controller.ts`      | [ ] Planned |
| R2.7  | Push Notifications (Expo)    | NEW        | `services/notifications.ts`                     | [ ] Planned |
| R2.8  | Settings Screen              | NEW        | `screens/main/SettingsScreen.tsx`               | [ ] Planned |
| R2.9  | Report/Block Modal           | NEW        | `components/ReportModal.tsx`                    | [ ] Planned |
| R2.10 | Update MainTabs Navigation   | MODIFY     | `MainTabs.tsx`, `RootNavigator.tsx`, `types.ts` | [ ] Planned |

### Dependencies

- R2.1 depends on R1 completion (onboarding must exist before discovery)
- R2.6: Backend photo storage strategy needed (S3/Cloud Storage)
- R2.7: Push credentials (Expo Push Token flow)

---

## R3: GDPR Compliance + Legal

**Priority**: P0 — Legal Blocker  
**Status**: 🔴 Not Started  
**Justification**: 0/35 GDPR items. Dutch DPA actively enforces. Mandatory for EU launch.

### Tasks

| #    | Task                           | Type   | File(s)                             | Status      |
| ---- | ------------------------------ | ------ | ----------------------------------- | ----------- |
| R3.1 | Privacy Policy Page            | NEW    | Landing: privacy-policy page        | [ ] Planned |
| R3.2 | Terms of Service Page          | NEW    | Landing: terms-of-service page      | [ ] Planned |
| R3.3 | Cookie Consent Component       | NEW    | Landing: cookie consent banner      | [ ] Planned |
| R3.4 | Data Export Endpoint           | NEW    | `GET /v1/user/data-export`          | [ ] Planned |
| R3.5 | Account Deletion Endpoint      | NEW    | `DELETE /v1/user/account`           | [ ] Planned |
| R3.6 | Consent Checkbox in Register   | MODIFY | Register flow + backend             | [ ] Planned |
| R3.7 | Update GDPR Checklist          | MODIFY | `docs/gdpr_compliance_checklist.md` | [ ] Planned |
| R3.8 | Sync PRD with Actual Providers | MODIFY | `docs/product_requirements.md`      | [ ] Planned |

### External Requirements (User Action Needed)

- [ ] Legal review of Privacy Policy and Terms by qualified professional
- [ ] Data Processing Agreements with third-party providers (GCP, Stripe, MessageBird, Brevo)

---

## R4: Test Coverage + Production Hardening

**Priority**: P1 — Quality Gate  
**Status**: 🔴 Not Started  
**Justification**: 42% line coverage vs 80% target. Zero E2E. Zero integration tests.

### Tasks

| #     | Task                       | Type   | File(s)                                   | Status      |
| ----- | -------------------------- | ------ | ----------------------------------------- | ----------- |
| R4.1  | Auth Controller Tests      | NEW    | `auth.controller.spec.ts`                 | [ ] Planned |
| R4.2  | Profile Controller Tests   | NEW    | `profile.controller.spec.ts`              | [ ] Planned |
| R4.3  | Chat Controller Tests      | NEW    | `chat.controller.spec.ts`                 | [ ] Planned |
| R4.4  | Vault Controller Tests     | NEW    | `vault.controller.spec.ts`                | [ ] Planned |
| R4.5  | Phone Controller Tests     | NEW    | `phone.controller.spec.ts`                | [ ] Planned |
| R4.6  | Chat Gateway Tests         | NEW    | `chat.gateway.spec.ts`                    | [ ] Planned |
| R4.7  | E2E: Auth Flow             | NEW    | `test/e2e/auth-flow.e2e-spec.ts`          | [ ] Planned |
| R4.8  | E2E: Chat Flow             | NEW    | `test/e2e/chat-flow.e2e-spec.ts`          | [ ] Planned |
| R4.9  | E2E: Vault Flow            | NEW    | `test/e2e/vault-flow.e2e-spec.ts`         | [ ] Planned |
| R4.10 | DTO Validation Tests       | NEW    | `auth.dto.spec.ts`, `profile.dto.spec.ts` | [ ] Planned |
| R4.11 | Coverage Verification ≥75% | VERIFY | `pnpm test -- --coverage`                 | [ ] Planned |
| R4.12 | OWASP Top 10 Review        | AUDIT  | Security review + documentation           | [ ] Planned |

---

## Completion Criteria

BeSync is **Tier-1 Market Ready** when ALL of the following are true:

- [ ] Auth: Phone+OTP, Google OAuth, Apple Sign-In all functional
- [ ] Onboarding: Progressive single-question flow with Welcome Screen
- [ ] Core UX: Discover, Photos, Push, Settings, Report/Block functional
- [ ] Legal: Privacy Policy, Terms, Cookie Consent published
- [ ] GDPR: Data export + account deletion endpoints working
- [ ] Tests: ≥75% line coverage, E2E for critical paths
- [ ] Security: OWASP Top 10 review completed
- [ ] Documentation: GDPR checklist current, PRD synced with actual providers

**Post-remediation grade target: A- (Tier-1 Ready)**
