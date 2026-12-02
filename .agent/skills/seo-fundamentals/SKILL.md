# SEO Fundamentals Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Search engine optimization and web visibility  
> **Updated**: February 5, 2026

---

## Overview

This skill provides SEO best practices for web applications, covering technical SEO, on-page optimization, and structured data implementation.

---

## Technical SEO

### Meta Tags

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <!-- Essential Meta Tags -->
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>BeSync - Slow Dating for Meaningful Connections</title>
    <meta
      name="description"
      content="Find authentic relationships with BeSync's unique slow dating approach. Quality over quantity, intentional connections."
    />

    <!-- Open Graph (Facebook, LinkedIn) -->
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://besync.app" />
    <meta property="og:title" content="BeSync - Slow Dating App" />
    <meta
      property="og:description"
      content="Find authentic relationships with BeSync's unique slow dating approach."
    />
    <meta property="og:image" content="https://besync.app/og-image.jpg" />

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:url" content="https://besync.app" />
    <meta name="twitter:title" content="BeSync - Slow Dating App" />
    <meta name="twitter:description" content="Find authentic relationships with BeSync." />
    <meta name="twitter:image" content="https://besync.app/twitter-card.jpg" />

    <!-- Canonical URL -->
    <link rel="canonical" href="https://besync.app" />

    <!-- Favicon -->
    <link rel="icon" href="/favicon.ico" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  </head>
</html>
```

### Robots.txt

```
# robots.txt
User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /private/

# Sitemap
Sitemap: https://besync.app/sitemap.xml
```

### Sitemap.xml

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://besync.app/</loc>
    <lastmod>2026-02-05</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://besync.app/about</loc>
    <lastmod>2026-02-01</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://besync.app/features</loc>
    <lastmod>2026-02-01</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
</urlset>
```

---

## Structured Data (JSON-LD)

### Organization

```html
<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "BeSync",
    "url": "https://besync.app",
    "logo": "https://besync.app/logo.png",
    "description": "Slow dating app for meaningful connections",
    "sameAs": [
      "https://twitter.com/besyncapp",
      "https://instagram.com/besyncapp",
      "https://linkedin.com/company/besync"
    ],
    "contactPoint": {
      "@type": "ContactPoint",
      "email": "support@besync.app",
      "contactType": "customer support"
    }
  }
</script>
```

### Mobile Application

```html
<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "MobileApplication",
    "name": "BeSync",
    "operatingSystem": ["iOS", "Android"],
    "applicationCategory": "LifestyleApplication",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD"
    },
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.8",
      "ratingCount": "1250"
    }
  }
</script>
```

### FAQ Page

```html
<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What is slow dating?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Slow dating focuses on quality over quantity, encouraging meaningful conversations and intentional connections rather than rapid swiping."
        }
      },
      {
        "@type": "Question",
        "name": "How does BeSync verify users?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "BeSync uses phone verification and photo verification to ensure all users are real people."
        }
      }
    ]
  }
</script>
```

---

## Performance & Core Web Vitals

### Optimization Checklist

- [ ] Images: Use WebP/AVIF with lazy loading
- [ ] Fonts: Preload critical fonts, use `font-display: swap`
- [ ] CSS: Inline critical CSS, defer non-critical
- [ ] JavaScript: Defer non-essential scripts
- [ ] Caching: Set proper cache headers

### Image Optimization

```html
<!-- Responsive images with WebP -->
<picture>
  <source
    type="image/webp"
    srcset="image-480.webp 480w, image-800.webp 800w, image-1200.webp 1200w"
    sizes="(max-width: 600px) 480px, 800px"
  />
  <img src="image-800.jpg" alt="Descriptive alt text" loading="lazy" width="800" height="600" />
</picture>
```

### Font Loading

```html
<!-- Preload critical fonts -->
<link
  rel="preload"
  href="/fonts/inter-v12-latin-regular.woff2"
  as="font"
  type="font/woff2"
  crossorigin
/>

<style>
  @font-face {
    font-family: 'Inter';
    src: url('/fonts/inter-v12-latin-regular.woff2') format('woff2');
    font-display: swap;
  }
</style>
```

---

## URL Structure

### Best Practices

```
✅ Good URLs:
https://besync.app/features
https://besync.app/blog/slow-dating-guide
https://besync.app/help/getting-started

❌ Bad URLs:
https://besync.app/page?id=123
https://besync.app/features.php
https://besync.app/post/12345/view
```

### Redirects

```nginx
# nginx.conf
# 301 for permanent redirects
location /old-page {
    return 301 /new-page;
}

# Trailing slash normalization
location ~ ^(.+)/$ {
    return 301 $1;
}
```

---

## Content SEO

### Heading Structure

```html
<h1>BeSync - Slow Dating for Meaningful Connections</h1>
<h2>How It Works</h2>
<h3>Create Your Profile</h3>
<h3>Get Verified</h3>
<h3>Connect Intentionally</h3>
<h2>Why Slow Dating?</h2>
<h3>Quality Over Quantity</h3>
<h3>Authentic Connections</h3>
```

### Internal Linking

- Link to related content with descriptive anchor text
- Use breadcrumbs for navigation hierarchy
- Include contextual links in content

---

## International SEO

### Hreflang Tags

```html
<link rel="alternate" hreflang="en" href="https://besync.app/" />
<link rel="alternate" hreflang="tr" href="https://besync.app/tr/" />
<link rel="alternate" hreflang="de" href="https://besync.app/de/" />
<link rel="alternate" hreflang="x-default" href="https://besync.app/" />
```

### Language-Specific URLs

```
https://besync.app/        (English - default)
https://besync.app/tr/     (Turkish)
https://besync.app/de/     (German)
```

---

## App Store Optimization (ASO)

For BeSync mobile apps:

### App Title

- Include main keyword (dating)
- Keep under 30 characters
- Example: "BeSync - Slow Dating"

### App Description

- First 250 characters are crucial
- Include keywords naturally
- Highlight unique features

### Keywords (iOS)

- Use all 100 characters
- Separate with commas
- No spaces after commas

---

## BeSync SEO Priorities

### Landing Page Focus

1. **Slow dating** positioning
2. **Meaningful connections** messaging
3. **Anti-dopamine** differentiation
4. **Trust and verification** emphasis

### Content Strategy

- Blog posts about intentional dating
- Success stories (with permission)
- Dating advice aligned with values
- Comparison with traditional apps

---

## Quick Reference

| Element | Purpose |
|:--------|:--------|
| `<title>` | Page title (50-60 chars) |
| `<meta description>` | Summary (150-160 chars) |
| `<link rel="canonical">` | Canonical URL |
| `robots.txt` | Crawler instructions |
| `sitemap.xml` | Page index |

### Essential Meta Tags
```html
<meta name="description" content="...">
<meta property="og:title" content="...">
<meta property="og:image" content="...">
```

### Code Example
```typescript
// Next.js SEO component
export const metadata: Metadata = {
  title: 'BeSync - Slow Dating',
  description: 'Find meaningful connections',
  openGraph: { images: ['/og-image.jpg'] },
};
```
