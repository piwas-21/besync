# BeSync
Dating app for people seeking a serious relationship ("Don't just match. Be Sync."). pnpm + Turborepo monorepo: Expo React Native mobile app (`apps/mobile`), NestJS 11 + Fastify 5 + Prisma 7 core API (`services/core-api`), Python alignment service (`services/ai-service`). Status: Faz 0–1, see `PROGRESS.md`; task ledger `docs/tasks/LEDGER.md`; env vars `docs/ENVIRONMENT.md`.

## Commands
- Install: `pnpm install` at the root, then also inside `apps/mobile` and `services/core-api` (each has its own `pnpm-lock.yaml`).
- core-api (`cd services/core-api`):
  - Prisma client: `pnpm prisma:generate` (output in `prisma/generated/`, gitignored; run it in every fresh worktree before build/test)
  - Build: `pnpm build` · Typecheck: `pnpm typecheck` · Lint check (no fixes, what CI runs): `pnpm lint:check` · Lint with autofix: `pnpm lint`
  - Test all: `pnpm test` · single file: `pnpm test -- src/domains/<path>.spec.ts` · coverage: `pnpm test:cov`
  - Run: `pnpm start:dev` (watch mode)
- mobile (`cd apps/mobile`): no test or lint scripts. Verify with `npx tsc --noEmit` (reported as partial). Run with `pnpm start`.
- ai-service (`cd services/ai-service`): `pytest` (uses local `venv/`).

## Layout
- `apps/mobile/src/` — screens, components, navigation, contexts, hooks, `api/` (axios clients), `services/`.
- `services/core-api/src/domains/` — NestJS feature modules: `identity`, `connection` (alignment, Vault), `communication` (chat), `reputation`, `safety` (reports, blocks, moderation queue), `subscription` (RevenueCat Premium, pause), `notifications` (Expo push). `src/common/` shared code (prisma, redis, storage, monitoring, health).
- `services/core-api/prisma/schema.prisma` + `migrations/`.
- `apps/api/`, `apps/web/` — READMEs/landing only; the real backend is `services/core-api`.
- `docs/tasks/` — task specs and `LEDGER.md`; `docs/sprints/` — old sprint plans; `PROGRESS.md` — phase status and history.
- `trash/` — retired code; do not edit or import.

## Conventions
- Immutable updates; small focused files; validate input with DTOs (class-validator) on the API.
- New API behaviour comes with a `.spec.ts` next to it.
- Commits: `<type>: <description>` (feat, fix, refactor, docs, test, chore, perf, ci); work on `develop`, PRs to `main`.

## Gotchas
- No database or Docker on the dev machine. Migrations are generated with `prisma migrate diff` (for example `--from-schema-datamodel <previous schema> --to-schema-datamodel prisma/schema.prisma --script`) and have not been run against a live database. Do not rely on `prisma migrate dev` here.
- Boot fails without `JWT_SECRET` and `VAULT_ENCRYPTION_SECRET`. Deployments must also set `NODE_ENV=production` and `DATABASE_URL` (it silently falls back to a localhost default). Names only; values and defaults are in `docs/ENVIRONMENT.md`. Photo, phone, selfie, Premium and email features need their own variables and fail or stay disabled without them.
- `.env` files are gitignored. `.worktreeinclude` copies the root and `services/core-api/.env` into new worktrees; `apps/mobile/.env` is not included. Never open or copy real `.env` values into docs.
- Mobile changes have no automated tests: verification is `tsc --noEmit` and is reported as partial.
- `EXPO_PUBLIC_*` values are inlined at build time and are not secret.

## Workflow
- Tasks are tracked in docs/tasks/LEDGER.md and managed by /aidd-orchestrator.
