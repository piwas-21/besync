# T-069 Part B report

Branch: worktree-agent-a986ce6caa73bc187
Worktree: D:\ProfesionalDevelopment\AntigravityProjects\besync\.claude\worktrees\agent-a986ce6caa73bc187
Commit: 6b10220 "feat: T-069 part B — Discover story, like sheet, Today-done"

## Exit codes (apps/mobile)
- npx tsc --noEmit: 0
- pnpm test:ci: 0 (44 suites, 645 tests; Part A had 553)
- npx knip: 0 (one configuration hint: expo-image can leave knip.json ignoreDependencies; Part C does it)

## Acceptance to evidence (src/features/discover/__tests__/DiscoverDeck.test.tsx unless noted)
- first photo via expo-image with name label: "renders the first photo through expo-image with a label that names the person"
- Reply opens LikeSheet; Send -> like(id,{targetType:'prompt',targetId,note,privateNote}): "opens the sheet from Reply and sends a prompt like with both notes"
- photo heart sends photo + id; no heart without id: "sends a photo like with the photo id...", "has no heart on a photo without an id"
- 409 YOUR_TURN_LIMIT on like and on Sync Signal shows sheet with "6 of 6": two "shows the your-turn limit sheet ..." tests
- Not for me calls pass, next card: "'Not for me' passes and shows the next card"
- overflow Report + Block labelled, block emits event: "safety overflow" describe (4 tests); public screen: PublicProfileScreen.test.tsx
- empty feed / remainingPicks 0 -> TodayDone with pause: "end of the day and states" describe (pause only after confirm; free user gets See Premium)
- insulting note -> "Are you sure?", Send anyway sends: "warns about a hurtful note..."
- tokens guard + a11y guard: src/__tests__/designTokens.test.ts and a11y.test.ts green in the full run; both screens and the 4 restyled components carry the "// design: tokens-only" marker
- extra: useDiscoverDeck.test.ts (10), storyModel.test.ts (whyYouTwo, buildStoryItems, code-point limits), DiscoverScreen.test.tsx (photo gate), restyled.test.tsx (IntentionBadge, PromptCard, VoicePromptBubble, SyncSignalModal incl. onYourTurnLimit)

## Deviations / notes
1. Generic Like kept: action bar is Not for me / heart (plain like, opens LikeSheet with target profile) / primary Send a Sync Signal. Without it a profile-level like (old behaviour) would be impossible.
2. Overflow (Report/Block) lives in the floating glass top bar (StoryHero spec), not in the action bar, so it stays reachable while scrolling.
3. Swipe gesture and the "n/limit picks left" header are gone (story + buttons); the top bar shows "n of total in today's set".
4. SyncSignalModal is now a design Sheet; prop API unchanged plus one optional prop onYourTurnLimit (409 YOUR_TURN_LIMIT goes to the caller's limit sheet). Without the prop the old mapping applies.
5. PromptCard: optional footer prop added (Reply button inside the card). PromptCard is only used by the story, not ProfileScreen.
6. IntentionBadge: one calm colour (primarySoft) for every intention, emoji dropped; INTENTION_CONFIG colours no longer used here.
7. VoicePromptBubble also unloads the sound on unmount (card changes while playing).
8. Why you two: viewer facts from getMyProfile + useAuth user (photoVerified/soulIdVerified); reasons: same intention, both verified, up to 2 shared prompt questions. Hidden when empty or viewer unknown.
9. TodayDone: decided copy as title; pause uses useSubscription().pause (wraps subscriptionApi.pause, keeps shared status in sync) behind an Alert confirm.
10. ReportModal is rendered inside the overflow Sheet so the two modals stack on iOS.
11. PublicProfile: same ProfileStory without hearts/Reply/action bar; the RootNavigator stack header is unchanged (outside my set), so insetTop is 0 there.

## Not verified
- No device/simulator run: layout, glass, scrim and keyboard behaviour are covered by tests and tsc only.
- Two benign act() warnings remain in useDiscoverDeck.test.ts (prefetch resolving after the assertion).

## Needed outside my file set
- apps/mobile/knip.json: remove expo-image from ignoreDependencies (knip hint; flash-list stays until Part C). Part C owns it.
- Later: MainTabs/RootNavigator still use old COLORS for the tab bar and the PublicProfile header.
