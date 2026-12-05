# BeSync UI/UX direction (T-064, 2026-11-28)

Research report (opus, read-only, code + web sources). Status: **decision pending (owner)**. Principles only — no app's look, trade dress, names or assets are copied.

## 1. Why the current UI looks amateur (code evidence)
- No brand palette: default Tailwind indigo/slate (`apps/mobile/src/constants/index.ts:39,48`); swipe overlays use off-palette Material green/red (`DiscoverScreen.tsx:693,698`). `app.json` says light, screens are hard-coded dark slate. No semantic or light/dark token layer.
- No typography system: no `fontFamily` anywhere; `FONT_SIZES` is a size list without line-height/weight/roles (`constants/index.ts:78-86`); 56 literal `fontSize` values in screens.
- Ad-hoc styling: 36 hex literals, 41 literal paddings/margins, radii 8/10/12/16/18/20 with no scale.
- Emoji as icons and illustration (tabs, empty states, Vault title, ✕/♥ action glyphs).
- Janky motion: `PanResponder` + `Animated` with `useNativeDriver: false` for the swipe (`DiscoverScreen.tsx:273-297`) runs on the JS thread; no haptics, no reduce-motion, bare `ActivityIndicator` (41×), no skeletons.
- Product mismatch: Discover is "photo + name + bio" and likes the whole card (Tinder model) — contradicts "Don't just match". Report, Sync Signal and Block are equal-weight text links in one row.
- Plain RN `Image` (no caching/blurhash), `FlatList` for long lists.
- Keep: 78 accessibility labels, hitSlop, the a11y guard test, New Architecture enabled, gesture-handler installed.

## 2. Market (principles)
- Hinge: prompt-driven profiles, like/comment one specific item; AI Prompt Feedback coaches without writing; Match Note; Convo Starters; "Your Turn". Weak: paywall pressure, like economy fatigue.
- Tinder: infinite deck; Face Check video selfie (60% fewer bad-actor encounters reported); Chemistry AI matching. Weak: gamified, opposite of serious intent.
- Bumble: ID verification badge, harmful-message flagging, interest-based Discover. Weak: unclear direction.
- Muzz: every profile selfie-verified, ID badge, Chaperone mode — intent-first works. Weak: privacy concerns (Mozilla).
- Wellbeing: burnout widely reported (figures vary); relationship-seeking users did not get lonelier, like-chasers did; Gen Z cool on AI features → AI should coach quietly.

## 3. Trends 2026–2028
1. Content-level liking with a reason. 2. Liveness/ID verification by default. 3. AI coaching that never writes for the user. 4. Intention/compatibility up front. 5. Finite daily sets and "your turn" etiquette. 6. Voice/video profiles. 7. Platform languages: Liquid Glass (glass only on controls/navigation, respect Reduce Transparency) and Material 3 Expressive (spring motion, bolder shape/type). 8. Accessibility becomes law: European Accessibility Act since 28 June 2025 (EN 301 549 → WCAG 2.1 AA, WCAG 2.2 coming) — whether a dating app with IAP is in scope needs legal advice.

## 4. Criteria (weights from goals)
C1 fit with serious-relationship positioning 25% · C2 perceived quality/delight 20% · C3 usability & accessibility 15% · C4 performance on mid-range Android 15% · C5 cost/risk for a small team 15% · C6 future-proofing 10%.

## 5. Design directions (1–5, weighted)
| | C1 | C2 | C3 | C4 | C5 | C6 | Total |
|---|---|---|---|---|---|---|---|
| **A. Editorial, prompt-first "slow dating"** — scrollable profile story, like/comment one photo/prompt/voice clip, finite daily set, intention badge up top, Vault as a calm sealed space | 5 | 4 | 4 | 4 | 3 | 5 | **4.25** |
| B. Polished swipe deck | 2 | 4 | 3 | 4 | 4 | 2 | 3.20 |
| C. Platform-native glass/expressive | 3 | 4 | 3 | 3 | 2 | 4 | 3.15 |

Recommendation: **A with a light touch of C** — glass only on chrome (tab bar, sticky action bar, sheets) via `expo-glass-effect` with a blur fallback and Reduce Transparency check; spring motion tokens; no dual per-platform look. Brand: warm distinctive palette (deep ink + one "sync" accent, light-first with real dark mode), a display serif for names/prompts + humanist sans for UI (open-licence, Dynamic Type), 8pt rhythm, custom or Phosphor/Lucide icons instead of emoji, one signature "sync" pulse when the Vault unlocks, commit-weight haptics on Like and Sync Signal.

## 6. Tech stack (Expo SDK 54 / RN 0.81 / New Architecture)
| | Score | Notes |
|---|---|---|
| **S1. Typed tokens + Unistyles 3 + Reanimated 4 + RNGH + expo-image + FlashList v2 + expo-haptics + expo-glass-effect/expo-blur** | **4.35** | Unistyles 3 stable (New Arch, RN 0.78+, Nitro); Reanimated 4 ships with SDK 54; FlashList v2 New-Arch only; GlassView in SDK 54 (Xcode 26) |
| S2. Tamagui v2 + Reanimated driver | 3.45 | big migration, compiler complexity, v2 RC |
| S3. NativeWind v5 + gluestack v5 | 3.45 | preview/alpha |

Recommendation: **S1**, adopted incrementally; Skia later only for the Vault visual; skip Moti; stay on React Navigation (revisit Expo Router native tabs at SDK 55+).

## 7. Phased plan
- **Phase 0 — foundation (~1–2 weeks):** `src/design/` tokens (semantic color light/dark, type roles with size/line-height/weight, 8pt spacing, radius, elevation, motion springs + reduce-motion variants); font loading + scaling rules; primitives (Text, Button variants, Icon, Avatar, Chip/Badge, Card, Sheet, Skeleton, EmptyState, Toast, PressableScale + haptics, GlassBar); ESLint rule banning hex/fontSize literals in screens.
- **Phase 1 — five highest-impact screens:** Discover as profile story with content-level like/comment and "N of today's set", Sync Signal as a distinct primary action, Report/Block in an overflow sheet · PublicProfile · Chat thread (bubbles, "your turn", starters from the liked item, safety entry) · Vault (calm private language + unlock moment) · Welcome/Login/onboarding shell (verification framed as trust).
- **Phase 2 — the rest:** Profile/edit, prompts editor, Sync Signals, Premium (honest non-renewing presentation), Settings, Verification, Blocked users, legal, Update-required, empty/error states.
- **Packages (owner's download approval, pin with `npx expo install`):** react-native-reanimated, react-native-worklets, react-native-unistyles, react-native-nitro-modules, (react-native-edge-to-edge — verify), expo-image, @shopify/flash-list, expo-haptics, expo-blur, expo-glass-effect, expo-font, two @expo-google-fonts packages, an icon set + react-native-svg; later @shopify/react-native-skia.
- **Risks:** new dev/EAS build for native modules; Babel plugin setup; glass iOS 26 only (fallback); no mobile UI tests (add snapshot tests of primitives + device QA); scope creep (freeze Phase 1 screens); font size; content-level likes need a backend contract change (like target id) + spec.
- **Success measures:** moderated test with 5–8 Amsterdam users 25–40 (onboarding, content like with comment, Sync Signal, report) + 5-second first-impression test before/after; WCAG 2.2 AA audit (contrast, 44/48pt targets, VoiceOver/TalkBack, Dynamic Type 200%, reduce motion/transparency); mid-range Android budgets (60 fps gestures, <1% JS drops, cold start <2.5 s, first Discover profile <1.5 s on 4G); PostHog like-with-comment rate, match→first message, "your turn" response, D7/D30 retention.

## 8. Not verified
Hinge like limits; Material 3 Expressive study count; burnout survey figures/year; final Tamagui v2 / NativeWind v5 status; EAA scope for BeSync (legal); EN 301 549 v4.1.1 citation; exact SDK-54-pinned package versions and the Unistyles edge-to-edge peer; app not run on a device.

## Sources
[Expo SDK 54](https://expo.dev/changelog/sdk-54) · [expo-glass-effect v54](https://docs.expo.dev/versions/v54.0.0/sdk/glass-effect) · [Expo SDK 55](https://expo.dev/changelog/sdk-55) · [Unistyles 3.0 (Expo blog)](https://expo.dev/blog/unistyles-3-0-beyond-react-native-stylesheet) · [Tamagui v2](https://tamagui.dev/blog/version-two) · [NativeWind v5 plan](https://github.com/nativewind/nativewind/discussions/1818) · [gluestack v5 alpha](https://gluestack.io/blogs/gluestack-ui-v5-alpha-release) · [FlashList v2](https://shopify.engineering/flashlist-v2) · [Apple HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials) · [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass) · [WWDC25 219](https://developer.apple.com/videos/play/wwdc2025/219/) · [Hinge 2025 product evolution](https://hinge.co/newsroom/hinge-2025-product-evolution) · [Hinge Prompt Feedback](https://hinge.co/newsroom/about-prompt-feedback) · [Hinge Convo Starters](https://hinge.co/newsroom/convo-starters) · [Tinder Face Check (TechCrunch)](https://techcrunch.com/2025/10/22/tinder-will-require-new-users-in-the-us-to-verify-their-identity-with-a-selfie) · [Bumble ID verification](https://techcrunch.com/2025/03/17/bumble-heightens-safety-measures-with-new-id-verification-feature/) · [Muzz help](https://muzz.com/en-CA/help/getting-started/how-is-muzz-halal) · [Mozilla: Muzz](https://foundation.mozilla.org/privacynotincluded/muzz/) · [Bloomberg Gen Z AI (Fortune)](https://dc.fortune.com/2025/07/17/dating-apps-ai-gen-z-bloomberg-study) · [EAA FAQ (Deque)](https://www.deque.com/blog/european-accessibility-act-eaa-top-20-key-questions-answered/) · [EAA, EN 301 549, WCAG (Acquia)](https://www.acquia.com/blog/making-sense-european-accessibility-act-en-301-549-and-wcag)
