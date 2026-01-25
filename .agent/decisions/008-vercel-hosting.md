# ADR-008: Vercel Hosting for Landing Page

> **Status**: ✅ Approved  
> **Date**: January 25, 2026  
> **Decision Makers**: Emre Dursun (Founder)  
> **Category**: Infrastructure — Hosting

---

## Context

BeSync landing page (`apps/web/landing/`) needs production hosting. The page is built with:

- React 19 + Vite + TypeScript
- i18n support (tr/nl/fr)
- Firebase for waitlist functionality

Multiple hosting options were evaluated for the frontend landing page.

---

## Decision

**Host the BeSync landing page on Vercel.**

---

## Evaluation Matrix

| Criteria                      | Vercel       | Firebase Hosting | Netlify      | GCP Cloud Run  |
| ----------------------------- | ------------ | ---------------- | ------------ | -------------- |
| **Vite Support**              | ✅ Native    | ✅ Static        | ✅ Native    | 🔄 Container   |
| **Edge CDN**                  | ✅ Global    | ✅ Global        | ✅ Global    | 🔄 Configure   |
| **Deploy Speed**              | ✅ ~30s      | ✅ ~60s          | ✅ ~45s      | 🔄 ~120s       |
| **GitHub Integration**        | ✅ Excellent | ✅ Good          | ✅ Excellent | 🔄 Cloud Build |
| **Preview Deploys**           | ✅ Automatic | ❌ Manual        | ✅ Automatic | ❌ Manual      |
| **Custom Domain**             | ✅ Free SSL  | ✅ Free SSL      | ✅ Free SSL  | ✅ Free SSL    |
| **Cost (Hobby)**              | ✅ Free      | ✅ Free          | ✅ Free      | 🔄 ~$5/mo      |
| **Analytics**                 | ✅ Built-in  | 🔄 Firebase      | 🔄 Separate  | ❌ None        |
| **DX (Developer Experience)** | ✅ Best      | ✅ Good          | ✅ Good      | 🔄 Complex     |

---

## Rationale

1. **Best Vite/React Support**: Vercel is built by the creators of Next.js and has first-class Vite support
2. **Preview Deployments**: Every PR gets a preview URL — essential for design reviews
3. **Edge Functions Ready**: If we need server-side features later, Edge Functions are available
4. **Zero Configuration**: Vite projects deploy with zero config
5. **Analytics Included**: Vercel Analytics for Core Web Vitals monitoring

---

## Analytics Decision

**Firebase Analytics** selected over GA4:

| Factor       | Decision                             |
| ------------ | ------------------------------------ |
| Integration  | Already using Firebase for waitlist  |
| Single SDK   | Unified tracking across web → mobile |
| Privacy      | Firebase allows EU-only data storage |
| Future-proof | Same analytics in React Native app   |

---

## Branching Strategy (GitFlow)

**Production-grade deployment pipeline:**

| Branch      | Environment | Domain               | Auto-Deploy |
| ----------- | ----------- | -------------------- | ----------- |
| `main`      | Production  | `besync.app`         | ✅ On push  |
| `develop`   | Staging     | `staging.besync.app` | ✅ On push  |
| `feature/*` | Preview     | `*.vercel.app`       | ✅ On PR    |

**Workflow:**

```
feature/xyz → develop (PR + review)
develop → main (Manual merge when production-ready)
main → besync.app (Auto-deploy)
```

**Protection Rules (GitHub):**

- `main`: Require PR, 1 approval, status checks
- `develop`: Auto-merge allowed for bot PRs

---

## Implementation

```bash
# Install Vercel CLI (optional)
npm i -g vercel

# Deploy from apps/web/landing
cd apps/web/landing
vercel --prod
```

**Vercel Project Settings**:

- Framework Preset: Vite
- Build Command: `pnpm build`
- Output Directory: `dist`
- Root Directory: `apps/web/landing`

---

## Consequences

### Positive

- Instant deployments on every push
- Automatic preview URLs for PRs
- Built-in performance monitoring
- Zero-config SSL

### Negative

- Vendor lock-in to Vercel platform
- Limited to their edge network (though excellent)

### Neutral

- Backend (core-api, ai-service) will still run on GCP Cloud Run
- Hybrid hosting: Vercel for frontend, GCP for backend

---

## References

- [ADR-007: Architecture v1.0 Lite](./007-architecture-versioning-restructure.md)
- [Vercel Documentation](https://vercel.com/docs)
- [Firebase Analytics](https://firebase.google.com/docs/analytics)
