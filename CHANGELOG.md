# Changelog

All notable changes to BeSync are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). No release has been published yet; everything below is unreleased. Task ids refer to `docs/tasks/LEDGER.md`.

## [Unreleased]

### Added
- Likes one at a time for free users (T-221): `GET /discovery/likes/received/next` (any user) returns the next like with the person, the liked item and the comment (comments first, then newest) and the waiting count; `POST /discovery/likes/received/:likeId/like-back` likes back without spending a daily like (`Like.isResponse`, migration `20261130150000_like_is_response`); "Not for me" is free. The received count, stream and Premium list share one filter (blocks and reports both ways, matches, dismissed, expired, inactive senders). The Likes tab shows one person at a time with a counter, a calm end state and one quiet Premium link; Premium keeps the whole list. EN/NL.
- Mobile T-076 C follow-ups (T-080): the needs-profile gate opens onboarding by itself once per signed-in user even if Discover remounts; a like refused while paused keeps its note and private note for when you reopen it; the match, "gone" and paused notices stack instead of overlapping; one shared profile pause state (one read, Resume updates every switch, cleared on sign-out); Sync Signal validation and error texts, the profile story, like sheet and action bar are in EN/NL; unused `pause.checking` removed.
- Date planner follow-ups (T-074): at most 10 different availability dates per user, conversation and Amsterdam day (429 `AVAILABILITY_DATE_LIMIT`), so three changes can no longer reveal the other user's whole 15-day set; a `DATE_PLAN` push to the other person when a date is proposed, accepted, declined or cancelled and they are not in the chat (follows the new-message switch and block rules; no name, place or time in the push). CLAUDE.md migrate-diff example uses `--from-schema` / `--to-schema`.
- Mobile auth screens on the design system (T-081): Sign in, Create account and Reset password (form and "check your email") use the theme tokens, Fraunces/Inter type roles and shared `features/auth` parts (TextField, AuthScaffold with a back arrow, inline FormError alert, AuthLink); Apple button follows the light/dark scheme and the Google button is restyled, sign-in logic unchanged. EN/NL copy in a new `auth` namespace; validation and server error messages unchanged.
- Mobile UI Phase 2, part C (T-076): Profile, Settings and Blocked users restyled on the design tokens (split into section components); a free "Hide me from new people" switch in Settings and on Today-done (profile pause, never shown as off while its state is unknown, separate from the Premium pass freeze); a "Your profile is paused — resume to like" notice with Resume when a like or Sync Signal is refused while paused; "Sync Signal sent" and single-OK feedback are toasts; the needs-profile gate opens onboarding once; Profile links to "People who liked you" and Passes. EN/NL copy.
- Mobile UI Phase 2, part B (T-076): Welcome and onboarding flow (name, birthday 18+, gender, intention, bio, photo, optional selfie check) as an `Onboarding` route only while signed in, with Android back stepping inside the flow; on-device prompt coach hint in Edit prompts (never blocks saving, toasts instead of single-OK alerts); Passes/Premium restyle (1-month before 3-month, store price only, "one-time, does not renew", nothing preselected, a free-forever list; purchase, restore and pause handlers unchanged); Premium "who liked you" screen (like back, "Not for me", your-turn limit and pause notices; free users see a locked view with no count, names or photos). EN/NL copy.
- Profile pause (T-075): `GET/PUT /profile/pause` hides a user from new people (feeds, new likes and Sync Signals → 404 like an unavailable profile; their own new likes → 409 `PROFILE_PAUSED`); matched and closed-chat partners still see the profile; their pending likes/Sync Signals are hidden from recipients until resume; chats, Vault and date plans unaffected; free, separate from the Premium Flex pause. Mobile `useProfilePause` (known/unknown state). Migration `20261129100000_profile_pause`.
- UI packages wired into the design foundation (T-068): Reanimated 4 spring press scale on the whole element (instant under Reduce Motion), commit/selection haptics, Fraunces + Inter via expo-font (per-weight faces, system font until loaded), GlassSurface (Liquid Glass on iOS 26, blur on older iOS, solid on Android and under Reduce Transparency; lazy native load), ThemeProvider at the app root. Added expo-image, @shopify/flash-list and react-native-svg for T-069; Unistyles not adopted.
- Date planner v1 (T-071): shared free evenings (only the overlap is ever returned; 3 changes per day), propose / accept / decline / cancel a date with system messages and socket `date_plan_updated`, private check-in push during the date (no name or place), block or close cancels plans, retention cleanup and GDPR export. Migration `20261128140000_date_planner`.
- Chat etiquette (T-073): "your turn" per conversation (`yourTurn`, `lastMessageAt`) and `GET /chat/your-turn`; new likes and Sync Signals refused with 409 `YOUR_TURN_LIMIT` at 6 chats waiting on you; `POST /chat/conversations/:id/close` sends a friendly goodbye (`Message.systemKey`) and closes the chat read-only for both (send → 409 `CONVERSATION_CLOSED`); daily quiet reminder after 5 days, once per waiting period. Migration `20261128130000_chat_etiquette`.
- On-device prompt coach and kindness nudge rules (T-072): `src/features/coach/` returns only message keys (EN/NL), never rewrites text; nudges only for insults aimed at the reader, near-standalone dismissive replies (no negation) and pressure asks; nothing leaves the device.
- Likes can target one photo, prompt or voice prompt with an optional note (<=300 code points, control/bidi characters stripped) and a private note only the liker sees (T-070). New `GET /discovery/likes/received` (Premium; never the private note) and `GET /discovery/likes/sent`; `openingContext` on the like response and the conversation list; GDPR export includes note fields. Migration `20261128120000_like_target_note` (4 nullable columns).
- Mobile design foundation (T-067): `src/design/` tokens (semantic light and dark colours with WCAG contrast tests, type roles, 8pt spacing, radius, elevation, motion), ThemeProvider/useTheme with reduce-motion, and primitives Text, Button, PressableScale, Badge, Chip, Card, Skeleton, EmptyState, Icon.

- Mobile: after a reconnect the chat fetches older pages until it reaches a message it already has (up to 500 messages, then it resets to the newest page), so long offline gaps no longer leave missing messages; load-older sends one request at a time and stops retrying after a permanent 4xx (T-066).
- Mobile: chat history paging is on. Scrolling up loads older messages through the server's (createdAt, id) keyset cursor, merged without duplicates and in the server's order (T-065).
- Removed unfinished stubs from the release path: `GET /users/:id` and `DELETE /users/:id` (they answered 200 "Not implemented yet"; account deletion runs through the GDPR flow) and the Settings rows that did nothing (Show Distance, Dating Preferences, Change Email, Change Password) (T-063).
- Backend: a warn log without user ids when the blocked-users (200) or conversation (100) list hits its cap; no paging for beta (T-062).
- Mobile: `expo-system-ui` so Android honours `userInterfaceStyle: light` (T-061).
- Mobile: sign-in nonce refills only follow live surfaces (ref-counted registration), the tabs carry explicit accessibility labels, and a pending Premium marker is cleared as soon as the server reports a paused pass (T-060).
- Backend: the forced-update guard now runs before the rate limiter (an outdated build gets 426, not 429); `POST /subscription/sync` answers 503 when `REVENUECAT_SECRET_API_KEY` is missing in production-like mode instead of returning a stored status; log redaction masks phones after dotted or dashed number runs (`12.03.0612345678`, `01-02-2026.0612345678`) and keeps `01/02/2026-03/04/2026` readable (T-059).
- Backend: `pnpm smoke:cluster` runs against two API instances sharing one database and Redis and checks that the chat Socket.IO adapter, the per-IP rate limit, social nonces and revoked refresh families are shared; runbook section added (T-058).
- GDPR data export lists received Sync Signals with timestamps and status only, without the sender's id or message (GDPR Art. 15(4)); the query no longer selects the sender (T-056).
- Backend: forced update. `MIN_SUPPORTED_APP_VERSION` (plus `_IOS`/`_ANDROID` overrides) makes the API answer 426 `APP_UPDATE_REQUIRED` to app builds below it, read from `X-App-Version`/`X-App-Platform` and the chat socket handshake `auth`; no header, health and webhooks are never blocked (T-054, backend part).
- Mobile: every API request sends `X-App-Version` and `X-App-Platform`, the chat socket handshake sends `appVersion`/`appPlatform`, and a 426 / `APP_UPDATE_REQUIRED` answer shows a blocking "Update required" screen with a store button; new optional `EXPO_PUBLIC_IOS_APP_STORE_ID` (T-054 part B).
- GDPR data export lists received likes with their timestamp only, without the liker's id (GDPR Art. 15(4)); the query no longer selects the liker (T-052).
- Mobile: the stub Home tab is removed; Discover is the first tab and initial route, leaving Discover, Chat and Profile (T-053).
- Mobile cleanup: optional number/boolean analytics properties keep their rule, numeric literal unions are exact allow-lists, a mounted sign-in surface gets a nonce at once after the signed-in user changes, and two tests use an exported constant and a testID instead of copies and parent-walking (T-051).
- Log redaction keeps dd/mm/yyyy dates and `/`-joined date ranges readable instead of masking them as phone numbers, and still masks phones next to date-like shapes (T-050).
- Mobile: analytics enforces its event and property whitelist at runtime (unknown events and keys dropped, email, phone and long values dropped); the email-collisions script sets a 30 s statement timeout (T-048).
- Backend: social ID-token replay protection. Every Google and Apple token is single-use, `POST /auth/social/nonce` issues a single-use nonce (bound to the user for link and delete) that is checked when the app sends it, `SOCIAL_NONCE_REQUIRED` makes it mandatory later; Redis `claimOnce` and `consume` primitives (T-049, backend part).
- Mobile: Google and Apple sign-in, account deletion confirmation and account linking request a server nonce (`POST /auth/social/nonce`), pass it to the provider and send it back, with messages for the reused-token and nonce errors; sign-in continues without a nonce if the request fails (T-049 part B).
- Backend: read-only `scripts/email-collisions.cjs` lists users whose emails collide after normalisation (user ids and masked emails only), with a runbook entry (T-046).
- Mobile: analytics test asserts no personal data is identified or captured (T-047); account deletion with a social re-auth token and the client and chat socket refusal-to-endSession wiring were already in place and tested.
- Mobile: tests for Login busy coordination and chat join retry reset on foreground, Apple sign-in wrapper exposes its disabled state, unused default exports removed and knip export check enabled (T-044).
- Log redaction masks date-shaped, prefixed and dash-paired phone numbers and keeps upper-case uuids; the Redis cron-lock acquire failure is logged at warn (T-045).
- Mobile: a pending Premium activation is kept in SecureStore per user and re-checked with the server after an app restart (T-043).
- Mobile: Login blocks the password and social sign-in buttons while the other is in flight; Profile shows an error when sign-out fails (T-042).
- Daily cron jobs run on one API instance at a time through a Redis lease lock; deploy hardening: kubeconfig token kept out of process arguments, non-root migrate image, load balancer zone annotation, IAM organization and tag ruleset docs (T-039).
- Scaleway nl-ams deploy configuration, written but not applied: Terraform (`infra/scaleway`), kustomize manifests (`deploy/k8s`), manual deploy workflow and `docs/operations/DEPLOY.md` (T-038).
- Faz 0 cleanup: CI pipeline, auth guard fixes, mobile type check, migration sync (T-002).
- Safety: report and block API, enforcement, moderation queue (T-003); mobile report and block UI with a blocked list (T-003b); public profile screen with report and block, block propagation, legal rows in Settings (T-025).
- Mobile chat thread screen with realtime messages (T-004).
- Mobile photo picker and verification UI (T-005).
- Push notifications through Expo, backend and mobile (T-006).
- Premium through in-app purchase with RevenueCat: non-renewing passes, server-side pause, backend (T-007) and mobile (T-007M).
- Crash and error reporting with Sentry, mobile and API (T-008); Sentry filter for WebSocket gateways (T-021).
- Product analytics (PostHog EU) with opt-in consent stored server side (T-011).
- Verification persistence and phone auth, chat API gaps, safety hardening (T-010).
- Account deletion: re-authentication, session revocation, daily purge job for database rows and R2 files, complete data export, consent storage (T-017b).
- Mobile Google and Apple sign-in, enabled by environment variables, with social re-authentication for deletion (T-026); backend accepts several Google and Apple client ids (T-027).
- Mobile Sync Signal UI: send modal from Discover, received list in Profile (T-023).
- Mobile unit tests with jest-expo for pure logic (T-020, T-022); CI runs them.
- Multi-instance readiness: Redis-backed rate-limit windows, OTP and selfie state, Socket.IO Redis adapter, cluster event bus, persisted push receipts (T-012).
- Structured JSON logging with request ids, redaction and the `LOG_LEVEL` variable; operations runbook, rollback procedure and alert definitions in `docs/operations/` (T-031).

### Changed

- Dependencies upgraded: core-api 209 to 0 advisories, mobile 171 to 5 (none critical); Expo patch versions aligned; Node engines `^20.19 || >=22.12` (T-028).
- Production entrypoint is `dist/src/main.js`; the Docker build uses a pinned pnpm, the lockfile, and generates the Prisma client in every stage; CI builds and checks the entrypoint (T-033).
- Configuration hardening: no localhost or default database password fallback, `CORS_ORIGINS` and AI service variables documented (T-019); documentation refresh (T-018).
- Redis commands have a timeout and revocation writes happen after commit; purge handles stamped rows; photo operations share a per-profile lock; device tokens expire after a configurable period (T-021).
- Lint warning cap lowered and `.gitattributes` sets LF endings (T-024); CI actions pinned by commit SHA (T-009a).
- Premium money handling: pause count per user, only an event-id conflict counts as a duplicate, every store transaction is granted at most once, refunds recorded for anonymous app user ids (T-014).
- Photo confirm is idempotent and concurrency safe with a photo limit; phone verification refunds only on a definite provider failure (T-009b).

### Fixed

- Discover gate no longer resets the deck on refocus; chat join retry budget; shared promise for Premium activation retry (T-009a).
- Photo reorder and delete return 404 on a concurrent delete; index on `device_tokens.last_seen_at` (T-024).
- API backend batch: log redaction also masks phone numbers written with spaces, dashes or a leading 0; stable ordering of presence peers; Sentry release falls back to `GIT_SHA` or the package version; a development boot with an unreachable `REDIS_URL` no longer crashes (Socket.IO adapter subscribe rejections are handled) (T-041).

### Security

- Authentication hardening: Google `email_verified` and provider subject linking, `tokenVersion` revocation, short access tokens with rotating refresh tokens, Redis fail-closed, production-safe defaults for `NODE_ENV`, Swagger and SMTP, trusted proxy handling, per-account login backoff, email normalisation, JWT secret strength checks, less account enumeration, fewer PII logs (T-015).
- Sync Signal guards for blocks, status, self and length; karma cap; public profile DTO without coordinates (T-016).
- Vault hardening: authentication tag length, user id as additional data, key versions with a rotation path, no silent empty result on decrypt failure (T-017a).
- Application and request logs mask emails, phone numbers, bearer tokens, JWTs and fields named like password, token, secret, otp, authorization, cookie, body or vault; request logs carry no headers or bodies (T-031).
- Analytics security audit follow-ups (T-011).
