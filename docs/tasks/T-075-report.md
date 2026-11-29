# T-075 report

Branch worktree-agent-a1df7eb7337be64f5, commit ed55c0f, worktree
D:\ProfesionalDevelopment\AntigravityProjects\besync\.claude\worktrees\agent-a1df7eb7337be64f5

## Changed (core-api)
- Schema: `User.profilePausedAt DateTime? @map("profile_paused_at")`.
- Migration 20261129100000_profile_pause (from `prisma migrate diff`, temp schemas outside repo):
  `ALTER TABLE "users" ADD COLUMN "profile_paused_at" TIMESTAMP(3);`
- GET/PUT /profile/pause (ProfilePauseController, ProfilePauseService; DTO SetProfilePauseDto @IsBoolean).
  Returns { paused, pausedAt }. Idempotent via conditional updateMany (original pausedAt kept on repeat).
  Free; global throttler applies (no custom limit, like PATCH /profiles/me).
- Discovery feed (discovery.service getDiscoveryFeed, the only feed): `user.profilePausedAt: null`.
- Like (likeProfile): sender paused -> 409 {code:PROFILE_PAUSED}; target paused -> 404 'User not found' (identical to missing).
- Sync Signal (assertCanSignal): same two rules (409 PROFILE_PAUSED / 404 'User not found').
- GET /profiles/:id and GET /profiles/:id/prompts (ProfileService.assertViewable): paused owner -> 404 'Profile not found'
  unless viewer is the owner or has an ACTIVE match with the owner (match lookup on sorted ids).
- GDPR export: user.profilePausedAt.
- Untouched on purpose: chat, Vault, date plans, received likes/signals, account deletion.
- Analytics: the whitelist is client side (apps/mobile services/analytics.ts); backend has no event whitelist.

## Mobile
- src/api/profilePause.ts: `profilePauseApi.get(): Promise<ProfilePauseState>`, `profilePauseApi.set(paused: boolean)`;
  `ProfilePauseState = { paused: boolean; pausedAt: string | null }`.
- src/hooks/useProfilePause.ts: `useProfilePause(): { paused: boolean; loading: boolean; error: unknown; setPaused(next: boolean): Promise<boolean> }`.
  Optimistic, rollback on failure, returns false on failure, tracks profile_paused / profile_resumed on success.
- src/api/apiError.ts: `PROFILE_PAUSED = 'PROFILE_PAUSED'`, `isProfilePaused(err): boolean` (409 + code).
- analytics.ts: events profile_paused, profile_resumed (no properties).

## Tests
core-api: new 2 suites (profile-pause service 6, controller 4) + added cases in discovery (4), sync-signal (2),
profile.service (3), gdpr-export (1). Full: 112 suites, 2287 tests passed.
mobile: new 2 hook/api suites + apiError cases; full 58 suites, 734 tests passed.
(One mobile run failed 1 test while core-api tests ran in parallel; rerun alone was green, 734/734 - load flake, not identified.)

## Exit codes
core-api build 0, typecheck 0, lint:check 0 (352 warnings, cap 352 unchanged), check:env-example 0, pnpm test 0.
mobile tsc --noEmit 0, test:ci 0 (rerun), knip 0.

## Note
soul-id.service.spec.ts fixture got `profilePausedAt: null` (full User object typing).
