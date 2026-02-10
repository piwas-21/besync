# Deferred Items — Resolution Log

> **Created**: February 7, 2026  
> **Updated**: February 10, 2026  
> **Context**: Tier-1 Remediation Sprints R1–R4

---

## ✅ All Items Resolved

All 4 original deferred items have been resolved through Production Readiness sprints (PR-1 through PR-4).

| #   | Item                             | Resolution                                                                 | Sprint | Date       |
| :-- | :------------------------------- | :------------------------------------------------------------------------- | :----- | :--------- |
| 1   | **Photo Upload Storage**         | Cloudflare R2 integrated (presigned URLs, CDN delivery)                    | PR-3   | 2026-02-09 |
| 2   | **Social Auth SDK Verification** | Cryptographic verification via `google-auth-library` + `apple-signin-auth` | PR-4   | 2026-02-09 |
| 3   | **E2E Integration Tests**        | 31 E2E tests added (Auth 16, Vault 9, Chat 6)                              | PR-1   | 2026-02-08 |
| 4   | **OWASP Security Review**        | Security headers, rate limiting, input sanitization                        | PR-2   | 2026-02-08 |

### Remaining External Dependencies (Manual Setup)

- [ ] Cloudflare R2 Bucket — create at Cloudflare dashboard, set `R2_*` env vars
- [ ] Google OAuth Client ID — create at Google Cloud Console, set `GOOGLE_CLIENT_ID`
- [ ] Apple Sign-In Service ID — configure at Apple Developer Portal, set `APPLE_CLIENT_ID`

---

> **Next Steps**: These items are resolved. New feature work follows [strategic_roadmap.md](../../docs/strategic_roadmap.md).
