# Deferred Items — Pending Decisions

> **Created**: February 7, 2026
> **Context**: Tier-1 Remediation Sprints R1–R4

---

## 1. Photo Upload Storage Strategy (R2.5/R2.6)

**Status**: ⏸️ Deferred from R2
**Impact**: Users cannot upload profile photos (PhotoStep in onboarding uses placeholder)

### Decision Needed

Which storage backend for user profile photos?

| Option                   | Pros                                        | Cons                                     |
| :----------------------- | :------------------------------------------ | :--------------------------------------- |
| **AWS S3**               | Industry standard, CDN integration, mature  | Separate AWS account needed, CORS config |
| **Google Cloud Storage** | Already on GCP (Firestore), unified billing | Less dating-app precedent                |
| **Supabase Storage**     | Simple API, built-in transforms             | Another service dependency               |
| **Cloudflare R2**        | S3-compatible, no egress fees               | Newer, less tooling                      |

### Requirements

- GDPR-compliant storage (EU region)
- Image resizing/optimization (thumbnails)
- CDN delivery for fast loading
- Content moderation integration (NSFW detection)
- Signed URLs for private photos

### Blocked Components

- `apps/mobile/src/api/photos.ts` (R2.5)
- `services/core-api/src/domains/identity/controllers/photo.controller.ts` (R2.6)
- `PhotoStep.tsx` onboarding step (currently placeholder)

---

## 2. Social Auth SDK Verification (R1 Production)

**Status**: ⚠️ Development-only implementation in production code
**Impact**: Social login tokens are decoded without cryptographic verification

### Current State

- `auth.service.ts` → `verifySocialToken()` uses `decodeJwtPayload()` (base64 decode only)
- No signature verification, no audience check, no issuer validation

### Production Requirements

- **Google**: Install `google-auth-library`, verify with `OAuth2Client.verifyIdToken()`
- **Apple**: Install `apple-signin-auth`, verify with `appleSignin.verifyIdToken()`
- Both require: Client IDs from respective developer consoles

### External Dependencies (User Action)

- [ ] Google OAuth Client ID + Secret (Google Cloud Console)
- [ ] Apple Developer Account + Sign-In with Apple Service ID
- [ ] MessageBird production API key (for Phone OTP)

---

## 3. E2E Integration Tests (R4 Deferred)

**Status**: ⏸️ Deferred from R4
**Impact**: No end-to-end flow validation beyond unit tests

### Scope

- Auth flow E2E (register → verify email → login → refresh → logout)
- Chat flow E2E (match → conversation create → send message → receive)
- Vault flow E2E (create preferences → update → verify discovery filtering)

### Prerequisites

- Running database (Docker Compose or test container)
- Supertest or similar HTTP testing library
- WebSocket test client for chat gateway

---

## 4. OWASP Top 10 Security Review (R4 Deferred)

**Status**: ⏸️ Deferred from R4
**Impact**: No formal security audit against OWASP guidelines

### Scope

- A01: Broken Access Control (JWT guard coverage on all endpoints)
- A02: Cryptographic Failures (password hashing, token security)
- A03: Injection (Prisma parameterized queries — likely safe)
- A04: Insecure Design (rate limiting, account lockout)
- A07: Authentication Failures (brute force protection, token rotation)

---

## Next Steps

These items should be resolved as part of a **Production Readiness** sprint, following the completion of all 4 Tier-1 remediation sprints (R1–R4).
