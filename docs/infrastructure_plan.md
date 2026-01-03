# TrueMatch — Infrastructure & Scaling Plans

> **Last Updated**: January 3, 2026  
> **Purpose**: Serverless architecture guide, cost optimization, and emergency scaling procedures

---

## 🏗️ Serverless Architecture (Cloud Run)

### Why Serverless?

| Benefit | Description |
|---------|-------------|
| **Pay-per-use** | Only pay when code runs, €0 when idle |
| **Auto-scaling** | Handles 0 → 1M users automatically |
| **No server management** | Google manages infrastructure |
| **Cost predictable** | Billing alerts prevent surprises |

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    TrueMatch Serverless Stack                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐        │
│   │   Web App   │    │  iOS App    │    │ Android App │        │
│   │   (React)   │    │ (Expo/RN)   │    │ (Expo/RN)   │        │
│   └──────┬──────┘    └──────┬──────┘    └──────┬──────┘        │
│          │                  │                  │                │
│          └──────────────────┼──────────────────┘                │
│                             │                                    │
│                    ┌────────▼────────┐                          │
│                    │   Cloud CDN     │  ← Static assets         │
│                    └────────┬────────┘                          │
│                             │                                    │
│                    ┌────────▼────────┐                          │
│                    │   Cloud Run     │  ← NestJS API (Serverless)│
│                    │   (Auto-scale)  │                          │
│                    └────────┬────────┘                          │
│                             │                                    │
│          ┌──────────────────┼──────────────────┐                │
│          │                  │                  │                 │
│   ┌──────▼──────┐   ┌───────▼──────┐   ┌──────▼──────┐         │
│   │  Cloud SQL  │   │  Memorystore │   │   Cloud    │          │
│   │ (PostgreSQL)│   │   (Redis)    │   │  Storage   │          │
│   └─────────────┘   └──────────────┘   └────────────┘          │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 💰 Cost Tiers & Billing Alerts

### Cost Projection by User Scale

| Users | Cloud Run | Cloud SQL | Redis | Storage | CDN | **Total/mo** |
|-------|-----------|-----------|-------|---------|-----|--------------|
| 0-100 (Dev) | €5 | €10 | €0 | €1 | €0 | **€16** |
| 100-1K | €20 | €30 | €20 | €5 | €2 | **€77** |
| 1K-5K | €50 | €50 | €30 | €15 | €5 | **€150** |
| 5K-10K | €100 | €80 | €40 | €30 | €10 | **€260** |
| 10K-50K | €300 | €150 | €60 | €80 | €30 | **€620** |
| 50K-100K | €600 | €300 | €100 | €200 | €80 | **€1,280** |

### Billing Alerts (MUST SET UP)

| Alert Level | Threshold | Action |
|-------------|-----------|--------|
| 🟢 Info | €50/month | Monitor |
| 🟡 Warning | €100/month | Review usage |
| 🟠 Caution | €200/month | Optimize resources |
| 🔴 Critical | €500/month | Scale down if unexpected |
| ⛔ Emergency | €1,000/month | Trigger emergency plan |

### How to Set Up Alerts

```bash
# Google Cloud Budget Alert Setup
gcloud billing budgets create \
  --billing-account=BILLING_ACCOUNT_ID \
  --display-name="TrueMatch Monthly Budget" \
  --budget-amount=500EUR \
  --threshold-rules=percent=50,basis=CURRENT_SPEND \
  --threshold-rules=percent=90,basis=CURRENT_SPEND \
  --threshold-rules=percent=100,basis=CURRENT_SPEND \
  --notification-channels=YOUR_EMAIL
```

---

## 🚨 Emergency Scale-Down Plan

### Trigger Conditions

| Condition | Threshold | Response |
|-----------|-----------|----------|
| Cost spike | >200% of expected | Investigate immediately |
| DDoS attack | >10K req/sec sustained | Enable Cloud Armor |
| Viral growth | >10K signups/day | Assess if sustainable |
| Database overload | >80% CPU for 1 hour | Scale or optimize |

### Scale-Down Procedures

#### Level 1: Optimize (No User Impact)

```yaml
Actions:
  - Enable Cloud Run min instances: 0 (scale to zero when idle)
  - Reduce Cloud SQL tier temporarily
  - Enable aggressive caching in Redis
  - Compress all images to WebP
  - Clean up unused storage
  
Time to implement: 1-2 hours
Expected savings: 20-40%
```

#### Level 2: Reduce (Minimal User Impact)

```yaml
Actions:
  - Disable non-essential background jobs
  - Reduce real-time sync frequency
  - Limit photo uploads per user/day
  - Enable rate limiting (stricter)
  - Defer AI processing to off-peak
  
Time to implement: 2-4 hours
Expected savings: 40-60%
```

#### Level 3: Restrict (Visible User Impact)

```yaml
Actions:
  - Enable waitlist for new signups
  - Limit daily active features
  - Reduce video quality
  - Disable Video Speed Dating temporarily
  - Show "High demand" message
  
Time to implement: 1-2 hours
Expected savings: 60-80%
User notification: Required
```

#### Level 4: Emergency (Last Resort)

```yaml
Actions:
  - Enable maintenance mode
  - Stop all new signups
  - Reduce to read-only mode
  - Investigate root cause
  - Prepare communication to users
  
Time to implement: 30 minutes
Expected savings: 95%
User notification: Critical
```

### Recovery Checklist

- [ ] Identify root cause of overspend
- [ ] Document incident and response
- [ ] Create prevention plan
- [ ] Gradually restore services
- [ ] Monitor closely for 48 hours
- [ ] Update budget alerts if needed

---

## 📊 Resource Optimization Strategies

### Image Optimization

| Strategy | Savings | Implementation |
|----------|---------|----------------|
| WebP conversion | 25-35% storage | Sharp/ImageMagick on upload |
| Lazy loading | Bandwidth | Frontend components |
| Responsive images | 40% bandwidth | srcset with multiple sizes |
| CDN caching | 90% origin load | Cloud CDN TTL settings |
| Thumbnail generation | 60% bandwidth | Generate on upload |

### Database Optimization

| Strategy | Impact | Priority |
|----------|--------|----------|
| Connection pooling | 50% fewer connections | High |
| Read replicas | Distribute read load | Medium |
| Query optimization | Faster response | High |
| Index management | 10x faster queries | High |
| Partitioning | Scale to millions | Low (future) |

### API Optimization

| Strategy | Impact | Priority |
|----------|--------|----------|
| Response caching | 80% fewer DB calls | High |
| Pagination | Smaller payloads | High |
| GraphQL (optional) | Fetch only needed data | Medium |
| Compression (gzip) | 70% smaller responses | High |
| Rate limiting | Prevent abuse | High |

---

## 🔧 Infrastructure Runbooks

### Daily Checks

- [ ] Review Cloud Monitoring dashboard
- [ ] Check error rates (<1% target)
- [ ] Verify backup completion
- [ ] Review security alerts

### Weekly Checks

- [ ] Analyze cost trends
- [ ] Review slow queries
- [ ] Check storage growth
- [ ] Update dependencies if needed

### Monthly Checks

- [ ] Full cost analysis
- [ ] Capacity planning review
- [ ] Security audit
- [ ] Backup restoration test

---

## Version History

| Date | Changes |
|------|---------|
| 2026-01-03 | Initial infrastructure plan created |
