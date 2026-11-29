# T-076 Part A report

Worktree: D:\ProfesionalDevelopment\AntigravityProjects\besync\.claude\worktrees\agent-a018cce43a408846c
Branch: worktree-agent-a018cce43a408846c
Commit: 8eec650c96d914a210a1187c6e5c0cfae0e89ea3 (feat: T-076 part A — i18n, Toast, safety helper, glass tab bar)
Status: done, git status clean after commit. Not pushed.

## Gates (apps/mobile)
- npx tsc --noEmit: exit 0
- pnpm test:ci: exit 0, 58 suites, 752 tests passed (about 31 new: i18n 9, Toast 8, useBlockUser 5, MainTabs 8 (was 1), DiscoverDeck failed-block 1)
- npx knip: exit 0 (only the pre-existing hint about @babel/runtime in knip.json)

## Exports for B and C (all paths under apps/mobile/src)

### i18n (i18n/index.ts)
- `t(key: TranslationKey, params?: TranslationParams): string` — `{name}` interpolation; unknown placeholder stays visible.
- `tp(key: PluralKey, count: number, params?: TranslationParams): string` — `{one, other}` entries, one when count === 1; `{count}` is filled automatically.
- `getLocale(): CoachLocale` ('en' | 'nl', resolved once from expo-localization getLocales()[0].languageCode; nl gives NL, anything else EN, a throw gives EN).
- `setLocaleForTests(locale: CoachLocale | null): void` — null re-resolves from the device on the next call.
- Types: `TranslationKey` (keys with plain string values), `PluralKey` (keys with {one, other} values), `TranslationParams` (Readonly<Record<string, string | number>>).
- i18n/types.ts: `Translations<T>`, `PluralEntry`, `Entry`.
- Namespace files: i18n/en/<ns>.ts exports `export const <ns> = { '<ns>.key': 'text', ... } as const;`. i18n/nl/<ns>.ts exports `export const <ns>: Translations<typeof en> = {...}` (import `type { <ns> as en } from '../en/<ns>'`). tsc fails on a missing or extra NL key.
- Keys are flat and prefixed with the namespace (`premium.passes.title`). A plural value is `{ one: '...', other: '...' }` in both languages.
- Real namespaces from A: common, tabs (also `nav.*` header titles), safety, toast. Stubs to REPLACE (each has one key `<ns>.stub`): B owns onboarding, prompts, premium, likes; C owns profile, settings, pause, discover. Replace the whole file in both en/ and nl/; do NOT edit i18n/dictionary.ts (aggregator spreads each namespace by name, so the exported const name must stay the namespace name).
- Jest (i18n/__tests__/i18n.test.ts) checks key parity, no empty values, equal placeholders and equal entry shape across all namespaces, so B and C get that for free.
- Existing keys B/C may reuse: common.cancel/close/ok/error/tryAgain; toast.genericError, toast.saved; safety.* (block flow, sheet).

### Toast (design/components/Toast.tsx, exported from design/components/index.ts and design/index.ts)
- `useToast(): { show(opts: { message: string; tone?: 'neutral' | 'success' | 'error'; durationMs?: number }): void }`
- `ToastProvider({ children })` — mounted in App.tsx inside ThemeProvider, around RootNavigator.
- Without a provider `show` is a silent no-op (existing tests need no wrapper). Tests that assert a toast must render `<ToastProvider>` and, because the host uses useSafeAreaInsets, either a `SafeAreaProvider initialMetrics={...}` or a jest mock of react-native-safe-area-context that provides useSafeAreaInsets (deckHarness already does).
- One toast at a time (new replaces old); default 4000 ms; live region polite plus AccessibilityInfo.announceForAccessibility; FadeInUp entering unless Reduce Motion. Shown at the top (below the safe-area inset) so the tab bar and keyboard stay clear. testIDs: `toast`, `toast-host`.
- Also added `IconName` type to design/components/index.ts exports.

### Block helper (features/safety/useBlockUser.ts)
- `useBlockUser(): { confirmBlock(userId: string, userName: string, onBlocked?: () => void, onFailed?: () => void): void; blocking: boolean }`
- Native Alert confirm (Cancel, destructive Block), single-flight, `safetyApi.blockUser`, `track('block_submitted')`, `emitUserBlocked(userId)`, then `onBlocked`. Failure: error toast with `getSafetyErrorMessage(err, t('safety.block.failed'))`, then `onFailed`.

### Navigation
- navigation/types.ts RootStackParamList now has `Onboarding: undefined` and `LikesReceived: undefined`. NOT registered in RootNavigator (B does that). AuthStackParamList still has Onboarding (B removes it with the AuthStack change).
- RootNavigator.tsx: local helper `stackHeader(colors, titleKey: TranslationKey, extra?: NativeStackNavigationOptions)` (not exported). B registering Onboarding/LikesReceived should use it for LikesReceived (add a `nav.likesReceived` key to i18n/en|nl/tabs.ts? tabs is A's file; simplest is B puts the header title key in its own namespace, since stackHeader accepts any TranslationKey).
- navigation/GlassTabBar.tsx: `GlassTabBar(props: BottomTabBarProps)`; renders options.title, tabBarAccessibilityLabel, tabBarBadge, tabBarIcon. MainTabs supplies those.

## What changed (files)
New: i18n/** (index, dictionary, types, en|nl x 12 namespaces, test), design/components/Toast.tsx, features/safety/useBlockUser.ts + test, navigation/GlassTabBar.tsx.
Edited: App.tsx (SafeAreaProvider + ToastProvider), design/components/index.ts, design/__tests__/components.test.tsx, features/chat/useThreadSafety.ts, features/chat/KindnessNudge.tsx, features/discover/SafetyOverflowSheet.tsx, features/discover/LikeSheet.tsx, features/discover/__tests__/DiscoverDeck.actions.test.tsx, navigation/MainTabs.tsx, navigation/RootNavigator.tsx, navigation/types.ts, navigation/__tests__/MainTabs.test.tsx.
MainTabs, RootNavigator, GlassTabBar and Toast carry the `// design: tokens-only` marker; the tokens and a11y guards pass. No COLORS left in MainTabs or RootNavigator. No console.log. All files under 400 lines.

## Acceptance mapping
- NL has exactly the EN keys, no empty values, same placeholders: i18n.test.ts "dictionary parity" (3 tests).
- t returns NL after setLocaleForTests(nl); de gives EN: i18n.test.ts "returns Dutch text...", "follows the device language: nl gives NL, de falls back to EN".
- Toast live region, auto-hide with fake timers, replace: components.test.tsx Toast "shows the message in a polite live region", "hides itself after 4000 ms", "a second toast replaces the first".
- useBlockUser: useBlockUser.test.tsx "blocks once even on a double tap, then emits the safety event and the analytics event", "Cancel calls nothing", "shows a toast, not an Alert, when blocking fails".
- Existing ChatThreadScreen and DiscoverDeck safety tests stay green unchanged (no error-Alert assertions existed). Added DiscoverDeck.actions "a failed block shows a toast (not an Alert)...".
- Tab bar: MainTabs.test.tsx "gives each tab an explicit, descriptive accessibility label and the tab role", "shows the your-turn count on the Chats tab and announces it in the label" (label "Chats, 2 waiting for your reply", badge 2), "shows no badge when nobody is waiting", "loads the count on focus and refreshes it on every tab press".
- Guards: a11y.test.ts and designTokens.test.ts pass (full suite green).

## Deviations
1. `TranslationKey` covers plain-string keys only; plural keys have their own type `PluralKey` used by `tp`. (Plan had one type; the split makes t/tp type-safe.)
2. `useBlockUser.confirmBlock` has an extra optional 4th argument `onFailed`. SafetyOverflowSheet passes `onClose` there: a toast shown while the Sheet Modal is open would sit behind it on iOS, so the sheet closes on failure.
3. App.tsx also mounts `SafeAreaProvider` (the toast host reads insets above the NavigationContainer). Minimal, additive.
4. Header titles of existing RootStack screens moved to i18n keys `nav.*` in the tabs namespace (the plan only said "COLORS replaced").
5. Toast host is an internal component (not exported) to keep knip green; only ToastProvider and useToast are public.
6. Tab bar a11y role is "tab" (was the default button role); labels kept identical in EN (Discover people tab, Chats tab, My profile tab).
7. In components.test.tsx the reanimated mock got `__esModule: true` so Animated.View resolves (the Toast needs it).

## Follow-ups (out of scope)
- features/chat/ThreadComposer.tsx still calls `checkKindness(draft, 'en')`: Dutch drafts are never checked. One line, switch to getLocale().
- Toast on top: screens with their own Modal (Sheet, ReportModal) hide it on iOS; fine for now because the only affected flow (block failure in the safety sheet) closes the sheet first.
- Pre-existing knip hint: remove @babel/runtime from ignoreDependencies in knip.json.
