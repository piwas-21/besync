# BeSync Design System 2.0: specification (draft for owner decision)

Date: 2026-12-02. Status: **draft**. The colour direction (§3) needs the owner's choice. Everything else applies to any direction.

**Request.** The owner (2026-12-02) asked for:
- a comprehensive analysis of BeSync's design system;
- an original, modern, soft and deeply calming colour and design language;
- that language used to rebuild both the landing page and the mobile app to a mature, distinctive level;
- a review of the tools on the market and what Bumble, Hinge, Breeze, Tinder, Badoo and Muzz use.

**Evidence behind this spec.** Each claim in those files has a source:
- [`research/competitor-design-systems-2026-12-02.md`](research/competitor-design-systems-2026-12-02.md): how competitors build their identity and design systems.
- [`research/design-system-tooling-2026-12-02.md`](research/design-system-tooling-2026-12-02.md): tools and libraries for an Expo 58 app plus a Vite landing page.
- [`research/calm-design-evidence-2026-12-02.md`](research/calm-design-evidence-2026-12-02.md): colour, motion and dating-psychology evidence, rated.
- [`research/competitor-gap-analysis-2026-12-01.md`](research/competitor-gap-analysis-2026-12-01.md): screen-level gaps (T-229..T-236).
- An audit of today's code: `apps/mobile/src/design/*` and `apps/web/landing/src/design-tokens*.css`.

**Supersedes** wherever they conflict:
- `besync_iconic_design_strategy.md` (cyan/violet "bioluminescent", Playfair);
- the colour section of `UI-UX-DIRECTION-2026-11-28.md`;
- the "Direction A" foundation on the design canvas.

Everything in `best-in-class-spec-2026-11-30.md` that is not covered here still applies.

---

## 1. Where we stand (audit summary)

**Design system audit.** 15 components and 6 illustrations reviewed. 11 issues found. Score: **68/100**.

| Area | State | Score |
|---|---|---|
| Token layer (mobile) | Clean semantic roles, dark parity, contrast comments; only `ErrorBoundary.tsx` hard-codes colours (old indigo) and ~9 raw paddings | 9/10 |
| Components | Button, Badge, Card, Chip, EmptyState, GlassSurface, Icon, PressableScale, RangeSlider, SegmentedControl, Sheet, Skeleton, Switch, Text, Toast; states and reduced motion handled; no Storybook | 7/10 |
| Brand distinctiveness | Warm neutral, terracotta and teal read as generic. The app icon is a placeholder. Splash and adaptive icon are pure `#FFFFFF`. Notification colour is Tailwind indigo `#6366F1` | 3/10 |
| One brand across surfaces | The landing page uses cyan/violet and Playfair on slate; the app uses terracotta and Fraunces on warm linen. No shared token source | 2/10 |
| Calm and evidence fit | Primary `#C2412D` is a saturated red-orange (OKLCH C ≈ 0.17). The evidence says saturation drives arousal and red reads as danger. A 9-size type scale is noisy. Shadows are cool navy | 5/10 |
| Docs and QA | Several decisions contradict each other across docs (Playfair vs Fraunces, cyan vs terracotta, 100 vs 150 ms). No visual regression tests | 5/10 |

**Priority actions.**
1. One token source for app and landing.
2. A calmer, ownable colour direction with a single signature motif.
3. Brand assets: icon, splash, wordmark.

## 2. Principles (from the evidence, ranked)

1. **Calm comes from low chroma, not from a "calm hue".**
   - Surfaces: OKLCH C ≤ 0.02.
   - Accents: C 0.06–0.12.
   - Anything above C 0.15 is only for small, rare signals.
   - Evidence: strong (Valdez & Mehrabian 1994; Wilms & Oberfeld 2018).
2. **One signature accent; everything else neutral.** The accent appears only at "in sync" moments: the match, a Sync Signal, alignment. Feeld's "auras" work the same way and are the category's design-award benchmark.
3. **Red means danger, never desire.**
   - The red-and-attraction effect did not replicate (2018 meta-analysis; nine-site replication).
   - Saturated red is reserved for destructive and safety states, always with an icon and text.
   - No red notification badges.
4. **Soft contrast that still passes.**
   - Never pure `#000`/`#FFF` pairs.
   - Body text reaches 13–15:1.
   - WCAG 2.2 AA is the hard gate. APCA Lc ≥ 75 is a second check only.
5. **Dark mode is a warm near-black, with lighter elevation.**
   - Pure black only in the photo viewer.
   - Accents get lighter and lower in chroma in dark mode.
6. **Finite by design.** Today's set has an end. No infinite stack, no countdown pressure. (Dutch evidence: endless choice builds a "rejection mind-set", Pronk & Denissen 2020.)
7. **Rejection is silent; closure is kind.** No haptics, red or sound on negative events.
8. **Motion decelerates and settles.**
   - Durations 100 / 160 / 240 / 320 ms, decelerating, no bounce.
   - One 480–600 ms "sync moment" for a mutual match.
   - Ambient loops of 4 s or longer.
   - Reduce Motion gives cross-fades, not instant cuts.
9. **Soft geometry, used consistently.**
   - Radii 8 / 16 / 24 / full.
   - Curves are preferred but only moderately (g ≈ 0.39), so not everything is pill-shaped.
10. **Restraint is the premium signal.**
    - One primary action per screen.
    - 6 type sizes.
    - Photography carries the emotion.
    - Grain, glass and gradients stay subtle and never sit behind body text.
11. **Never colour alone.** Icon + label + colour. Colour-blind-safe pairs (blue/orange-type, never red/green for like/pass).
12. **Own one thing.** A stock serif no longer sets anyone apart: Tinder (2026) and Hinge campaigns both use serif headlines. BeSync owns the **sync wave**.

## 3. Colour: themes

**Owner decision, 2026-12-02: multiple themes.**
- **Free for everyone:** Theme A "Dusk Clay", in light and dark, plus "follow system". It is the default theme and the brand's face: logo, landing page and store screenshots.
- **Premium:** Theme B "Sage at Dusk" and theme C "Nocturne Plum", each in light and dark. More themes can follow, and each new theme must pass the gate in `docs/design/tokens-audit/`.
- **Free regardless of theme:**
  - Dark mode and high contrast stay free, because they are accessibility features.
  - When Premium ends, the user returns gently to theme A with a short note. Nothing about it should feel like a penalty.
- **Same in every theme:** the sync wave, the typeface, layout, motion, haptics, and what each role means. Danger, verified and the Premium lock look and mean the same everywhere.

The three palettes below are the first proposal. The final values come from the professional colour audit in `docs/design/tokens-audit/report.md`.

All values are OKLCH as the source, then converted to sRGB hex. Contrast was computed with `scratchpad/palette.mjs` and is listed below; every text and button pair passes WCAG 2.2 AA in both modes.

### Direction A: "Dusk Clay" (evolution, lowest risk)
The terracotta identity is kept but calmed (C 0.17 → 0.115). Warm linen and warm charcoal.

| Role | Light | Dark |
|---|---|---|
| ground | `#FAF6F1` | `#14110E` |
| surface | `#FFFDFA` | `#201B17` |
| line (decorative) | `#E3DDD5` | `#352F2B` |
| ink / soft / muted | `#27201B` / `#544B45` / `#756D67` | `#EBE7E2` / `#C2BDB7` / `#97918A` |
| primary (one action) | `#A9573D` | `#DA8F72` |
| primarySoft | `#FAE2D8` | `#3F271E` |
| accent (sync moments) | `#C69D63` honey | `#D9B982` |
| trust (verified) | `#397059` | `#84BCA3` |
| danger | `#B6322D` | `#EB827B` |

Contrast, light / dark:
- ink on ground: 14.9 / 15.3
- muted on ground: 4.71 / 6.03
- text on primary: 5.02 / 7.30

### Direction B: "Tidal Sage" (recommended)
A deep sage-teal does the work (trust, calm, nature restoration). A soft **apricot** is kept for the sync moments only. Ground is warm linen; dark mode is a deep sea-green black.

| Role | Light | Dark |
|---|---|---|
| ground | `#F8F6EE` | `#0C1313` |
| surface | `#FEFDFA` | `#151E1E` |
| line (decorative) | `#DDDFD7` | `#283333` |
| ink / soft / muted | `#172425` / `#425050` / `#657271` | `#E9E8E2` / `#BFBEB5` / `#929389` |
| primary (one action) | `#297163` | `#7ABAA8` |
| primarySoft | `#D8EEE5` | `#19342E` |
| accent (sync moments) | `#DEA279` apricot | `#E5B28A` |
| trust | same as primary (verified uses icon + label) | same |
| danger | `#B6322D` | `#EB827B` |

Contrast, light / dark:
- ink on ground: 14.75 / 15.30
- muted on ground: 4.62 / 6.04
- text on primary: 5.68 / 8.42

### Direction C: "Nocturne Plum" (intimate, evening)
A muted mulberry primary, a dawn-peach accent, pearl ground, and a plum-black dark mode.

| Role | Light | Dark |
|---|---|---|
| ground | `#FAF5F8` | `#141015` |
| surface | `#FFFDFE` | `#1F1A20` |
| line | `#E3DBE0` | `#342E35` |
| ink / soft / muted | `#261F28` / `#524A54` / `#736B75` | `#ECE6E9` / `#C3BBC0` / `#988F95` |
| primary | `#7E4566` | `#D097B6` |
| primarySoft | `#F5E2EC` | `#3C2632` |
| accent | `#E2A989` peach | `#E2B293` |
| trust | `#397059` | `#84BCA3` |
| danger | `#B6322D` | `#EB827B` |

Contrast, light / dark:
- ink on ground: 14.9 / 15.3
- muted on ground: 4.76 / 6.01
- text on primary: 7.08 / 7.88

### Why B is recommended
- **It owns an empty space.** Tinder is red/pink, Bumble yellow, Hinge black/white, Badoo purple, Feeld auras and Muzz pink. No major dating app is sage.
- **It fits the evidence.** Low-chroma blue-greens score lowest on arousal and highest on calm and trust. The red-for-romance cue is not supported.
- **It keeps warmth.** The apricot accent and linen ground carry it, so the app does not read as clinical.
- **It separates danger.** Danger red is a separate, rarely seen colour, so it reads clearly as danger.
- **Risk:** it means a visible rebrand of the app. A is the safe evolution if the owner prefers continuity.

**Control rule (any direction).** Interactive borders such as inputs, chip outlines and switch tracks use a `control` token at ≥ 3:1 against their background. The decorative `line` (≈ 1.25:1) is only for dividers.

**Ramps.** Each hue gets a 12-step ramp (Radix-style):
- steps 1–2 for backgrounds;
- steps 3–5 for interactive fills;
- steps 6–8 for borders;
- steps 9–10 for solid fills;
- steps 11–12 for text.

Text and border steps are chosen by contrast target (Leonardo-style). This replaces hand-picked hexes.

## 4. Typography
- **Display: Fraunces as a variable font** with the `SOFT` axis at 50–100 and optical sizing (`opsz`). The rounded "soft" Fraunces is rarely used and directly expresses calm. Expo 58 / RN 0.88 is the first version with variable-font axes on iOS and Android (`fontVariationSettings`). The static files stay as a fallback.
- **Text: Inter, variable**, with `opsz`.
- **Scale: 6 sizes**, down from 9.

| Role | Size / line height | Font |
|---|---|---|
| display | 34/40 | Fraunces SOFT 100, weight 560 |
| title | 24/30 | Fraunces SOFT 100, weight 520 (also prompts) |
| headline | 17/24 | Inter, weight 600 |
| body | 16/24 | Inter, weight 400 |
| label | 13/18 | Inter, weight 600, +0.2 tracking |
| caption | 12/16 | Inter, weight 400 |

- Turkish-aware casing: use `toLocaleUpperCase(locale)`, never `textTransform: 'uppercase'` (İ/ı).
- The landing page drops Playfair and uses the same two families, self-hosted rather than loaded from the Google CDN.

## 5. Space, shape, depth
- **Spacing:** 4-pt base: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- **Layout:**
  - Screen gutter 20 on mobile, 24 on large phones.
  - Sections 32–48 apart.
- **Radii:** 8 (inputs, small), 16 (cards), 24 (sheets, hero media), full (buttons, chips).
- **Elevation:** warm shadows tinted from `ink`, never navy.
  - Three levels: card, float, sheet.
  - In dark mode elevation is shown as a lighter surface, not a shadow.
- **Materials:**
  - `expo-blur` for floating bars and sheets.
  - On iOS 26+, `expo-glass-effect` is an extra layer on top.
  - Reduce Transparency falls back to a solid surface.
  - Glass never sits behind body text.

## 6. Motion and haptics
| Token | Value | Use |
|---|---|---|
| instant | 100 ms | press feedback |
| quick | 160 ms | chips, toggles |
| base | 240 ms | small transitions, step change |
| calm | 320 ms | sheets, screens |
| moment | 560 ms | mutual match "sync" only |
| ambient | ≥ 4 s loop | the sync wave on empty states and loading |
| easing | decelerate cubic-bezier(0.2, 0, 0, 1), exit (0.4, 0, 1, 1) | no overshoot |
| springs | damping 20–24, no second bounce | sheets, cards |

- **Reduce Motion:** 160 ms cross-fades. The ambient wave is static.
- **Haptics (unchanged map):** selection, toggle, light impact (like, send), success (match), error (destructive confirm only). Never on scroll, pass or rejection.

## 7. Signature: the sync wave
Two soft sine strokes that drift into phase. This is BeSync's single owned motif. `illustrations/wave.ts` already contains its seed.

**Where it appears:**
- the logo and app icon (two waves meeting in one crest);
- the loading indicator, which replaces spinners;
- empty states;
- the "You two" alignment card;
- the mutual-match moment (the waves lock into phase over 560 ms, with a success haptic);
- the landing hero, as a slow ambient loop.

**Never** decorative filler elsewhere. Built as SVG + Reanimated now, and in Rive after the move to dev builds.

## 8. Brand assets (missing today)
- **App icon:** the sync-wave mark on the ground colour, with a dark variant. iOS 26 icon layers (light, dark, tinted).
- **Splash:** ground colour background (no `#FFFFFF`), with a dark splash too.
- **Android adaptive icon:** same mark, ground background.
- **Notification colour:** primary, replacing indigo `#6366F1`.
- **Wordmark:** "BeSync" in Fraunces SOFT, with custom kerning on "Sy".
- Commissioning a custom wordmark/icon from a designer later is recommended (lesson from Feeld, Tinder).
- **Trademark:** clear "BeSync" and the mark in the Benelux/EU early. Muzz was forced to rename after Match Group's trademark case.

## 9. Tooling (decided, from the tooling research)
| Layer | Choice | Why |
|---|---|---|
| Token source | `packages/design-tokens/`, W3C DTCG 2025.10 JSON, colours in OKLCH, one Resolver for light/dark | The standard has been stable since 2025-10-28. One source for app and web |
| Build | Terrazzo CLI (pinned) → `tokens.generated.ts` (RN, hex) + `tokens.generated.css` (web variables). Style Dictionary v5 is the fallback, using the same JSON | Built-in `a11y/min-contrast` and `min-font-size` checks |
| Colour tooling | culori conversion, Radix-style 12-step ramps, Leonardo-style contrast targets; CI gate WCAG 2.2 AA, APCA shown as advisory | Evidence and standards |
| RN components | Keep our own components behind `design/theme.ts`; no UI kit. Re-evaluate Unistyles 3 after dev builds | Expo Go must keep working for the owner |
| Motion | Reanimated 4 (CSS transitions for state, shared values for gestures). Skip Moti (still on Reanimated 3). Skia for at most one ambient shader per screen | Fits Expo Go |
| Later (dev build) | Rive (sync wave, match moment), dotLottie, shared element transitions (Reanimated 4.8+) | Not available in Expo Go |
| Docs and QA | Storybook RN v10 (on-device + web), Playwright screenshots of Storybook-web and the landing, Maestro `assertScreenshot`, a token value-match test | Visual regression |
| Landing | Keep Vite + React 19 + CSS modules on the generated CSS variables. Add build-time pre-rendering for SEO. Motion + CSS View Transitions. Astro only if content grows | Least rework |

**Competitor stacks (context):**
- Tinder: Obsidian (Figma + Tokens Studio + Style Dictionary → Swift/Kotlin/TS; 100+ Zeroheight pages); native apps.
- Hinge, Bumble and Muzz: native.
- Breeze (NL): Flutter.
- Badoo: Cosmos, a multi-platform system that fed Bumble's.
- The stack does not differentiate: a cross-platform app wins with motion quality and one owned idea.

## 10. Rollout (never breaks the app; each step is a ledger task)
1. **T-237 Token source, no visual change.** Add `packages/design-tokens` (DTCG JSON) and Terrazzo. The generated TS must equal today's values exactly (value-match test). Old names stay as re-exports. The landing gets the same generated CSS variables behind aliases.
2. **T-238 Brand assets.** Sync-wave mark, icon light/dark/tinted, splash light/dark, adaptive icon, notification colour, wordmark. `ErrorBoundary` moves onto tokens.
3. **T-239 Colour and type 2.0 in the app.** The chosen direction, 6-size scale, variable Fraunces SOFT, warm elevation, `control` token. Switched screen by screen with before/after screenshots at 390×844 in light and dark. The contrast gate becomes blocking.
4. **T-240 Motion and sync wave.** Motion tokens, the wave loader, empty states, the match moment, Reduce Motion cross-fades, haptic audit.
5. **T-241 Landing on Design System 2.0.** Rebuild the landing on the shared tokens and fonts. Remove cyan/violet/Playfair. Hero with the ambient wave. Pre-rendering, Lighthouse ≥ 95, NL/EN/TR.
6. **T-242 Storybook and visual regression.** Storybook RN v10 and web, Playwright and Maestro screenshot baselines in CI.

T-237 and T-238 can start before the colour decision. T-239 onwards waits for the owner's choice of A, B or C.

## 11. Open questions for the owner
1. Colour direction: A (Dusk Clay), **B (Tidal Sage, recommended)** or C (Nocturne Plum)?
2. Commission a designer for the final wordmark and icon later, or is our sync-wave mark enough for the beta?
3. Landing languages: NL + EN + TR?
