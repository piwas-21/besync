# BeSync Dating App - Development Setup

## 🚀 Quick Start

### Prerequisites

Ensure you have the following installed:

- **Node.js** 20+ LTS ([Download](https://nodejs.org/))
- **pnpm** 8+ (`npm install -g pnpm`)
- **Docker Desktop** ([Download](https://www.docker.com/products/docker-desktop))
- **Git** ([Download](https://git-scm.com/))
- **VS Code** (recommended) ([Download](https://code.visualstudio.com/))

### Initial Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Copy environment template (when available)
# cp .env.example .env.local

# 3. Start development server (when ready)
# pnpm dev
```

## 📁 Monorepo Structure

This project uses a monorepo structure with pnpm workspaces and Turborepo:

```
├── apps/
│   ├── web/           → React web app (Vite + TypeScript)
│   ├── mobile/        → React Native app (Expo)
│   └── api/           → NestJS backend
├── packages/
│   ├── shared-types/  → Shared TypeScript types
│   ├── shared-utils/  → Common utilities
│   └── ui-kit/        → Shared UI components
└── services/
    └── ml-service/    → Python ML service
```

## 🛠️ Development Commands

```bash
# Install dependencies for all packages
pnpm install

# Run all apps in development mode
pnpm dev

# Build all apps for production
pnpm build

# Run tests across all packages
pnpm test

# Lint all code
pnpm lint

# Format code with Prettier
pnpm format

# Clean all build artifacts
pnpm clean
```

## 🔧 Working with Individual Apps

```bash
# Work on web app only
cd apps/web
pnpm dev

# Work on mobile app
cd apps/mobile
pnpm start

# Work on API
cd apps/api
pnpm dev
```

## 📚 Documentation

All planning and architecture docs are in [`docs/`](../docs/):

- **[product_requirements.md](../docs/product_requirements.md)** - Complete PRD
- **[implementation_plan.md](../docs/implementation_plan.md)** - Tech stack & architecture
- **[project_documentation.md](../docs/project_documentation.md)** - Project history

## 🌍 Environment Variables

Each app will have its own `.env.local` file (not committed to Git):

```bash
# apps/web/.env.local
VITE_API_URL=http://localhost:3001

# apps/api/.env.local
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
JWT_SECRET=...
```

## 🐳 Docker Development

```bash
# One-time: the compose stack has no built-in passwords
cp infrastructure/docker/.env.example infrastructure/docker/.env   # then replace the change-me-* values

# Start database and Redis
docker compose -f infrastructure/docker/docker-compose.yml up -d

# Stop services
docker compose -f infrastructure/docker/docker-compose.yml down
```

## 📝 Code Style

We use:
- **ESLint** for linting
- **Prettier** for formatting
- **TypeScript** for type safety

VS Code will auto-format on save if you have the Prettier extension.

## 🚦 Git Workflow

```bash
# Create feature branch
git checkout -b feature/my-feature

# Make changes and commit
git add .
git commit -m "feat: add amazing feature"

# Push and create PR
git push origin feature/my-feature
```

### Commit Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` new feature
- `fix:` bug fix
- `docs:` documentation changes
- `style:` formatting changes
- `refactor:` code refactoring
- `test:` adding tests
- `chore:` maintenance tasks

## 📞 Need Help?

- Check the [docs/](../docs/) folder for detailed documentation
- Review the [implementation plan](../docs/implementation_plan.md)

---

**Ready to start building BeSync! 🚀**
