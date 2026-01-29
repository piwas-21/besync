# Production Monitoring Setup Guide

**Status:** Ready for deployment  
**Date:** January 29, 2026

---

## Overview

This guide provides step-by-step instructions for setting up production monitoring for the BeSync landing page, including Google Analytics 4 and Core Web Vitals tracking.

---

## 1. Google Analytics 4 Setup

### Step 1: Create GA4 Property

1. Go to [Google Analytics](https://analytics.google.com)
2. Click **Admin** (bottom left gear icon)
3. Under **Property**, click **Create Property**
4. Enter:
   - **Property name:** BeSync Landing Page
   - **Time zone:** Europe/Amsterdam
   - **Currency:** EUR (€)
5. Click **Next** and complete business information
6. Choose **Web** as platform
7. Enter **Stream name:** besync.app
8. Enter **Stream URL:** https://besync.app
9. Click **Create stream**

### Step 2: Get Measurement ID

1. After creating the stream, copy the **Measurement ID** (format: `G-XXXXXXXXXX`)
2. Save this for the next steps

### Step 3: Configure Environment Variable

1. In your landing page project, create/edit `.env.local`:

```bash
VITE_GA4_MEASUREMENT_ID=G-XXXXXXXXXX
```

2. **NEVER commit `.env.local` to git** (already in .gitignore)

### Step 4: Add GA4 Script to HTML

Add to `index.html` in the `<head>`, after the theme initialization script:

```html
<!-- Google Analytics 4 -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag() {
    dataLayer.push(arguments);
  }
  gtag('js', new Date());
  gtag('config', 'G-XXXXXXXXXX', {
    send_page_view: true,
  });
</script>
```

**Replace `G-XXXXXXXXXX` with your actual Measurement ID.**

---

## 2. Core Web Vitals Integration

### Step 1: Install web-vitals Package

```bash
cd apps/web/landing
pnpm add web-vitals
```

### Step 2: Initialize in Main Entry Point

Edit `src/main.tsx` to import and initialize Web Vitals:

```typescript
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { initWebVitals } from './lib/webVitals';

// Initialize Core Web Vitals tracking
if (import.meta.env.PROD) {
  initWebVitals();
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

### Step 3: Verify Tracking

1. Build and run in production mode:

```bash
pnpm run build
pnpm run preview
```

2. Open browser DevTools > Console
3. Should see Web Vitals logs (if in dev mode)
4. Check GA4 Real-Time reports for events

---

## 3. View Metrics in Google Analytics

### Real-Time Monitoring

1. Go to **Analytics > Reports > Realtime**
2. You should see:
   - Active users
   - Page views
   - Events (including Web Vitals)

### Core Web Vitals Custom Report

1. Go to **Analytics > Explore**
2. Create **Blank exploration**
3. Add dimensions:
   - Event name
   - Page path
4. Add metrics:
   - Event count
   - Average value
5. Filter by **Event category = "Web Vitals"**

### Recommended Alerts

Set up alerts for poor performance:

1. Go to **Admin > Property > Custom alerts**
2. Create alerts for:
   - **CLS > 0.25** (Poor)
   - **LCP > 4000ms** (Poor)
   - **FID > 300ms** (Poor)

---

## 4. Monitoring Dashboard

### Key Metrics to Track

| Metric                             | Good    | Needs Improvement | Poor     |
| :--------------------------------- | :------ | :---------------- | :------- |
| **LCP** (Largest Contentful Paint) | ≤ 2.5s  | 2.5s - 4s         | > 4s     |
| **FID** (First Input Delay)        | ≤ 100ms | 100ms - 300ms     | > 300ms  |
| **CLS** (Cumulative Layout Shift)  | ≤ 0.1   | 0.1 - 0.25        | > 0.25   |
| **FCP** (First Contentful Paint)   | ≤ 1.8s  | 1.8s - 3s         | > 3s     |
| **TTFB** (Time to First Byte)      | ≤ 800ms | 800ms - 1800ms    | > 1800ms |

### Current Baseline (Pre-deployment)

| Metric        | Value  | Status                            |
| :------------ | :----- | :-------------------------------- |
| **FCP**       | 488ms  | ✅ Excellent                      |
| **Page Load** | 1042ms | ✅ Fast                           |
| **CLS**       | 0.178  | ⚠️ Needs Improvement (acceptable) |

**Goal:** Monitor if CLS improves to < 0.1 after font preloading and min-height optimizations.

---

## 5. Deployment Checklist

Before deploying to production:

- [ ] GA4 Measurement ID added to `.env.local` (or Vercel environment variables)
- [ ] GA4 script added to `index.html`
- [ ] `web-vitals` package installed (`pnpm add web-vitals`)
- [ ] Web Vitals initialized in `main.tsx`
- [ ] Test in production build (`pnpm run build && pnpm run preview`)
- [ ] Verify events appear in GA4 Real-Time
- [ ] Create custom Web Vitals report in GA4
- [ ] Set up performance alerts

---

## 6. Vercel Deployment (Recommended)

If deploying to Vercel, add environment variable:

1. Go to **Vercel Project Settings**
2. Navigate to **Environment Variables**
3. Add:
   - **Key:** `VITE_GA4_MEASUREMENT_ID`
   - **Value:** `G-XXXXXXXXXX`
   - **Environment:** Production, Preview, Development

Vercel will automatically inject this during build.

---

## 7. Troubleshooting

### Events Not Showing in GA4

**Issue:** Web Vitals events not appearing in Google Analytics.

**Solutions:**

1. Verify Measurement ID is correct
2. Check browser console for errors
3. Ensure `gtag` script loads before `webVitals.ts`
4. Check Network tab for analytics requests
5. Wait 24-48 hours for data (Real-time should show immediately)

### High CLS in Production

**Issue:** CLS higher than expected in production.

**Solutions:**

1. Verify font preloading is working (`<link rel="preload">`)
2. Check if `min-height` is applied to Hero title
3. Ensure all images have explicit `width` and `height`
4. Monitor which pages have high CLS (GA4 custom report)

---

## 8. Next Steps Post-Launch

**Week 1:**

- Monitor Real-Time dashboard daily
- Check for any performance regressions
- Gather baseline metrics from real users

**Month 1:**

- Analyze Web Vitals trends
- Compare mobile vs desktop performance
- Identify slow pages/routes
- Consider further CLS optimization if > 0.2

**Ongoing:**

- Set monthly performance review
- Iterate based on user data
- Test new features' impact on vitals

---

## Useful Links

- [Google Analytics 4](https://analytics.google.com)
- [Web Vitals Documentation](https://web.dev/vitals/)
- [web-vitals npm package](https://www.npmjs.com/package/web-vitals)
- [Google Search Console - Core Web Vitals](https://search.google.com/search-console)

---

**Setup Complete!** 🎉

Your landing page now has production-grade monitoring. Deploy with confidence and track real user performance metrics.
