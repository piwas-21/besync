# Deferred Items — Pending Decisions

> **Created**: February 7, 2026
> **Context**: Tier-1 Remediation Sprints R1–R2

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

## Next Steps

These items should be resolved after R3 (GDPR) and R4 (Testing) sprints are complete, as part of a **Production Readiness** sprint.
