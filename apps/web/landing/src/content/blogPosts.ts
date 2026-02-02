// Blog post data structure and content
// Static MDX-style blog with TypeScript

export interface BlogPost {
  slug: string
  title: string
  excerpt: string
  content: string
  author: string
  date: string
  readingTime: string
  category: 'transparency' | 'ethics' | 'product' | 'culture'
  featured?: boolean
  coverImage?: string
}

// Blog posts collection
export const blogPosts: BlogPost[] = [
  {
    slug: 'why-dating-apps-auto-renew',
    title: 'Why Dating Apps Auto-Renew (And Why We Don\'t)',
    excerpt: 'The subscription trap is real. Here\'s how the industry profits from your forgetfulness—and our commitment to breaking that pattern.',
    content: `
# Why Dating Apps Auto-Renew (And Why We Don't)

Every month, millions of people get charged for dating apps they forgot they signed up for. It's not a bug—it's a feature. A very profitable one.

## The Industry Standard: Designed to Forget

Major dating platforms have perfected the art of the "subscription trap":

- **Buried cancellation flows**: It takes 3 clicks to subscribe, 12 to cancel
- **Auto-renewal by default**: Often hidden in terms of service
- **Retention dark patterns**: "Are you SURE you want to be alone?"

According to Consumer Reports, dating apps account for 23% of all subscription complaints filed with the FTC.

## Why This Works (For Them)

The math is simple: a user who forgets about their subscription for 6 months is worth 6x more than an engaged user who cancels when they find a match.

This creates a perverse incentive: **the less useful your app is, the more money you make**.

## The BeSync Difference

We're building something different:

1. **No auto-renewal**: Your subscription ends when it ends
2. **Clear renewal reminders**: 7 days before any charge
3. **One-click cancellation**: In the app, not hidden in settings
4. **Success means you leave**: We want you to find your person

## Our Business Model Alignment

When you succeed, we succeed. Our referral program means happy users bring more users. We don't need to trap you—we need to help you.

---

*This is what "different by design" actually means.*
    `,
    author: 'BeSync Team',
    date: '2026-02-02',
    readingTime: '4 min read',
    category: 'transparency',
    featured: true,
  },
  {
    slug: 'hidden-cost-of-free-dating-apps',
    title: 'The Hidden Cost of "Free" Dating Apps',
    excerpt: 'If you\'re not paying for the product, you ARE the product. Here\'s what your "free" dating app is really costing you.',
    content: `
# The Hidden Cost of "Free" Dating Apps

"It's free!" they say. But nothing is truly free. When you're not the customer, you're the product.

## What "Free" Really Means

Every swipe, every message, every moment you spend on a "free" dating app generates data:

- **Behavioral data**: When you're most active, who you like, how long you look
- **Preference data**: Your type, your dealbreakers, your desires
- **Location data**: Where you live, work, and spend time
- **Network data**: Who your friends are, who you've matched with

This data is worth billions. In 2024, Match Group (Tinder, Hinge, OkCupid) generated $3.5 billion in revenue—much of it from advertising and data partnerships.

## The Real Price

### Your Attention
Free apps are designed to maximize engagement, not matches. Features like infinite swipe and gamified interactions are addiction mechanics, not matchmaking tools.

### Your Privacy
Dating app data breaches have exposed millions of users' most intimate information. In 2023 alone, three major platforms suffered breaches.

### Your Mental Health
Studies link excessive dating app use to decreased self-esteem, increased anxiety, and "dating app fatigue."

## A Different Model

At BeSync, we believe the only sustainable model is one where:

- **You're the customer, not the product**
- **Your data stays yours**
- **Success means connection, not engagement**

We charge a fair price because we work for you, not advertisers.

---

*Your love life shouldn't subsidize ad networks.*
    `,
    author: 'BeSync Team',
    date: '2026-01-28',
    readingTime: '5 min read',
    category: 'transparency',
  },
  {
    slug: 'why-we-never-show-ads',
    title: 'Why We\'ll Never Show You Ads',
    excerpt: 'Advertising creates misaligned incentives. Here\'s why BeSync will always be ad-free.',
    content: `
# Why We'll Never Show You Ads

This isn't a temporary policy. It's a permanent commitment. Here's why.

## The Ad Model Problem

When a dating app shows you ads, three problems emerge:

### 1. Attention Extraction
Ad revenue = time spent × impressions. This means the app is incentivized to keep you scrolling, not to help you find someone.

### 2. Data Commodification
Advertisers pay for targeting. The more they know about you, the more they'll pay. Your romantic preferences become a product.

### 3. Trust Erosion
When you see an ad for "singles in your area" or "dating coaches," you start to wonder: is this recommendation from the algorithm, or from the highest bidder?

## The BeSync Commitment

We will **never**:

- Show advertisements of any kind
- Sell or share your data with advertisers
- Use your dating preferences for marketing
- Partner with brands for "sponsored matches"

## How We Make Money Instead

Simple: **you pay us directly**.

- Transparent pricing
- One subscription tier (no pay-to-win)
- No upsells, no dark patterns

When you're the customer, we work for you.

## This Is Our Competitive Advantage

Being ad-free isn't a sacrifice—it's a feature. It means:

- Cleaner, faster interface
- Complete privacy
- Aligned incentives
- Your trust, maintained

---

*The things that matter can't have a price tag hovering over them.*
    `,
    author: 'BeSync Team',
    date: '2026-01-25',
    readingTime: '4 min read',
    category: 'ethics',
    featured: true,
  },
]

// Helper functions
export const getFeaturedPosts = (): BlogPost[] => 
  blogPosts.filter(post => post.featured)

export const getPostBySlug = (slug: string): BlogPost | undefined => 
  blogPosts.find(post => post.slug === slug)

export const getPostsByCategory = (category: BlogPost['category']): BlogPost[] => 
  blogPosts.filter(post => post.category === category)

export const getAllCategories = (): BlogPost['category'][] => 
  [...new Set(blogPosts.map(post => post.category))]
