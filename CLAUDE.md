# BeSync
Dating / social-connection app ("Don't just match. Be Sync."). pnpm + Turborepo monorepo: Expo React Native mobile app, NestJS 11 + Fastify 5 core API with Prisma 7, Python AI/ML services.

## Commands
- Install: `pnpm install` at the root, then also inside `apps/mobile` and `services/core-api` (each has its own `pnpm-lock.yaml`).
- core-api (`cd services/core-api`):
  - Prisma client: `pnpm prisma:generate` (output in `prisma/generated/`, gitignored; run it in every fresh worktree before build/test)
  - Build: `pnpm build` · Typecheck: `pnpm typecheck` · Lint: `pnpm lint`
  - Test all: `pnpm test` · single file: `pnpm test -- src/domains/<path>.spec.ts` · coverage: `pnpm test:cov`
- mobile (`cd apps/mobile`): no test/lint scripts. Verify with `npx tsc --noEmit`. Run with `pnpm start`.
- ai-service (`cd services/ai-service`): `pytest` (uses local `venv/`).

## Layout
- `apps/mobile/src/` — screens, components, navigation, contexts, hooks, `api/` (axios clients), `services/`.
- `services/core-api/src/domains/` — NestJS feature modules; `src/common/` shared code; `prisma/schema.prisma` + `migrations/`.
- `apps/api/`, `apps/web/` — READMEs/landing only; the real backend is `services/core-api`.
- `docs/sprints/` — sprint plans; `PROGRESS.md` — current sprint and status.
- `trash/` — retired code; do not edit or import.

## Conventions
- Immutable updates; small focused files; validate input with DTOs (class-validator) on the API.
- New API behaviour comes with a `.spec.ts` next to it.
- Commits: `<type>: <description>` (feat, fix, refactor, docs, test, chore, perf, ci); work on `develop`, PRs to `main`.

## Gotchas
- `.env` (root) and `services/core-api/.env` are gitignored; `.worktreeinclude` copies them into worktrees.
- Mobile changes have no automated tests: verification is `tsc --noEmit` and is reported as partial.

## Workflow
- Tasks are tracked in docs/tasks/LEDGER.md and managed by /aidd-orchestrator.
