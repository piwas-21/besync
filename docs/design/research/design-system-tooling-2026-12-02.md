# Design-system tooling research, 2026-12-02

Status: research only, no code changed. Decision input for one design system shared by the mobile app and the landing page.

## Scope and starting point

- **Mobile**: Expo SDK 58.1 ([released 2026-10-15](https://expo.dev/changelog/sdk-58), React Native 0.88), RN 0.88.1, Reanimated 4.7, react-native-svg 15.16, TypeScript 6, jest-expo. Hand-written tokens in `apps/mobile/src/design/tokens/` (`palette.ts` with light/dark hex values and WCAG notes, `colors.ts` semantic roles, `typography.ts`, `motion.ts`, `elevation.ts`, `spacing.ts`, `radius.ts`) plus own components. Fonts Fraunces + Inter via `@expo-google-fonts/*` (static instances). Icons `phosphor-react-native` 3. `expo-blur`, `expo-haptics`, `expo-glass-effect` already installed.
- **Landing**: `apps/web/landing`, Vite 7 + React 19, hand-written CSS variables (`design-tokens.css`, `design-tokens-responsive.css`) and CSS modules, Playwright e2e present.
- **Goal**: distinctive, soft, calm, premium; excellent motion and accessibility; light + dark.
- **Hard constraints**: the owner tests in **Expo Go**, so anything that needs a custom dev build is a later-phase item; CI must stay green; no change may break the running app.

Legend: **Maturity** = Stable / RC / Beta / Experimental / Early access. **Fit** = fit for BeSync's stack and goal. **(unverified)** = seen only in secondary sources, or not confirmed against an official changelog on 2026-12-02. Star counts were not retrievable reliably in this pass and are omitted rather than guessed.

---

## 1. Token pipeline

| Tool | Maturity | Fit | Risk |
|---|---|---|---|
| [W3C DTCG Format 2025.10](https://www.designtokens.org/tr/2025.10/) (Format, Color, Resolver modules) | First stable version, [published 2025-10-28](https://www.w3.org/community/design-tokens/2025/10/28/design-tokens-specification-reaches-first-stable-version/) | High: vendor-neutral JSON; Color module stores OKLCH/Display-P3; [Resolver module](https://www.w3.org/community/reports/design-tokens/CG-FINAL-resolver-20251028/) models light/dark as modes; `duration` and `cubicBezier` types cover motion | Community Group report, not a W3C Recommendation; tool support for composite tokens lags primitives; springs and haptics need `$extensions` |
| [Style Dictionary v5](https://github.com/amzn/style-dictionary) | Stable; DTCG is the base format; 5.5.0 seen in a [July 2026 dependency bump](https://github.com/nl-design-system/example/pull/994) (release date unverified) | High: largest ecosystem, custom formats for TS and CSS; [zeroheight moved its exporter onto it](https://help.zeroheight.com/hc/en-us/articles/48049028236187) | JS-heavy config; first-class Resolver support unverified, so light/dark wiring may be manual |
| [Terrazzo](https://github.com/terrazzoapp/terrazzo) (`@terrazzo/cli`, formerly Cobalt UI) | Stable 2.x: [2.0 = full DTCG 2025.10 incl. resolvers](https://unpkg.com/@terrazzo/cli@2.4.0/CHANGELOG.md); 2.2.0 on 2026-05-16 per [Snyk](https://security.snyk.io/package/npm/%40terrazzo%2Fcli); 2.4.0 published | High: DTCG-native, resolvers for modes, built-in lint incl. [`a11y/min-contrast`](https://terrazzo.app/docs/linting/) (WCAG 2.2 ratios for declared token pairs) and `a11y/min-font-size`, CSS-variable and JS/TS plugins | Smaller community; 2.4.0 already follows a newer DTCG editor's draft with a breaking change, so pin exact versions |
| [Tokens Studio for Figma](https://docs.tokens.studio/figma/export/) | Stable (2.11 on [2026-02-04](https://tokensstudio.featurebase.app/changelog/2110-3)) | Medium: only useful once a designer works in Figma; DTCG output is a setting | Themes export needs a Pro licence; a second source of truth if not disciplined |
| Figma native Variables to DTCG export | Rolling out; gaps reported ([no composites](https://dev.to/slafleche/even-figma-isnt-sure-about-its-own-design-tokens-4mko), [no descriptions](https://forum.figma.com/ask-the-community-7/native-variable-export-feature-47831)) | Low today: the repo, not Figma, is the source of truth | Coverage unclear; import helper at best |
| [Supernova](https://www.supernova.io/) | Stable SaaS | Low: token + docs platform for multi-team orgs | Paid seats and lock-in; overkill for a one-developer team (pricing unverified) |

**Recommendation**: the repo stays the single source of truth. Author tokens once as **DTCG 2025.10 JSON** in a new workspace package (for example `packages/design-tokens/`), colours in OKLCH, one Resolver file with `light` and `dark` modes. Build with **Terrazzo** to emit (a) `tokens.generated.ts` for RN with sRGB hex/rgba values and (b) `tokens.generated.css` with CSS variables for the landing. Keep **Style Dictionary v5** as the fallback: both read the same DTCG JSON, so the choice is reversible. Commit the generated files and add a CI check that regenerating produces no diff. Figma or Tokens Studio only when a designer joins.

---

## 2. Colour science

| Tool / method | Maturity | Fit | Risk |
|---|---|---|---|
| OKLCH (CSS Color 4) | Supported in all evergreen browsers | High for authoring: even perceived lightness makes calm warm-neutral ramps and matched light/dark steps easy | RN has no `oklch()`; convert to sRGB at build time with gamut mapping |
| [culori](https://culorijs.org/) / [Color.js](https://colorjs.io/) | Stable libraries | High: OKLCH to hex conversion, gamut mapping, contrast maths inside the token build | Dev-time only |
| [Radix Colors](https://www.radix-ui.com/colors) | Stable 12-step scales, light/dark, alpha variants | High as a *model*: steps 1-2 backgrounds, 3-5 component states, 6-8 borders, 9-10 solids, 11-12 text | Stock hues read as "Radix"; borrow the step semantics, not the hues |
| [Adobe Leonardo](https://leonardocolor.io/) (`@adobe/leonardo-contrast-colors`) | Stable, open source | High: generates colours *by target contrast ratio* against each theme background | WCAG 2 ratios by default; hand-tune brand hues |
| [Material Color Utilities / HCT](https://github.com/material-foundation/material-color-utilities) | Stable | Medium: tonal palettes with guaranteed tone gaps | Pulls the look toward Material You, not distinctive |
| WCAG 2.2 contrast (4.5:1 text, 3:1 large text and UI) | Normative today | Required baseline for stores and law | Strict on large light text, lenient in dark mode |
| [APCA](https://git.apcacontrast.com/) / WCAG 3 | Not adopted: [WCAG 3 contrast algorithm still to be determined](https://adrianroselli.com/2026/04/wcag3-contrast-as-of-april-2026.html); W3C published [updated WCAG 3 drafts in September 2026](https://www.w3.org/WAI/WCAG3) | Useful as an *advisory* second check, especially dark mode and thin Fraunces display sizes | Not a compliance target; W3C advises meeting WCAG 2.2 now |

**Recommendation**: author brand and neutral ramps in **OKLCH** with **Radix-style 12-step semantics** (warm "ground" neutrals, sync red, trust green, gold), pick text and border steps with **Leonardo-style contrast targets**, convert with **culori** inside the Terrazzo build (RN gets hex; the landing can get `oklch()` with an sRGB fallback). CI gate: every semantic foreground/background pair in both themes passes **WCAG 2.2 AA**; print APCA Lc next to it as advisory. Carry over the existing contrast intents from `palette.ts` (for example `control` 3:1 per WCAG 1.4.11, gold 3:1) as test cases.

---

## 3. RN styling and component layer

| Option | Maturity | Fit | Risk |
|---|---|---|---|
| **Own components + StyleSheet + theme hook (today)** | In production in BeSync | High: full control of the distinctive look, zero migration, Expo Go friendly | Theme switch re-renders; discipline needed to avoid hard-coded values |
| [Unistyles 3](https://github.com/jpudysz/react-native-unistyles) | Stable since [July 2025](https://expo.dev/blog/unistyles-3-0-beyond-react-native-stylesheet); 3.3.x seen ([README](https://unpkg.com/react-native-unistyles@3.3.0/README.md)); New Architecture only, Expo SDK 53+ | High technically: StyleSheet-compatible API, themes and breakpoints in C++, theme change without React re-render; the easiest drop-in for own components | Native module: [dev client or prebuild only, **no Expo Go**](https://reactnativeunistyles.vercel.app/start/setup/); adds a Babel plugin |
| [Tamagui](https://tamagui.dev/) v2/v3 | [v2 post 2025-12-29](https://tamagui.dev/blog/version-two); v3 post dated 2026-07-10 per [upgrade guide](https://tamagui.dev/docs/guides/how-to-upgrade) | Medium: compiler, tokens and themes, web + native | Two majors in seven months; large API surface; components carry a recognisable look; heavy migration |
| [NativeWind](https://www.nativewind.dev/) v4 / v5 | v4.2.7 stable on Tailwind v3; v5 is [5.0.0-rc.0 (2026-09)](https://github.com/nativewind/nativewind/discussions/1818), Tailwind v4 | Medium: shared Tailwind vocabulary with web | v5 not stable; className styling is a rewrite of every screen |
| [Uniwind](https://github.com/uni-stack/uniwind) | 1.6+ per [community reference](https://www.skills.sh/uni-stack/uniwind/uniwind) (unverified); Tailwind v4, Expo SDK 54+; free + paid Pro | Medium: fastest Tailwind-on-RN binding, from the Unistyles authors, Expo Go supported in the free tier ([docs](https://docs.uniwind.dev/pro-version)) | Young; same full-rewrite cost as NativeWind |
| [gluestack-ui](https://gluestack.io/) v5 | [Stable 2026-06-25](https://gluestack.io/blogs/gluestack-ui-v5-stable-release), Tailwind v4 via NativeWind v5 / Uniwind | Low: copy-paste component kit, generic shadcn look | Depends on NativeWind v5 RC; churn v3 to v5 in ten months |
| [Restyle](https://github.com/Shopify/restyle) (Shopify) | Stable but quiet; no 2026 release found in this pass (unverified) | Low-medium: typed theme props | Maintenance signal weak |
| [react-native-reusables](https://github.com/founded-labs/react-native-reusables) | Active; shadcn-style, NativeWind or Uniwind, CLI | Low: good primitives, generic look | Requires a Tailwind layer first |
| [Expo UI](https://docs.expo.dev/versions/latest/sdk/ui/) (`@expo/ui`, SwiftUI / Jetpack Compose) | [Stable since SDK 56](https://expo.dev/blog/expo-ui-stable-sdk-56) | Medium for specific native controls (pickers, menus, iOS `glassEffect()`) | Native look by design, not brand look; check Expo Go availability per component |

**Recommendation**: **keep own components and hand-built primitives**; do not adopt a UI kit. A kit would trade the distinctive look for a generic one and force a rewrite, against the "never break" constraint. Improve the layer instead: generated tokens behind the existing `design/theme.ts` API, a small set of primitives (`Text`, `Surface`, `Button`, `Pressable`, `Sheet`, `Chip`) that consume only semantic tokens, and an ESLint rule against raw hex and magic numbers in screens. Re-evaluate **Unistyles 3** when the project moves from Expo Go to development builds (it is the only option that keeps the StyleSheet mental model). Use **Expo UI** selectively for native pickers and menus.

---

## 4. Motion and feel

### Mobile

| Tool | Maturity | Fit | Risk |
|---|---|---|---|
| [Reanimated 4](https://docs.swmansion.com/react-native-reanimated/) CSS animations and transitions | Stable since [July 2025](https://swmansion.com/blog/reanimated-4-stable-release-the-future-of-react-native-animations-ba68210c3713); BeSync on 4.7 | High: declarative state transitions (`transitionProperty`, `transitionDuration`, `cubicBezier`) map one-to-one to motion tokens; shared values remain for gestures and scroll | [CSS on SVG experimental (default on since 4.4)](https://docs.swmansion.com/react-native-reanimated/docs/guides/animating-svg); [Android CSS opacity transitions behind a flag in 4.6](https://swmansion.com/changelog/reanimated-4-6-0/) |
| Reanimated shared element transitions | [Experimental behind `ENABLE_SHARED_ELEMENT_TRANSITIONS` in 4.2-4.7, on by default from 4.8](https://docs.swmansion.com/react-native-reanimated/docs/shared-element-transitions/overview) | High for photo-to-profile transitions | BeSync's 4.7 is in the experimental window; wait for the Expo SDK that ships 4.8+ |
| [Moti](https://github.com/nandorojo/moti) | 0.30.0, still documented as "powered by Reanimated 3" | Low: Reanimated 4 CSS API now covers its use case | No confirmed Reanimated 4 support; avoid |
| [React Native Skia](https://shopify.github.io/react-native-skia/) | Stable; [included in Expo Go](https://docs.expo.dev/versions/v58.0.0/sdk/skia/); 3.0 on Graphite/WebGPU reported by [ITNEXT](https://itnext.io/the-great-graphite-migration-derek-joins-fat-fighters-and-a-leaderboard-for-your-dependency-tree-f05dd1889faa) (unverified) | High for the "soft premium" layer: slow aura/mesh-like gradients via runtime shaders, blur, grain, Sync Signal visuals | GPU and battery cost; keep to one canvas per screen, pause off-screen, static image under Reduce Motion; web needs CanvasKit |
| [Rive](https://rive.app/docs/runtimes/react-native) (`@rive-app/react-native`, Nitro) | v0.5 on new native runtimes; [Margelo rewrite](https://blog.margelo.com/rewriting-rive-react-native-with-nitro-modules) reports large load-time gains | High for interactive illustration (state machines, data binding) | [Needs a development build, not Expo Go](https://rive.app/docs/runtimes/react-native/adding-rive-to-expo); breaking API changes in 0.5 |
| [lottie-react-native](https://github.com/lottie-react-native/lottie-react-native) / [dotLottie RN](https://www.npmjs.com/package/@lottiefiles/dotlottie-react-native) | lottie-react-native 7.3.6 (Feb 2026, [Socket](https://socket.dev/npm/package/lottie-react-native/overview/7.3.6)); dotLottie RN 0.x, not in Expo Go | Medium: one-off celebratory moments (match, verified badge) | Linear playback, no state machine; large JSON; prefer Rive later |
| [expo-haptics](https://docs.expo.dev/versions/latest/sdk/haptics/) | Stable, installed | High: semantic haptic tokens (select, confirm, success, warning) paired with motion | Over-use feels cheap; respect system settings |
| [expo-blur](https://docs.expo.dev/versions/latest/sdk/blur-view/) | Stable, installed | High: frosted sheets and headers on both platforms | Android blur cost on low-end devices |
| [expo-glass-effect](https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/) (iOS 26 Liquid Glass) | Stable API; **iOS 26+ only, falls back to a plain `View` elsewhere**; `isLiquidGlassAvailable()` | Medium: native-feeling tab bar and floating controls on iOS 26 | Android gets nothing; must wrap with an `expo-blur` fallback and honour Reduce Transparency |

### Web (landing)

| Tool | Maturity | Fit | Risk |
|---|---|---|---|
| CSS transitions, `@starting-style`, scroll-driven animations | Broadly supported (scroll-driven support in Safari/Firefox unverified for this date) | High: zero JS, reads motion tokens from CSS variables | Progressive enhancement needed |
| [View Transitions](https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available) | Same-document: Baseline Newly available (Oct 2025, Firefox 144). Cross-document: [partial in Firefox](https://caniuse.com/cross-document-view-transitions), an [Interop 2026](https://hacks.mozilla.org/2026/02/launching-interop-2026/) focus | Medium-high for section/page morphs | Treat as enhancement |
| [Motion](https://motion.dev/docs/changelog) (ex Framer Motion) | Stable; 14.x line per changelog (exact latest unverified) | High: springs, layout animations, `useReducedMotion`, React 19 | Bundle size; use the `m`/`LazyMotion` subset |
| [GSAP](https://gsap.com/) | Stable; [100% free incl. former Club plugins since 2025](https://webflow.com/blog/gsap-becomes-free) | Medium: best for complex scroll stories | Licence forbids use in a competing no-code animation tool (not BeSync's case); imperative style next to React |
| [Lenis](https://github.com/darkroomengineering/lenis) smooth scroll | Stable (version unverified) | Low: hijacked scroll fights the "calm" and accessibility goals | Can break keyboard/AT expectations; skip or disable under reduced motion |

**Recommendation**: define **motion tokens once** (durations, `cubicBezier` easings in DTCG; spring configs in `$extensions`) and consume them in Reanimated 4 CSS transitions and in CSS/Motion on the web, so both surfaces "breathe" the same way. Calm motion grammar: 180-280 ms for state, 320-480 ms for spatial moves, soft decelerating curves, springs with high damping, no bounce on content. Use **Skia** sparingly for one signature ambient layer, **expo-blur** as the universal depth material with **expo-glass-effect** as an iOS 26 enhancement, and **expo-haptics** via a semantic map. Every animation reads Reanimated `useReducedMotion()` / `ReduceMotion.System` and CSS `prefers-reduced-motion`; glass/blur respect Reduce Transparency. Defer Rive and shared element transitions until dev builds and Reanimated 4.8+.

---

## 5. Typography

**Platform facts**: Expo SDK 58 / RN 0.88 is the first version with [variable fonts on Android and iOS and the `fontVariationSettings` style prop](https://docs.expo.dev/develop/user-interface/fonts) (Android 10+ for variable files; on iOS a file without named instances renders only its default face; `useFonts` reads only the weight axis, other axes come from `fontVariationSettings`). Variable support is new: keep static fallbacks until verified on real devices. `@expo-google-fonts/*` ships static instances, so axes like Fraunces `SOFT` need the variable TTF from the font repo.

**NL/TR coverage**: Turkish needs `ğ Ğ ş Ş ı İ ç Ç ö Ö ü Ü`, Dutch needs `é ë ï ó` and the `IJ` digraph; all sit in Latin Extended-A / latin-ext. Check each candidate's glyph set before adoption. Casing trap: `textTransform: 'uppercase'` and JS `toUpperCase()` turn Turkish `i` into `I`, not `İ`; use `toLocaleUpperCase('tr')` on mobile and correct `lang` attributes on the web.

| Pairing (display + text) | Licence / cost | Fit | Risk |
|---|---|---|---|
| **[Fraunces](https://github.com/googlefonts/fraunces) variable + [Inter](https://rsms.me/inter/) variable** (current families, new axes) | OFL, free | High: Fraunces has `opsz` 9-144, `wght`, `SOFT` 0-100, `WONK` ([Google Fonts axes](https://fonts.google.com/specimen/Fraunces/about)); `SOFT` 50-100 gives exactly the soft-premium tone; [Inter 4](https://github.com/rsms/inter/releases) folded Inter Display into an `opsz` axis (14-32), latest 4.1 | Fraunces is popular in 2024-26 editorial brands; distinctiveness comes from `SOFT` + `opsz` tuning; Turkish coverage via latin-ext (verify glyphs) |
| Fraunces + [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) | OFL, free | High: warmer, narrower sans than Inter, variable width | Fewer weights than Inter for dense UI (unverified) |
| [Newsreader](https://fonts.google.com/specimen/Newsreader) + [Hanken Grotesk](https://fonts.google.com/specimen/Hanken+Grotesk) | OFL, free | Medium-high: calmer, more literary than Fraunces; Newsreader has `opsz` | Less "soft", more editorial |
| [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif) + Instrument Sans | OFL, free | Medium: elegant condensed display | Instrument Serif has Regular/Italic only, display use only |
| [Fontshare](https://www.fontshare.com/) Gambetta or Erode + Satoshi or General Sans | ITF Free Font License, commercial use reported free ([summary](https://madegooddesigns.com/fontshare/)) | Medium: fresh, less common on Google Fonts | Licence text and Turkish glyphs unverified; not on Google Fonts CDN |
| [Recoleta](https://latinotype.com/recoleta/) + Inter | Commercial, app licence needed (price unverified) | Medium: the archetypal "soft" serif | Paid, and widely used by wellness brands, so less distinctive |

**Recommendation**: keep **Fraunces + Inter** (brand continuity, both OFL, both already loaded) and make them distinctive through axes: Fraunces display at `SOFT` ~60-100 with optical sizing, Inter for UI with tabular figures where numbers align. Ship the variable TTFs behind a feature flag with the current static files as fallback; verify on an Android 10+ and an iOS device. Shortlist B for a later visual test: Fraunces + Instrument Sans. Same files feed the landing as self-hosted `woff2` with `font-display: swap` and subsetting (latin + latin-ext).

---

## 6. Icons, illustration and AI design tools

| Tool | Maturity | Fit | Risk |
|---|---|---|---|
| [Phosphor](https://phosphoricons.com/) (`phosphor-react-native` 3, `@phosphor-icons/react`) | Stable; six weights incl. duotone ([comparison](https://www.pkgpulse.com/guides/lucide-vs-heroicons-vs-phosphor-react-icon-libraries-2026)) | High: already installed; `light`/`regular` for calm UI, `duotone`/`fill` for active and selected states; same set on web | Large set, so keep a curated allow-list for consistency |
| [Lucide](https://lucide.dev/guide/packages/lucide-react-native) | Stable, very popular | Medium: clean but single weight (stroke width only), very common look | Migration churn for no gain |
| Custom icon set | n/a | High for 5-10 brand glyphs only (Sync Signal, Vault, Ghost-free badge) | Design time; draw on Phosphor's 256 grid and stroke for coherence |
| Custom SVG illustration + Reanimated | Stable | High: lightweight, theme-aware via tokens, Expo Go friendly | Hand animation effort |
| Rive / Lottie | See section 4 | Rive later (dev build), Lottie for rare hero moments | Asset weight, Expo Go limits |
| [Google Stitch](https://stitch.withgoogle.com/) | Free Google Labs product; [March 2026 update](https://nervegna.substack.com/p/vibe-design-is-real-inside-google), `DESIGN.md` export | Medium for exploration: fast screen/moodboard variants | [Reviewers: inspiration, not production](https://designproject.io/blog/google-stitch-review/); web/Flutter/SwiftUI output, not RN with BeSync tokens |
| [Figma Make](https://www.figma.com/make/) | Stable, paid Figma seat | Medium if Figma is adopted: prompt-to-prototype inside Figma | Little independent evidence found in this pass (unverified) |
| [v0](https://v0.dev/) | Stable SaaS | Medium for landing sections (React + Tailwind/shadcn) | Generic shadcn look unless fed BeSync tokens; web only |
| [Figma Code Connect](https://developers.figma.com/docs/code-connect) | Stable; RN supported; [Organization/Enterprise plan required](https://github.com/figma/code-connect) | Low now | Paid tier; no Figma library yet |

**Recommendation**: stay on **Phosphor** with a curated allow-list and a token for weight (`regular` default, `duotone` or `fill` for selected); draw a handful of custom brand glyphs on the same grid. Illustration: **custom SVG motifs animated with Reanimated** now; Rive for interactive moments after the dev-build switch. AI tools are useful for *divergent exploration* (Stitch, v0 for landing sections) and as reference screenshots in visual QA, not as a source of production components; production code keeps flowing from the token package.

---

## 7. Docs and QA

| Tool | Maturity | Fit | Risk |
|---|---|---|---|
| [Storybook for React Native v10](https://storybookjs.github.io/react-native/blog/storybook-v10) | Stable; 10.6.0 seen ([README](https://unpkg.com/@storybook/react-native@10.6.0/readme.md)); Expo supported; on-device UI, or a parallel web Storybook via `@storybook/react-native-web-vite` | High: living catalogue of primitives in both themes; Metro stubs it out when disabled | ESM-only core; web rendering approximates native |
| [Chromatic for React Native](https://chromatic.com/docs/react-native) | **Early access**; runs RN Storybook on cloud simulators/emulators | Medium: best-in-class review workflow | Request-only, paid; Expo build step |
| [Maestro `assertScreenshot`](https://docs.maestro.dev/reference/commands-available/assertscreenshot) | Stable since CLI 2.2; [2.6 (2026-05-25)](https://maestro.dev/blog/maestro-cli-v2-6-0) | Medium-high: real-device visual regression of flows | Flaky without fixed data/state; needs simulator in CI |
| Playwright `toHaveScreenshot` on Expo web (390x844) and on the landing | Stable; Playwright already in the landing | High: cheap, CI-friendly, matches the existing visual-QA habit | Expo web is not a real device (report device checks as partial) |
| jest-expo unit tests on tokens | Stable, already present (`tokens.test.ts`) | High: contrast and parity assertions | None |
| [Figma Code Connect](https://developers.figma.com/docs/code-connect) | Stable | Low until a Figma library exists | Paid plan |

**Recommendation**: **Storybook RN v10** on-device plus the web build as the component catalogue (stories per primitive x light/dark x font scale 1.0/1.6 x reduced motion). Visual regression first with **Playwright screenshots** of Storybook-web and the landing in CI (cheap, deterministic), then **Maestro `assertScreenshot`** for a few key flows on simulators. Token tests: contrast gate, generated-equals-committed check, and parity with today's values. Chromatic only if the budget allows and RN support leaves early access.

---

## 8. Landing

| Option | Maturity | Fit | Risk |
|---|---|---|---|
| **Keep Vite 7 + React 19 + CSS modules** | Stable, in production | High: no rewrite; consumes `tokens.generated.css` directly | SPA HTML is thin for SEO unless pre-rendered |
| Pre-render the Vite app (static HTML per route at build time, e.g. a Vite SSG plugin or React Router framework-mode prerender) | Stable approaches (specific plugin choice unverified) | High: SEO and LCP gains with minimal change | Hydration mismatches to fix once |
| [Astro 6](https://astro.build/blog/astro-6) | Stable since 2026-03-10, Vite 7 based, React islands; Astro acquired by Cloudflare in Jan 2026 ([heise](https://heise.de/-11207142)) | Medium-high if the site grows into content (blog, help, city pages): ships zero JS by default, existing React components reusable as islands | A migration project; Astro 7 already appears on [release mirrors](https://www.gitclear.com/open_repos/withastro/astro/release/astro@7.0.0) (unverified), so expect churn |
| Next.js | Stable | Low: server features not needed for a marketing site | Heavier hosting/runtime model |
| [Tailwind CSS v4](https://tailwindcss.com/docs/theme) (`@theme` CSS-first config; [v4.3 current](https://tailwindcss.com/blog/tailwindcss-v4-3)) | Stable | Medium: `@theme` can be generated from the same tokens; would also share class vocabulary with Uniwind/NativeWind later | Rewriting working CSS modules gives little user value now |

**Recommendation**: **keep Vite + React + CSS modules**, replace the hand-written `design-tokens.css` values with imports of the generated token CSS (keep old variable names as aliases during migration), and add **build-time pre-rendering** for SEO. Revisit **Astro 6** only when content pages multiply. Tailwind v4 is optional; if adopted later, generate its `@theme` block from the same DTCG source instead of maintaining a second palette.

---

## Recommended stack (one line per layer)

- **Source of truth**: DTCG 2025.10 JSON in `packages/design-tokens/`, colours in OKLCH, one Resolver with `light`/`dark`.
- **Build**: Terrazzo CLI (pinned) to `tokens.generated.ts` (RN, hex) + `tokens.generated.css` (web variables); Style Dictionary v5 as fallback.
- **Colour**: Radix-style 12-step ramps, Leonardo-style contrast targets, culori conversion; CI gate WCAG 2.2 AA, APCA advisory.
- **RN styling**: own primitives + StyleSheet behind the existing `design/theme.ts`; no UI kit; Unistyles 3 re-evaluated at the dev-build switch.
- **Motion**: shared motion tokens; Reanimated 4 CSS transitions for state, shared values for gestures; reduced-motion everywhere.
- **Depth and texture**: expo-blur as base material, expo-glass-effect on iOS 26+, one Skia ambient shader layer at most per screen.
- **Haptics**: expo-haptics behind a semantic haptic-token map.
- **Typography**: Fraunces variable (`opsz`, `SOFT`) + Inter variable, static fallback, locale-aware casing for Turkish.
- **Icons and illustration**: Phosphor (curated, weight token) + a few custom glyphs; SVG + Reanimated motifs now, Rive after dev builds.
- **Docs and QA**: Storybook RN v10 (on-device + web), Playwright screenshot regression, Maestro `assertScreenshot` for key flows, token contrast/parity tests.
- **Landing**: Vite + React + CSS modules on generated CSS variables, build-time pre-render, Motion + CSS view transitions; Astro 6 only if content grows.

## Adoption plan (four phases, the app never breaks)

Each phase is its own task in `docs/tasks/LEDGER.md`, merges only with green CI, and ends with Expo Go test steps for the owner.

1. **Phase 1 — Token source with zero visual change.** Create `packages/design-tokens/` with DTCG JSON that encodes *today's* values exactly (OKLCH that round-trips to the current hex). Terrazzo emits TS and CSS. `apps/mobile/src/design/tokens/*.ts` re-export generated values behind the same names; a parity test asserts every exported value equals the old one. The landing imports the generated CSS and maps old variable names as aliases. CI: generated-files-up-to-date check + contrast gate (report-only at first). Result: one source, no pixel changes.
2. **Phase 2 — Colour and type refresh, opt-in.** Add new ramps (12-step, contrast-targeted) as *new* token names; switch semantic roles screen by screen behind a theme-version flag, with Playwright and Storybook screenshots before/after in light and dark. Add Fraunces/Inter variable files with static fallback and `SOFT`/`opsz` styles; fix Turkish casing. Contrast gate becomes blocking.
3. **Phase 3 — Motion, depth, haptics in primitives.** Add motion and haptic tokens; implement them in the shared primitives (Button, Pressable, Card, Sheet, Tab bar) with Reanimated 4 CSS transitions, reduced-motion and Reduce Transparency fallbacks, expo-blur base and iOS 26 glass enhancement, one optional Skia ambient layer. Storybook RN v10 lands here as the catalogue. Screens pick up the changes through primitives, not one-off edits.
4. **Phase 4 — QA hardening and native-only upgrades.** Visual regression in CI (Playwright on Storybook-web and landing; Maestro screenshots for onboarding, discovery, chat). Landing pre-rendering. When the project moves to development builds: evaluate Unistyles 3, introduce Rive illustrations, and turn on shared element transitions once Reanimated 4.8+ ships with the Expo SDK.

## Open points to verify before implementation

- Exact latest versions and dates: Style Dictionary 5.x, Terrazzo 2.x, Motion 14.x, Uniwind, React Native Skia 3.0.
- Whether `fontVariationSettings` with `useFonts` (not the config plugin) works in Expo Go SDK 58 on both platforms.
- Turkish and Dutch glyph coverage in the exact Fraunces and Inter variable files chosen.
- Whether each Phase 3 library (Skia features, expo-glass-effect, lottie-react-native) behaves the same in Expo Go SDK 58 as in a release build.
