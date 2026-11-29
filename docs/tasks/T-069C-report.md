# T-069 Part C report

Status: done
Worktree: D:\ProfesionalDevelopment\AntigravityProjects\besync\.claude\worktrees\agent-a453ebe198d196526
Branch: worktree-agent-a453ebe198d196526
Commit: f7d983c "feat: T-069 part C — chats, thread, plan a date, vault" (on 551d9c4)

## Exit codes (apps/mobile)
- `npx tsc --noEmit` 0
- `pnpm test:ci` 0: 49 suites, 641 tests (Part A left 553; +88)
- `npx knip` 0. It prints one configuration hint, "@babel/runtime: Remove from ignoreDependencies". I kept the entry as the brief says.
- git status was clean after the commit. The node_modules junction was not staged.

## Files (all in Part C's set)
- Screens, each starting with `// design: tokens-only`: screens/main/ChatScreen.tsx, ChatThreadScreen.tsx, VaultScreen.tsx (was 529 lines, now 124).
- components/chat/MessageBubble.tsx: restyled with tokens (also carries the marker).
- knip.json: removed the expo-image and @shopify/flash-list ignores; kept @babel/runtime.
- features/chat/:
  - ConversationRow, NewMatchesRow, YourTurnHeader, QuietActions, CloseKindlySheet
  - OpeningContextCard, SystemMessage + systemCopy.ts, Starters, ReadyToMeetCard, KindnessNudge
  - sectionConversations.ts
  - Extra files from splitting the screens: ChatAvatar (expo-image), ThreadHeader (menu), ThreadComposer, useThreadSafety (report/block logic moved over unchanged), threadLogic.ts, conversationStore.ts
- features/dates/: PlanDateSheet, DatePlanCard, DateSafety, EveningPicker, ProposeForm, dateUtils.ts, dateCopy.ts
- features/vault/: VaultUnlock, useVaultUnlock, useVaultDealbreakers, VaultSections
- Tests:
  - features/chat/__tests__: sectionConversations, threadLogic, ThreadComposer, chatPieces, fixtures.ts
  - features/dates/__tests__: dateUtils, PlanDateSheet
  - features/vault/__tests__/VaultUnlock
  - screens/main/__tests__: ChatScreen, ChatThreadScreen, VaultScreen
  - components/__tests__/MessageBubble

## Acceptance criteria and evidence
- **List groups new matches / your turn / their turn / closed, and the header shows count/cap.**
  - sectionConversations.test ("groups...", "builds the flat list...")
  - ChatScreen.test ("groups new matches, your turn (n of cap)...": "Your turn · 1 of 6")
  - chatPieces.test YourTurnHeader (notice at the cap)
- **Close kindly calls closeConversation(id, key) and the row shows as closed.**
  - ChatScreen.test ("closes kindly with the chosen key..."): ('waiting','not_ready'); the row label becomes "Closed, read only"; your-turn is refreshed.
  - ChatThreadScreen.test ("closes kindly from the menu").
  - sectionConversations.test markClosed (immutable).
- **The thread shows OpeningContextCard when openingContext is set.**
  - ChatThreadScreen.test ("shows the opening context...")
  - chatPieces OpeningContextCard
- **A closed thread hides the composer and shows a read-only notice.**
  - ChatThreadScreen.test ("a closed thread hides the composer...")
  - The flag reaches the hook: `useChatThread(id, me, conversation.closed)` ("opened from a push... passes closed=true").
- **A system message renders the keyed copy, not raw content.**
  - chatPieces SystemMessage
  - threadLogic.test systemMessageCopy (close keys from both sides, all 4 date keys plus the reason, unknown key falls back)
  - ChatThreadScreen.test ("renders keyed system messages...")
- **A kindness hit shows "Are you sure?" and "Send anyway" sends.**
  - ThreadComposer.test
  - ChatThreadScreen.test ("sends through the hook, nudges first...")
- **The plan flow calls setAvailability, then propose with a date from the overlap; a 429 shows the "3 times a day" notice.**
  - PlanDateSheet.test ("offers the 15 Amsterdam evenings and saves...", "proposes a date from the overlap...", "shows the '3 times a day' notice", "stops at 7 evenings").
- **Accept and decline are shown only to the other user.**
  - PlanDateSheet.test ("lets the other person accept or decline", "shows no accept/decline to the proposer...", which also covers cancel with a reason).
- **Share calls Share.share; check-in sends an ISO time with an offset.**
  - PlanDateSheet.test ("confirmed: shares day, time and place only...": the text has no match name; the check-in is '2026-12-05T20:30:00.000Z')
  - "shows a set check-in and removes it"
  - dateUtils.test checkInOptions
- **The Vault renders and the unlock moment runs once.**
  - VaultScreen.test (first open shows it, the second open does not)
  - VaultUnlock.test (withTiming runs once, not again on rerender; no withTiming under Reduce Motion)
  - useVaultUnlock (once per account)
- **Report and block from the thread still work.**
  - ChatThreadScreen.test, report case: onReported, emitUserBlocked('them'), thread unavailable.
  - ChatThreadScreen.test, block case: Alert confirm, then blockUser, track('block_submitted'), emitUserBlocked.
- **The tokens and a11y guards pass; FlashList is mocked in jest.**
  - src/__tests__/designTokens.test.ts and a11y.test.ts pass in the full run.
  - FlashList is mocked as FlatList in ChatScreen.test; expo-image is mocked as View.
- **Amsterdam days:**
  - dateUtils.test: the EU DST switch exactly at 01:00 UTC; 23:30 UTC is already the next Amsterdam day; the window is 15 days.

## Decisions and deviations
1. **Vault unlock trigger.** The backend has no mutual or per-match Vault state. The Vault is one private list per account (GET/PUT/DELETE /v1/vault, no unlock field in schema.prisma), and no per-match Vault screen exists. So I used the decision's fallback: the moment plays on the first open of the Vault, once per account on this device. A SecureStore flag `besync.vault.unlockSeen.<userId>` is set when the moment starts, so it never replays. A storage failure skips the moment. If a per-match Vault comes later, the key can include the match id.
2. **Thread context without new route params.** navigation/types.ts is untouched. The Chats list keeps the loaded conversations in memory (features/chat/conversationStore.ts). The thread reads openingContext and closed from there. If the thread was opened from a push and the list is not in memory, it fetches GET /chat/conversations once and ignores errors.
3. **Day chips.** The server sends no window, so the app computes it as the server does: Amsterdam today to +14, with the EU DST rule written in code (no Intl, because Hermes time-zone support varies). The device time zone is never used. The overlap shown comes from the server.
4. **"Quiet" chat:** not closed and no message for 3 or more days. Reply / Close kindly appear on such rows in both the your-turn and their-turn sections.
5. **"Ready to meet?"** appears once both people have written 3 or more non-system messages, or while a plan is proposed or confirmed. It then shows the plan and a "View the plan" button. A calendar button in the header always opens Plan a date while the chat is writable.
6. **Thread menu:** added "Close kindly" next to Report and Block.
7. **Your-turn chip:** a "Your turn" badge in the thread header when the other person wrote last.
8. **MessageBubble** time is now HH:mm built by hand instead of toLocaleTimeString.
9. **VaultScreen buttons.** The design Button's secondary and quiet text roles are made for the light ground. On the dark Vault I used the primary Button and a small VaultLink in the seal colour instead of changing design/.
10. **Extra files.** I split the screens into more files under features/ to keep each one small. All of them sit in the Part C folders.
11. **No new analytics events.** New event names would mean changing services/analytics.ts.

## Kept behaviour
- T-065/T-066: the thread still uses useChatThread unchanged (paging via loadMore and hasMore, reconnect catch-up, typing, read state, the first_message_sent rule). The thread list stays an inverted FlatList, as the plan says.
- Safety: Report (ReportModal unchanged), Block (same Alert, one block request at a time, emitUserBlocked, subscribeUserBlocked), blockedReason.
- Push: askInContext on Chats focus. Vault API calls and dialogs are unchanged.

## Needs outside my file set
Nothing required. Possible follow-ups:
- design/Button: a variant for the dark Vault ground.
- The knip hint to remove @babel/runtime from ignoreDependencies (kept as the brief says).

## Not verified
- Not run on a device or simulator: FlashList v2 layout, expo-image, the Reanimated pulse, the Share sheet and the Sheet keyboard handling were checked in jest only.
- Mobile verification is tsc + jest (partial, per CLAUDE.md).
