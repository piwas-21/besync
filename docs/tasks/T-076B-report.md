# T-076 Part B report

Worktree: D:\ProfesionalDevelopment\AntigravityProjects\besync\.claude\worktrees\agent-a831dbeaeb3015446
Branch: worktree-agent-a831dbeaeb3015446
Commit: d27a1cae7b868c8dd3f0047a398a3943d670829c (feat: T-076 part B — onboarding, prompt coach, passes, who liked you)
Status: done. git status clean after commit. Not pushed, not merged.

## Gates (apps/mobile)
- npx tsc --noEmit: exit 0
- pnpm test:ci: exit 0, 67 suites, 800 tests passed (was 58 / 752 after Part A; +9 suites, +48 tests)
- npx knip: exit 0 (only the old hint about @babel/runtime in knip.json)

## Exports and routes for Part C (paths under apps/mobile/src)
- Routes registered in RootNavigator (authenticated branch): `Onboarding` (gestureEnabled false, fade, none under Reduce Motion) and `LikesReceived` (stackHeader with `likes.title`, "People who liked you"). Navigate with `navigation.navigate('Onboarding')` / `navigation.navigate('LikesReceived')`.
- OnboardingFlow ends with `navigation.reset({ index: 0, routes: [{ name: 'Main' }] })` and tracks `onboarding_completed`. The once-per-session auto-open guard on the Discover/Profile gate is Part C's.
- AuthStackParamList no longer has Onboarding.
- i18n namespaces filled: onboarding (also `onboarding.welcome.*`), prompts, premium, likes.

## Acceptance mapping
Onboarding
- Reachable while authenticated: navigation/__tests__/RootNavigator.test.tsx "opens Onboarding while signed in", "keeps Onboarding out of the signed-out stack".
- Steps name, birthday, gender, intention (required), bio (skip), photo (required), selfie (skip "Verify later"), done: OnboardingFlow.test.tsx "walks every step; ..." and "offers no skip on the required steps", "refuses an under-18 birthday".
- Selfie success calls initiateSelfie, then uploadSelfie, then refreshUser: "a selfie runs initiate, then upload, then refreshUser, and moves on" (order asserted). A failing refresh does not block: "a failed user refresh after the selfie never blocks onboarding".
- Skip reaches completion with no API call; completion resets to Main and tracks onboarding_completed: "walks every step; Verify later ...".
- No slide under Reduce Motion: "slides between steps normally, and not at all under Reduce Motion". NL copy: "shows Dutch copy on a Dutch device".

Coach
- "I love travel" generic, empty tip, NL text, polite live region, 400 ms debounce, never repeats the answer: features/prompts/__tests__/PromptCoachHint.test.tsx (6 tests).
- MIN_ANSWER_LENGTH rule unchanged and coach never blocks saving: screens/main/__tests__/EditPromptsScreen.test.tsx "shows the coach hint under the answer and keeps the 5-character save rule", "the coach never blocks saving". Toasts instead of single-OK Alerts: "a failed save shows a toast, not an Alert", "a failed load shows a toast, not an Alert"; remove confirm stays Alert: "removing a prompt is still confirmed with an Alert".

Passes
- Order premium_1m, premium_3m, unknown last: features/premium/__tests__/passOrder.test.ts (2) and PremiumPasses.test.tsx "lists premium_1m then premium_3m (unknown last) with only the store price, nothing preselected" (also: store priceString only, each option says "One-time. Does not renew.", no best-value/countdown text, accessibilityState selected false).
- Buys the tapped package: "buys exactly the package that was tapped".
- Free-forever list (verification, safety, messaging, likes with notes, date planning): "shows what stays free forever".
- Paused pass view: "shows the paused pass with its remaining days and a Resume button".
- The 4 existing PremiumScreen tests: PremiumScreen.test.tsx unchanged and green.
- Jest scan, no file in features/chat (plus ChatScreen, ChatThreadScreen) navigates to Premium: PremiumPasses.test.tsx "no upsell inside chats" (2).

Who liked you
- FlashList with name, photo (expo-image), what was liked, note: LikesReceivedScreen.test.tsx "lists each person with name, photo, what they liked and their note".
- Like back -> like(fromUserId); match -> toast + navigate('Main', { screen: 'Chat' }): "Like back on a match shows a toast and goes to the Chat tab".
- 409 YOUR_TURN_LIMIT opens YourTurnLimitSheet (imported, not edited): "opens the your-turn limit sheet on 409 YOUR_TURN_LIMIT".
- 409 PROFILE_PAUSED -> toast with pause copy via getApiErrorCode: "shows the pause notice as a toast on 409 PROFILE_PAUSED".
- Not for me -> pass, row removed: "Not for me passes and removes the row".
- getProfile 404 drops the row: screen test "drops a person whose profile is gone (404)" and hook test "drops a row whose profile is gone (404), keeps one that only failed to load".
- 403 PREMIUM_REQUIRED -> LikesLocked, no count, no photos, See passes -> Premium: "without a pass: the locked view, no count, no faces, and a way to the passes".
- Empty state and retry: "shows an empty state when nobody liked you yet", "offers a retry when loading fails".
- Lazy profile loads, 4 at a time, each user once: useReceivedLikes.test.ts "loads profiles at most 4 at a time, each user once". Double-tap single-flight and match_created: "like back on a match removes the row and counts the match, once even on a double tap".

Guards
- Tokens and a11y guards (src/__tests__/designTokens.test.ts, a11y.test.ts) pass in the full run. Every new/restyled screen file carries `// design: tokens-only` (WelcomeScreen, AuthStack, OnboardingFlow, all steps, PremiumScreen, LikesReceivedScreen); features/** is scanned anyway. No COLORS in those files.

## Files
New: features/likes/{useReceivedLikes.ts, LikeRow.tsx, LikesLocked.tsx, likedWhat.ts}, features/premium/{PassOption.tsx, FreeForeverList.tsx, passOrder.ts}, features/prompts/PromptCoachHint.tsx, screens/main/LikesReceivedScreen.tsx, screens/main/editPrompts.styles.ts, screens/onboarding/steps/{SelfieStep.tsx, StepLayout.tsx, OptionCard.tsx}, tests listed above, navigation/__tests__/{RootNavigator.test.tsx, stubScreen.tsx}.
Edited: i18n en|nl {onboarding, prompts, premium, likes}, navigation/{AuthStack.tsx, RootNavigator.tsx, types.ts}, screens/auth/WelcomeScreen.tsx, screens/main/{EditPromptsScreen.tsx, PremiumScreen.tsx}, screens/onboarding/OnboardingFlow.tsx and steps/*.

## Deviations
1. PremiumScreen: handlers (guard, handleBuy, handleRestore, handleRetryActivation, pause/resume) keep their control flow; only their string literals became t() keys with byte-identical EN text. The generic error fallback is `toast.genericError` (same EN text). PURCHASES_UNAVAILABLE_MESSAGE stays the English constant from services/purchases (not translated, to leave that module alone). Prop type `navigation?: any` became a small typed interface.
2. The new Passes tests live in a new file `PremiumPasses.test.tsx`, not in PremiumScreen.test.tsx: the existing 4th test leaves overlapping act() scopes that make any later test in the same file fail at render. The original file is untouched.
3. EditPromptsScreen was 521 lines; its StyleSheet moved to `screens/main/editPrompts.styles.ts` (unchanged values, COLORS kept, restyle deferred per plan) so the screen is under 400. Its strings are i18n'd (prompts namespace).
4. Onboarding steps share `StepLayout`/`StepActions`/`useFieldStyle`/`FieldError` and `OptionCard` (new files). Emoji headers replaced by design Icons. Intention labels/descriptions come from the onboarding namespace (constants/intentionBadge unchanged; its colours are no longer used in the step).
5. PhotoStep's single-OK "Could not save profile" Alert became an error toast. SelfieStep also tracks `verification_submitted {method: selfie}` (same as VerificationScreen).
6. PROFILE_PAUSED is a local constant in useReceivedLikes.ts (apiError.ts belongs to T-075). After T-075 merges it can import the shared constant.
7. LikesReceived reloads on every focus (so returning from Passes after a purchase can unlock it, once the token reflects Premium); loaded profiles are cached across reloads, failed ones are retried.
8. RootNavigator test checks the LikesReceived header via navigationRef.getCurrentOptions() (native header is not rendered in jest).

## Follow-ups (out of scope)
- PremiumScreen.test.tsx 4th test: overlapping act() calls (pre-existing); fix the test so new cases can live in that file.
- Swap the local PROFILE_PAUSED constant for the T-075 export.
- SelfieVerification and PhotoManager still use COLORS (deferred restyles, T-077).
- A free "count" endpoint does not exist, so the locked view shows no number (as decided).
