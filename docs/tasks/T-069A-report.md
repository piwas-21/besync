# T-069 Part A report

Branch: worktree-agent-aa9bdd5752fb6d080
Worktree: D:\ProfesionalDevelopment\AntigravityProjects\besync\.claude\worktrees\agent-aa9bdd5752fb6d080
Commit: 05eb2b7 "feat: T-069 part A — contracts, clients, hooks, Sheet"

## Exit codes (all 0)
- apps/mobile: `npx tsc --noEmit` 0; `pnpm test:ci` 0 (38 suites, 553 tests); `npx knip` 0
- services/core-api: `pnpm build` 0; `pnpm typecheck` 0; `pnpm lint:check` 0 (348 warnings, 0 errors, cap not touched); `pnpm check:env-example` 0; `pnpm test` 0 (110 suites, 2267 tests)

## Acceptance to evidence
- like('u',{prompt,'p',note:' '}) posts {toUserId,targetType,targetId}; like('u') posts {toUserId}: api/__tests__/discover.test.ts ("leaves out blank and empty fields", "posts only the user id...")
- isYourTurnLimit {6,6} for 409, null otherwise: api/__tests__/apiError.test.ts
- useChatThread: conversation_closed adds goodbye once + closed; date_plan_updated message once, also across reconnect catch-up; wrong conversation ignored; listeners detached; send refused with CONVERSATION_CLOSED sets closed w/o error; closed derived from history goodbye; initiallyClosed: hooks/__tests__/useChatThread.test.ts (new describe "closed chats and date-plan messages", 8 tests). All T-065/T-066 tests unchanged and green.
- useDatePlan: other conversationId ignored, 429 -> 'availability_limit', check-in kept on socket replace, 409 mappings: hooks/__tests__/useDatePlan.test.ts
- useYourTurn: count/cap/atCap, refresh on focus, keeps last value on failure: hooks/__tests__/useYourTurn.test.ts
- Sheet renders title, closes via labelled button, slide vs none under Reduce Motion: design/__tests__/components.test.tsx ("Sheet")
- a11y guard passes with Sheet (src/__tests__/a11y.test.ts green; backdrop Pressable carries an a11y-ignore comment, the Close button is the one control)
- tokens guard passes on the tree and flags `fontSize: 14` (and hex, rgb/rgba/hsl, lineHeight, JSX fontSize attr; ignores comments): src/__tests__/designTokens.test.ts
- contrast: onMedia on scrim >= 4.5 in light and dark: design/__tests__/tokens.test.ts (pairs list)
- core-api: feed + public profile photos carry id: discovery.service.spec.ts ("should expose the photo id..."), profile.service.spec.ts (should_return_the_public_profile_shape)

## Exported names and signatures (for B and C)

### M/api/discover.ts (all also re-exported from api/index.ts as types where listed there)
- `DiscoveryPhoto { id?: string; url; isPrimary; order }`; `DiscoveryProfile` (dead `prompts?` removed)
- `type LikeTargetType = 'photo' | 'prompt' | 'voice'`
- `LikeContent { targetType?; targetId?; note?; privateNote? }`
- `OpeningContext { fromUserId: string; note: string; target: { type: LikeTargetType; id: string | null } | null }`
- `LikeResponse { success; isMatch; matchId?; openingContext? }`
- `ReceivedLike`, `SentLike` (shapes from spec section 3)
- `discoveryApi.like(toUserId, content?: LikeContent)`; trims note/privateNote, drops blank/empty; `getReceivedLikes(): Promise<ReceivedLike[]>` (unwraps `.likes`), `getSentLikes(): Promise<SentLike[]>`; `getFeed`, `pass` unchanged
### M/api/profile.ts
- `PublicProfile.photos[].id?: string`
### M/api/chat.ts
- `Conversation` now has required `unreadCount: number; yourTurn: boolean; closed: boolean; closedAt: string|null; lastMessageAt: string|null; openingContext?: OpeningContext` (required, because the server has always sent them; tsc found no breakage)
- `Message` + `systemKey?/systemRef?/systemReason?: string | null`
- `type CloseMessageKey = 'thanks_not_a_match'|'not_ready'|'met_someone'`
- `CLOSE_MESSAGE_KEYS: readonly { key: CloseMessageKey; label: string; message: string }[]` (label = sheet option text, message = EN goodbye text equal to the server fallback)
- `ConversationClosedPayload { conversationId; closedBy; message: Message }`, `YourTurnState { yourTurnCount; yourTurnCap }`
- `chatApi.getYourTurn(): Promise<YourTurnState>`; `chatApi.closeConversation(conversationId, messageKey?): Promise<ConversationClosedPayload>`
### M/api/datePlan.ts
- types `DatePlanState`, `CancelReasonKey = 'something_came_up'|'not_feeling_it'|'reschedule'`, `DatePlan` (incl. `checkIn?: {at,sent}|null`), `Availability {myDates, overlap}`, `DatePlanResult {plan, message?}`, `ProposeDatePlan {date,time,place,note?}`
- `datePlanApi`: `getAvailability(cid)`, `setAvailability(cid, dates)`, `getPlan(cid): DatePlan|null`, `propose(cid, input): DatePlanResult`, `accept(cid, planId)`, `decline(cid, planId)`, `cancel(cid, planId, reasonKey?)` (all DatePlanResult), `setCheckIn(cid, planId, at): DatePlan`, `removeCheckIn(cid, planId): DatePlan`
### M/api/apiError.ts
- `getApiErrorCode(err): string | null`; `isYourTurnLimit(err): {count, cap} | null` (409 + YOUR_TURN_LIMIT; body fields yourTurnCount/cap; falls back to 6 if missing); `YOUR_TURN_LIMIT` const
### M/api/index.ts
- adds: `chatApi, CLOSE_MESSAGE_KEYS`, types `CloseMessageKey, ConversationClosedPayload, YourTurnState`, `discoveryApi` + discover types, `datePlanApi` + datePlan types, `getApiErrorCode, isYourTurnLimit, YOUR_TURN_LIMIT`
### M/services/chatSocket.ts
- `WS_EVENTS.CONVERSATION_CLOSED = 'conversation_closed'`, `WS_EVENTS.DATE_PLAN_UPDATED = 'date_plan_updated'`
### M/hooks/useChatThread.ts
- `useChatThread(conversationId, currentUserId?, initiallyClosed = false)` returns the previous fields plus `closed: boolean`
- closed = initiallyClosed || live conversation_closed || send refused with CONVERSATION_CLOSED (ack code, or an `error` event with that code) || a close goodbye (`systemKey` in the three close keys) present in the messages
- conversation_closed / date_plan_updated: filtered by conversationId, message merged by id (existing dedupe), unread from the other side marked read like new_message
### M/hooks/useYourTurn.ts
- `useYourTurn(): { count, cap, atCap, loading, refresh }`; default cap 6 until loaded; failed refresh keeps last value; refreshes via `useFocusEffect`
### M/hooks/useDatePlan.ts
- `useDatePlan(conversationId, myUserId): { availability: Availability|null, plan: DatePlan|null, loading, busy, error: DatePlanErrorKey|null, canAnswer, clearError, refresh, setDates(dates): Promise<boolean>, propose(input): Promise<boolean>, accept(): Promise<boolean>, decline(): Promise<boolean>, cancel(reasonKey?): Promise<boolean>, setCheckIn(at): Promise<boolean>, removeCheckIn(): Promise<boolean> }`
- `DatePlanErrorKey = 'availability_limit'|'date_not_in_overlap'|'plan_not_open'|'only_other_can_answer'|'conversation_closed'|'unknown'`; `mapDatePlanError(err)` exported
- socket update replaces plan but keeps own checkIn (same plan id); also refetches on socket `connect`; the system message is NOT returned from actions (it arrives through useChatThread via the same socket event)
- date_not_in_overlap triggers an availability+plan reload; plan_not_open too
### M/design
- `Sheet` (design/components/Sheet.tsx, exported from design index): props `{ visible, onClose, title, children, closeLabel = 'Close', testID? }`; RN Modal, transparent, GlassSurface panel, handle, header (title is accessibilityRole header), labelled close PressableScale, content in ScrollView with keyboardShouldPersistTaps, KeyboardAvoidingView on iOS, animationType 'slide' or 'none' under Reduce Motion
- colors: `ColorRoles.onMedia` (#FFFFFF) and `ColorRoles.scrim` (#0B0C16), both schemes, from new `mediaPalette` in palette.ts. scrim is a solid colour: use it as the gradient end with a stop opacity.
### Guard
- src/__tests__/designTokens.test.ts: scans all .ts/.tsx under src/features/** (not __tests__) plus any src file whose FIRST line is exactly `// design: tokens-only`. Flags hex/rgb/rgba/hsl/hsla string literals and numeric fontSize/lineHeight (property or JSX attr). Comments ignored (AST based). Rule unit-tested on fixtures. Passes today because src/features does not exist yet.

## Deviations from the plan
1. `screens/main/DiscoverScreen.tsx` (outside the Part A list): removed the dead `currentProfile.prompts` voice-bubble block and the now-unused `VoicePromptBubble` import. Needed because removing `DiscoveryProfile.prompts?` otherwise breaks tsc. B rewrites this screen anyway.
2. `useChatThread` got an optional third argument `initiallyClosed` and derives `closed` from the history goodbye too (not in the plan; both additive, backward compatible).
3. `CLOSE_MESSAGE_KEYS` is an array of `{key,label,message}` (the plan only said "with EN copy").
4. `useDatePlan` actions return `Promise<boolean>` (not the message); extras `busy`, `canAnswer`, `clearError`, `refresh`, `mapDatePlanError`. Accept/decline from the proposer return false without calling the API.
5. `Conversation` closed/yourTurn/unreadCount/closedAt/lastMessageAt are required, only `openingContext` optional.
6. api/index.ts re-exports more than the plan listed (discoveryApi, datePlanApi, apiError helpers); hooks import from the specific module (`../api/chat`, `../api/datePlan`) so test mocks of `../../api` in useChatThread.test are not affected.
7. Backend: only the two mappings (+ `PublicProfilePhoto.id`, `DiscoveryProfile.photos[].id` types) and specs; no other change.

## Follow-ups / notes
- Line endings: some files had CRLF after my edits; normalised to LF (repo eol=lf) before commit.
- `pnpm test` in core-api prints the pre-existing "worker process has failed to exit gracefully" notice; exit 0.
- Part C: ThreadScreen should call `useChatThread(id, me, conversation.closed)`; `useDatePlan` opens its own listener on the shared chat socket (`getChatSocket`), it never connects or disconnects it.
