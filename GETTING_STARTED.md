# BeSync - Getting Started Guide

## 🚀 Immediate Next Steps (This Week)

### 1. Initialize Git Repository

```bash
cd D:\ProfesionalDevelopment\AntigravityProjects\besync

# Initialize Git
git init

# Add all files
git add .

# First commit
git commit -m "feat: initial BeSync project setup"

# Create GitHub repository and push
git remote add origin https://github.com/YOUR_USERNAME/besync.git
git branch -M main
git push -u origin main
```

### 2. Apply for Google Cloud Credits

**Get €300 free credits:**

1. Go to: https://cloud.google.com/free
2. Create account / sign in
3. Activate free trial (€300 credit, 90 days)
4. Set up billing (required but won't charge during trial)
5. Create project: `BeSync-production`
6. Enable required APIs:
   - Cloud SQL Admin API
   - Cloud Storage API
   - Cloud Run API
   - Memorystore for Redis API

**Google Cloud Startup Program (€2,000-100K credits):**

- Apply at: https://cloud.google.com/startup
- Requires: Business email, website (use besync.app)

### 3. Install Development Tools

```bash
# Install Node.js 20 LTS
# Download from: https://nodejs.org/

# Install pnpm globally
npm install -g pnpm

# Verify installations
node --version  # Should be v20.x.x
pnpm --version  # Should be 8.x.x

# Install project dependencies
pnpm install
```

### 4. Set Up Development Database (Local)

**Option A: Docker (Recommended)**

```bash
# Create docker-compose.yml in project root
# Then run:
docker-compose up -d

# This starts PostgreSQL + Redis locally
```

**Option B: Install Locally**

- PostgreSQL 15: https://www.postgresql.org/download/windows/
- Redis: https://redis.io/docs/getting-started/installation/install-redis-on-windows/

---

## 📋 Planning Phase (Weeks 1-2)

### Week 1: Database & Design

- [x] Design database schema ✅
- [ ] Create Prisma schema file
- [ ] Set up database migrations
- [ ] Create UI/UX wireframes in Figma

### Week 2: Environment Setup

- [ ] Configure development environment
- [ ] Set up ESLint + Prettier
- [ ] Create first API endpoint (health check)
- [ ] Plan Sprint 1 tasks

---

## 🎨 UI/UX Wireframes (Figma)

### Pages to Design

1. **Authentication**
   - Login screen
   - Sign up flow (multi-step)
   - Phone verification

2. **Onboarding**
   - Profile creation (5 steps)
   - Photo upload
   - Preferences selection

3. **Main App**
   - Swipe/Discovery screen
   - Matches list
   - Chat interface
   - User profile view

4. **Unique Features**
   - Attraction score dashboard
   - Time tracker view
   - Games interface
   - Closeness indicator UI

### Figma Setup

1. Create account: https://figma.com
2. Install desktop app (optional)
3. Create new project: "BeSync UI/UX"
4. Use design system / component library

**Recommended:**

- Study Tinder, Hinge, Bumble UI
- Modern dating app color schemes
- Mobile-first design

---

## 📝 Development Kickoff Checklist

### Before Writing Code

- [ ] Git initialized and pushed to GitHub
- [ ] Google Cloud account created
- [ ] Development tools installed
- [ ] Database schema finalized
- [ ] UI wireframes complete (at least core screens)
- [ ] Sprint 1 tasks defined

### First Sprint Goals

**Sprint 1 (2 weeks): Authentication & Basic Profile**

- [ ] User registration API
- [ ] Login API with JWT
- [ ] Phone verification (Twilio)
- [ ] Profile creation endpoint
- [ ] Photo upload to Cloud Storage
- [ ] Basic React web app skeleton

---

## 🔗 Important Links

| Resource           | URL                               |
| ------------------ | --------------------------------- |
| Domain (Product)   | https://besync.app/               |
| Domain (Community) | https://besync.club/              |
| GitHub             | _Create repository_               |
| Google Cloud       | https://console.cloud.google.com/ |
| Figma              | https://figma.com                 |
| Prisma Docs        | https://www.prisma.io/docs        |
| NestJS Docs        | https://docs.nestjs.com           |

---

## 💡 Tips for Success

1. **Start Small** - Don't try to build all 14 features at once
2. **Test Early** - Write tests from day 1
3. **Document** -Comment complex logic
4. **Use AI** - Leverage ChatGPT/Claude for code reviews
5. **Stay Consistent** - Daily commits, even small progress

---

**Ready to build BeSync!** 🚀

Next step: Initialize Git and apply for Google Cloud credits!
