# BeSync

[AGENTS.md](AGENTS.md) is authoritative for local bootstrap, independent QA and review, PRs, temporary GitHub visibility, and the decision to keep the SonarQube Cloud project public on Free. Read [docs/AI-WORKFLOW.md](docs/AI-WORKFLOW.md) before work.
Dating app for people seeking a serious relationship ("Don't just match. Be Sync."). pnpm + Turborepo monorepo: Expo React Native mobile app (`apps/mobile`), NestJS 11 + Fastify 5 + Prisma 7 core API (`services/core-api`), Python alignment service (`services/ai-service`). Status: Faz 0–1, see `PROGRESS.md`; task ledger `docs/tasks/LEDGER.md`; env vars `docs/ENVIRONMENT.md`.

## Commands
- Install: `pnpm install` at the root, then also inside `apps/mobile` and `services/core-api` (each has its own `pnpm-lock.yaml`).
- core-api (`cd services/core-api`):
  - Prisma client: `pnpm prisma:generate` (output in `prisma/generated/`, gitignored; run it in every fresh worktree before build/test)
  - Build: `pnpm build` · Typecheck: `pnpm typecheck` · Lint check (no fixes, what CI runs; capped by `--max-warnings` in `package.json`, a number that must only go down, never up): `pnpm lint:check` · Lint with autofix: `pnpm lint`
  - Test all: `pnpm test` · single file: `pnpm test -- src/domains/<path>.spec.ts` · coverage: `pnpm test:cov`
  - Run: `pnpm start:dev` (watch mode)
- mobile (`cd apps/mobile`): typecheck `pnpm exec tsc --noEmit` (not `npx tsc`, which can pick up the root's older TypeScript and pass where CI fails) · tests `pnpm test:ci` · run `pnpm start`.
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
- No database or Docker on the dev machine. Migrations are generated with `prisma migrate diff` (for example `--from-schema <previous schema> --to-schema prisma/schema.prisma --script`) and have not been run against a live database. Do not rely on `prisma migrate dev` here.
- `NODE_ENV` unset or anything but `development`/`test` behaves as PRODUCTION (helper `isProductionLike` in `identity/config/runtime-env.ts`): strict secrets, Swagger off, no Ethereal mail, `DATABASE_URL` mandatory.
- Boot fails without `JWT_SECRET` (production: >= 32 bytes, no placeholder), `VAULT_ENCRYPTION_SECRET` (>= 32 chars, no placeholder in production) and, in production, `DATABASE_URL` and `REDIS_URL` (rate limits, OTP/selfie state, socket rooms and receipt checks are shared between instances through Redis; unset in development/test means single instance with in-memory fallbacks). Auth tuning: `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `JWT_REFRESH_MAX_TTL`, `JWT_LOST_RESPONSE_WINDOW`; behind a proxy set `TRUST_PROXY`; production mail needs `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS`. Names only; values, defaults and which are required in production are in `docs/ENVIRONMENT.md`. Photo, phone, selfie, Premium and email features need their own variables and fail or stay disabled without them.
- A new env var read in `services/core-api/src` must be added to `.env.example` (CI `pnpm check:env-example` fails otherwise) and to `docs/ENVIRONMENT.md`.
- `.env` files are gitignored. `.worktreeinclude` copies the root and `services/core-api/.env` into new worktrees; `apps/mobile/.env` is not included. Never open or copy real `.env` values into docs.
- Mobile tests cover logic and screens with jest-expo, but not a real device: report device checks as partial.
- CI, Security and Browser quality skip every job on a push to `develop`/`main` while the repository is private, so a push run proves nothing. PR checks run in the public CI window of `agent-workflow.py pr`; CI on a merged head runs with `python3 scripts/ci/public-ci.py --branch develop --publish-approved` (or `--branch main`), which needs explicit approval per run (`docs/AI-WORKFLOW.md`, "CI after a merge"). A red run blocks the next merge.
- `EXPO_PUBLIC_*` values are inlined at build time and are not secret.

## Workflow
- Tasks are tracked in docs/tasks/LEDGER.md and managed by /aidd-orchestrator.
