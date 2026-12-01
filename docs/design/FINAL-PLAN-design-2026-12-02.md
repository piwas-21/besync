# BeSync design: final plan (2026-12-02)

**What the owner asked for (2026-12-02):** a design language for BeSync, built from scratch on the experience of the best apps on the market. It should make people feel deeply at ease and want to stay. It should be easy to use, trustworthy and calming, and balanced and original enough that people talk about it. It does not have to resemble competitors.

**What this plan brings together.** Every claim is sourced in these documents:
- [`design-system-2.0.md`](design-system-2.0.md): audit, tokens, colour directions, tooling, rollout.
- [`research/iconic-comfort-design-2026-12-02.md`](research/iconic-comfort-design-2026-12-02.md): what makes design iconic and comforting; 10 concept seeds.
- [`research/breeze-analysis-2026-12-02.md`](research/breeze-analysis-2026-12-02.md): Breeze site and app, borrowable details.
- [`research/competitor-design-systems-2026-12-02.md`](research/competitor-design-systems-2026-12-02.md): Hinge, Bumble, Breeze, Tinder, Badoo, Muzz, Feeld.
- [`research/calm-design-evidence-2026-12-02.md`](research/calm-design-evidence-2026-12-02.md): colour, motion and dating psychology.
- [`research/design-system-tooling-2026-12-02.md`](research/design-system-tooling-2026-12-02.md): tools for Expo 58 + Vite.
- [`research/competitor-gap-analysis-2026-12-01.md`](research/competitor-gap-analysis-2026-12-01.md): Bumble screens and feature gaps.

## 1. The philosophy: "In Phase"

**One sentence:** *No endless swiping. A few people, at your pace, in sync.*

**The idea we own.**
- Two rhythms drift and then fall into step. That is what "Be Sync" means, and it is real science with a Dutch story: in a Leiden blind-date study (Prochazkova et al. 2022, *Nature Human Behaviour*, partly run at Lowlands), attraction was predicted by synchrony between two people, not by smiles or eye contact.
- We use it as a **metaphor only**, never as biometric matching.

**Why it can be talked about.** Iconic products share four things, and most dating apps have none of them:
1. One ownable idea expressed everywhere: Airbnb's Bélo, Headspace's breathing dot, Monzo's coral.
2. A designed peak and a designed ending (the peak-end rule).
3. A point of view against the category: Hinge's "designed to be deleted", Breeze.
4. A tone of voice that is kind and plain, never guilt-tripping.

Every competitor is built on the swipe stack, the infinite feed and the paywalled "who liked you". BeSync is built on rhythm, restraint and kindness.

## 2. The seven pillars

| # | Pillar | What the user feels | How it shows up |
|---|---|---|---|
| 1 | **Phase Lock**: one visual idea | "This is BeSync" at a glance | The sync wave in the logo and icon, the loader (no spinners), empty states, the "You two" card, and the match moment where the waves lock into phase |
| 2 | **Dusk light**: one palette mood | Calm, warm, evening | Direction B renamed **"Sage at Dusk"**. Low-chroma sage carries calm and trust. Apricot dusk-glow appears only at sync moments. Warm linen by day, deep sea-black at night. Red only for danger |
| 3 | **Rhythm, not a feed** | Relief: there is an end | Today's small set with a clear "You're done for today". Nothing infinite. Optional later: the weekly **Sunday Letter** recap (owner decision) |
| 4 | **Designed peaks** | Moments people remember and tell | **Match lock**: the waves lock over 560 ms, with a "two taps, one beat" haptic (two pulses becoming one), used only for a mutual match and a confirmed date. The first date is the bigger peak: the date planner and check-in |
| 5 | **Kind endings** | Safe to say no, nobody is ghosted | Silent pass, Close kindly, and a one-way thank-you note after a chat or date with a private "was this person respectful?" check (Breeze pattern). No red, sound or haptic on any negative event |
| 6 | **Visible trust** | "They are honest with me" | The consequence shown *before* every confirm (unmatch, pause, leave). "Stop any time" next to every Premium button. A date safety code for a friend. A plain "How recommendations work" page with its update date. Likes are free and unblurred |
| 7 | **Voice: kind, plain, native Dutch** | Respected, not managed | Written in Dutch, not translated ("gasten", not "klanten"). No guilt copy, no streaks, no fake urgency. Coaching labels your answer and never writes it for you |

**What we will never do.** Each item has evidence or regulation behind it; the EU Digital Fairness Act proposal of 2026-11-11 covers several of them.
- Streaks, or broken-streak guilt (Silverman & Barasch 2023).
- Variable-ratio rewards or an infinite stack.
- Red notification badges.
- Countdown pressure or false scarcity.
- Confirmshaming.
- Paywalled "who liked you".
- Blurred grids.
- Unsourced stats.

## 3. The visual language (decided, pending the owner's colour choice)

- **Colour.** Recommended: Direction B, "Sage at Dusk" (`design-system-2.0.md` §3).
  - primary `#297163` / dark `#7ABAA8`
  - apricot sync accent `#DEA279` / `#E5B28A`
  - linen ground `#F8F6EE`, sea-black dark `#0C1313`
  - danger `#B6322D` only for danger
  - All pairs pass WCAG 2.2 AA.
  - Text hierarchy uses one ink colour at set opacities instead of many greys (Breeze pattern), built as tokens.
- **Type.** Fraunces as a variable font with the SOFT axis at 100: rounded and calm by shape, and rarely used. Inter for text. 6 sizes.
- **Shape.** Radii 8 / 16 / 24 / full. Warm shadows; in dark mode, elevation is a lighter surface.
- **Motion.**
  - Durations 100 / 160 / 240 / 320 ms, decelerating, no bounce.
  - 560 ms only for match lock.
  - Ambient loops of 4 s or longer.
  - Reduce Motion gives cross-fades.
  - The calm opposite of Breeze's bouncy buttons.
- **Haptics.** The existing map, plus the "two taps, one beat" signature for the two peaks. Nothing on scroll or on rejection.
- **Brand assets.**
  - Sync-wave mark, icon (light / dark / tinted).
  - Splash screens on linen and sea-black (no white).
  - Notification colour from the tokens.
  - A Fraunces SOFT wordmark.
  - A designer can refine the mark later; trademark clearance in Benelux/EU early.
- **One source.** W3C design tokens (OKLCH) are built by Terrazzo into TypeScript for the app and CSS variables for the landing page. The contrast check runs in CI.

## 4. What we borrow and what we refuse

| From | Borrow (pattern only) | Refuse |
|---|---|---|
| Hinge | Point of view, Your Turn Limits, Match Note, We Met, prompt feedback without writing for you | Its black-and-white look |
| Feeld | Colour only at emotional moments; one owned custom asset | Its identity, typeface, auras |
| Breeze | Stop-any-time beside every ask; consequence before confirm; a one-way thank-you note; a safety code; "how recommendations work"; ink-opacity hierarchy; a header that hides on scroll; native Dutch copy | No-chat booking, penalties and token money (2.3★ on Trustpilot), bouncy buttons, its palette and fonts |
| Tinder | Obsidian-style two-level tokens from one source | The swipe stack, paid height filter |
| Bumble | Basic/Advanced filters, identity detail sheet | Paywalled likes, upsells in empty states |
| Headspace / Finch / Oura | A breathing motif, pause without punishment, calm data | Mascots, gamification |
| Duolingo | — | Streak pressure (the warning case) |

## 5. Roadmap (starts after the move to the GitHub organisation)

Each step is a ledger task in its own session: review, checks, visual QA at 390×844 light and dark, merge, CI green, and Turkish Expo Go test steps for the owner.

**Phase 0: before the closed beta, no design decision needed**
- T-229 Show me / gender preference (P0, already planned).
- T-236 visual defect sweep (P0).
- T-237 token single source (no visual change).

**Phase 1: identity (after the owner picks the colour direction)**
- T-238 brand assets: sync-wave mark, icon, splash, wordmark.
- T-239 colour and type 2.0 in the app, screen by screen with before/after.
- T-241 landing page rebuilt on the same tokens. "In Phase" story, ambient wave hero, Leiden-study line, NL/EN/TR, Lighthouse ≥ 95.

**Phase 2: feel**
- T-240 motion, the sync wave, the match-lock peak, the "two taps, one beat" haptic.
- The product gaps rebuilt in the new design:
  - T-232 first message
  - T-233 chat safety sheet, with the safety code from T-244
  - T-234 likes
  - T-235 profile end

**Phase 3: trust and proof**
- T-243 kind endings: a one-way thank-you note and a private respectful check, feeding reputation.
- T-244 date safety code, and a safety page split into before / during / after.
- T-245 a "How recommendations work" page (app and landing).
- T-242 Storybook and visual regression.
- A user test of the match-lock moment and the palette with 5–8 Dutch and Dutch-Turkish users.

**Then:** T-230 identity v2 and T-231 intentions v2. Later, if the owner wants it, the weekly Sunday Letter.

## 6. Decisions for the owner
1. **Philosophy:** approve "In Phase" and its one sentence?
2. **Colour:** B "Sage at Dusk" (recommended), A "Dusk Clay" (safe evolution) or C "Nocturne Plum"?
3. **Canvas:** may the boards be added to the existing design canvas as a "Design System 2.0" page, or should we open a new canvas?
4. **Landing page languages:** NL + EN + TR?
5. **Rhythm:** keep today's daily set, and decide on the Sunday Letter later?
