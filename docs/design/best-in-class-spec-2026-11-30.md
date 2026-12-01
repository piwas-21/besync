# BeSync best-in-class design spec — 2026-11-30

Trigger: the owner wants BeSync to be the best dating app in design, features and promise, not on par. The first phone check of wave 1 (filters) still showed the wrong icon metaphors, low-contrast toggles, a repeated "Add this filter" line on every row, a duplicate "looking for", and a loose layout.

Method: four web research passes on Hinge, Bumble, Tinder, Breeze, Badoo, Muzz, Feeld, Raya, The League, Happn and OkCupid. The passes covered filters, discovery, profile and onboarding, and the visual system and controls. Sources are linked inline. Points the researchers could not confirm in a source are not used as facts here.

Related: `research/bumble-gap-analysis-2026-11-30.md`, `research/ux-bug-audit-2026-11-30.md` (principles 1–10 stay in force).

## 0. What makes an app feel premium

The bar comes from Hinge and Raya.
- **Hinge:** a restrained palette, so the photos carry the colour. An editorial serif, used sparingly. Generous whitespace, small line icons, almost no decoration ([Hinge brand](https://hinge.co/brand-resources), [It's Nice That](https://www.itsnicethat.com/news/hinge-rebrand-less-addictive-graphic-design-100419)).
- **Raya:** media first, with almost no chrome.

For BeSync this means:
- Fraunces only for names and section titles.
- Terracotta only for the single primary action and key states.
- One or two glass levels at most.
- One duotone illustration style.

## 1. Visual system (T-215 icons, T-216 controls)

- **Icons: Phosphor** (`phosphor-react-native`, MIT, react-native-svg only, so it works in Expo Go).
  - It is the only free set with matched `regular`, `fill` and `duotone` weights:
    - `regular` for unselected items.
    - `fill` for selected chips and the active tab.
    - `duotone` (terracotta at 20 %) for empty states.
  - Import per file through one `src/design/icons.ts` map, because Metro does not tree-shake barrels reliably.
  - Feather is removed.
  - Attribute map:

    | Attribute | Icon |
    |-----------|------|
    | Height | `RulerIcon` |
    | Drinking | `WineIcon` |
    | Smoking | `CigaretteIcon` |
    | Cannabis | custom `CannabisIcon` drawn on the Phosphor 256 grid |
    | Kids | `BabyIcon` |
    | Family plans | `BabyCarriageIcon` |
    | Religion | `HandsPrayingIcon` |
    | Politics | `BankIcon` |
    | Education | `GraduationCapIcon` |
    | Exercise | `BarbellIcon` |
    | Star sign | `MoonStarsIcon` |
    | Languages | `TranslateIcon` |
    | Location | `MapPinIcon` |
    | Intention | `HeartIcon` |
    | Verified | `SealCheckIcon` |
    | Safety | `ShieldCheckIcon` |
    | Work | `BriefcaseIcon` |
    | Gender | `GenderIntersexIcon`, only where needed |
    | Values | `SparkleIcon` |
    | Causes | `HandHeartIcon` |

    Every icon must mean its attribute literally.
- **Switch.**
  - The off track meets 3:1 against its surface (WCAG 1.4.11, [W3C](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)): a mid taupe track or a 3:1 border.
  - White knob with a soft shadow, terracotta on-track.
  - 51×31 track with a 44 pt hit area, `accessibilityRole="switch"`, `checked` state, a spring of about 200 ms and a selection haptic.
- **Vault and dark mode.** The Vault switch keeps its own seal palette (cream knob, gold on-track). In dark mode the selected chip or segment uses dark text on terracotta (5.93:1), because white would only reach 2.98:1.
- **Chips.**
  - Unselected: 3:1 outline with the `regular` icon.
  - Selected: terracotta fill, white text, `fill` icon and a check, so colour is never the only signal (WCAG 1.4.1).
  - At least 32 pt high with a 44 pt hit area.
- **Segmented control.** A sliding filled thumb, equal-width segments, 4.5:1 text.
- **Range slider.**
  - The live value sits above the track as a heading ("25–34", "Up to 40 km"), because Baymard found more than half of users misread dual sliders without visible values ([Baymard](https://baymard.com/blog/slider-interfaces)).
  - Caps: age 18–80+, distance 1–100+ km. Height uses cm or ft/in by device locale, with a switch.
  - 28 pt thumbs with a 48 pt hit area, the active track in terracotta, the inactive track at 3:1.
  - Step haptic (`Segment_Tick` on Android, selection on iOS).
  - The fill always starts at the lower bound (fixes the wave 1 gap on distance).
- **Sheet.**
  - A 36×5 handle.
  - The backdrop closes the sheet.
  - Bottom safe area (done).
  - Keyboard-aware on Android edge-to-edge.
- **Haptics map** (expo-haptics; `performAndroidHapticsAsync` on Android):
  - Selection: chip, segment and tab changes.
  - Toggle: on and off.
  - Light impact: like and send.
  - Success: match.
  - Error: destructive confirm.
  - Slider: step tick.
  - Never on scroll.
- **Motion.**
  - About 100 ms for feedback, 200–300 ms for small transitions, 350–500 ms for sheets and screens.
  - Springs (damping 18–22) for interactive motion.
  - Under Reduce Motion, cross-fade instead of sliding.
  - Skeletons match the layout and only show after about 300 ms.
- **Design QA gate.** Before any screen is merged, a reviewer applies the 30-point checklist in section 7 to the screen's code and, where possible, to an owner screenshot.

## 2. Filters (T-217)

Research: [Hinge how we connect](https://hinge.co/how-we-connect-daters), [Bumble filters](https://bumble.com/the-buzz/how-to-use-filters-on-bumble), [Breeze recommender](https://breeze.social/recommender-explanation), [NN/g applying filters](https://www.nngroup.com/articles/applying-filters/), [Baymard apply button](https://baymard.com/guidelines/1125-apply-buttons-in-mobile-filtering-interfaces).

- **Structure.** Two sections on one screen. No tabs, so nothing hides behind a segment.
  - **Basics** are always applied: who you want to meet, age and distance.
  - **Preferences** are soft by default: intention, family plans, kids, height, languages, education, exercise, drinking, smoking, cannabis, star sign and verified only.
  - Religion and politics are added later, only against values the other person chose to show (decision T-208).
- **Rows.**
  - Each row has a noun label with its icon, and the value or "Open to all" in muted text on the right.
  - Tapping a row opens a focused sheet: a question heading such as "Do they smoke?", chips, and a Dealbreaker switch.
  - A set row shows a summary ("Never, Sometimes") and an × to clear it.
  - No more "Add this filter" on every row.
- **Dealbreaker.**
  - Any preference can become a dealbreaker, with at most 3 so the pool does not collapse (Breeze allows 1).
  - The sheet explains it in one line: "Only show people who match. They won't see you either if you don't match theirs."
  - This is Hinge's mutual model, which Hinge never explains to its users.
  - Non-dealbreakers rank matches first and never exclude anyone (T-208 flexible).
- **"Show others if I run out."** One global switch for Basics (Bumble's wording, the clearest of all the apps). It replaces the per-slider "outside this range" toggles.
- **Fairness rule.** A preference filter is offered only if the person answered that field on their own profile (Bumble). Otherwise the row says "Add yours first" and links to the editor. Basics are always available.
- **Feedback.**
  - A sticky "Show 23 people" button with an approximate, debounced count from a new count endpoint. No major app does this; it is Baymard's recommended pattern.
  - At zero or few results, inline advice names the strictest dealbreaker: "Turning off Height adds about 120 people."
  - Reset sits in the header and asks for confirmation.
  - Overrides are saved on the server so they follow the account (today they live on the device).
- **Free.** Every filter stays free. Paid filters are the top complaint in reviews.
- **Duplicate.** Intention ("What are they looking for?") and the profile "looking for" list are merged in the UI under "Looking for". The intention row uses the six intention options. The `lookingFor` qualities list moves under the Values row ("Qualities they value").

## 3. Discover card (T-218)

Research: [Hinge 2025 product](https://hinge.co/newsroom/hinge-2025-product-evolution), [Tinder 2026 redesign](https://techcrunch.com/?p=3101549), [Bumble 72 h](https://techcrunch.com/2026/08/11/bumble-ditches-its-rule-that-kept-men-from-making-the-first-move/), [Hinge Your Turn Limits](https://hinge.co/press/your-turn-limits).

- **Hero.** Full-bleed with a 24 radius at the bottom, about 68–70 % of the screen height. Name and age in Fraunces, plus the verified badge, on a bottom gradient scrim (4.5:1). The intention badge sits under the name. A small ⋯ (T-207) stays top-right.
- **Vitals row.** One horizontally scrolling row right under the hero, led by kids and family plans (the intention already sits on the hero badge), then height, city and distance, languages, education and exercise. It uses the Phosphor regular icons. This replaces the two stacked chip groups and keeps the facts in one glance (Hinge pattern).
- **Order.** "You both…" strip, then photo, prompt, photo, prompt, then Lifestyle, Values and Causes cards, then more photos, then Report/Block (T-207). City and distance live only in the vitals row; there is no end-of-profile location card. Each item is a rounded card on a warm surface.
- **Item like.**
  - The heart on a photo or prompt opens a bottom sheet with that item enlarged.
  - The sheet has an optional comment (300 chars) with one suggested opener built on the device from the item, and a "Send like" button. A Sync Signal toggle lives inside the sheet.
  - The comment and the item become the first message of the match. Prompt likes lead to more dates than photo likes (Hinge, +47 %).
- **Action bar.** Keep T-196: Not for me, Like, Sync Signal. Add a light haptic on like and a spring transition to the next profile. Prefetch the next two profiles, with blurhash placeholders.
- **Match moment.** A calm full-screen card with both first photos, the liked item and its comment, and "Say hi" or "Keep looking". Success haptic. No confetti under Reduce Motion.
- **Ends.** "All caught up" shows when new people arrive: "New people at midnight" when the daily reset is at local midnight, otherwise "New people at 9:00", with no upsell.

## 4. Profile editor and onboarding (T-219, T-220)

Research: [Hinge edit profile](https://help.hinge.co/hc/en-us/articles/360011053094-How-do-I-edit-my-profile), [Hinge Prompt Feedback](https://hinge.co/newsroom/about-prompt-feedback), [Bumble 2026 profile guidance](https://ir.bumble.com/news/news-details/2026/Bumble-Announces-Two-New-Features-For-Confidence-and-Clarity-in-Dating-2026-36eaJ_omGR/default.aspx), [NN/g permissions](https://www.nngroup.com/videos/app-permission-requests/).

- **Visibility per field.**
  - Each fact row in the editor has a "Show on profile" switch (Hinge).
  - Religion, politics and cannabis start hidden until the person turns them on.
  - A hidden field is never used in other people's filters, dealbreakers, counts or ranking (owner-safe default; there is no "Use for matching" opt-in). A strict filter on it excludes the person, a flexible filter counts a miss, the Vault smoking path treats it as unset.
- **Inputs.**
  - Height: a wheel picker with a cm/ft switch.
  - Hometown and current city: search with suggestions.
  - Languages: a searchable multi-select.
  - Every sensitive field has a "Prefer not to say" option.
- **Coaching.**
  - A checklist of concrete next steps ("Add a 4th photo", "Answer a 3rd prompt") with category cards; this absorbs T-209.
  - An opt-in, private prompt feedback button: heuristic tips that never rewrite the text.
  - At most one nudge per session, never blocking.
- **Saving.** Per field on sheet close (T-204), with a subtle "Saved" toast and rollback on error.
- **Onboarding.**
  - A required core of 8–10 screens with a progress bar segmented by section, under 7 minutes:
    1. Name, birthdate and gender.
    2. Intention.
    3. At least 3 photos.
    4. 3 prompts from a starter list.
    5. Height, city and family plans.
    6. Selfie check (skippable, badge-gated).
  - Everything else is "complete later".
  - Location is asked on its own step with a benefit line. Notifications are asked after the first like or match.
  - Progress survives an app kill.
  - The person sees their own card before Discover opens.
  - This absorbs T-201.

## 5. Likes, safety, ethics (owner decisions)

- **Likes you.** Hinge lets free users see likes one at a time, unblurred, with the comment. BeSync today shows a free count and a Premium list (decision T-119). Changing this is a business decision for the owner. Recommendation: adopt the one-at-a-time free view; never a blurred grid.
- **Safety wording.** Use "Confidential", "They won't be notified" and "You won't see each other again". Show an "Are you sure?" check before sending a like comment that may be offensive (BeSync has the kindness nudge in chat; extend it to like comments).
- **Never:**
  - paid undo
  - a blurred likes grid
  - countdown pressure
  - mid-deck upsells
  - likes from inactive accounts
  - unexplained limits

## 6. Task plan (wave 2)

| Task | Scope | Depends on |
|------|-------|------------|
| T-215 | Icon system: Phosphor via `src/design/icons.ts`, Feather removed everywhere, tab bar fill/regular, custom Cannabis glyph | — |
| T-216 | Controls: Switch (3:1), Chip (fill + check), Segmented (sliding thumb), RangeSlider (value heading, caps, units, haptic ticks, fill fix), Sheet handle and keyboard, haptics map helper | — |
| T-217 | Filters v3 (section 2) incl. server: dealbreakers (≤3, mutual), run-out switch, fairness rule, count endpoint + advice, server-saved overrides, cannabis, 80+/100+ caps | T-215, T-216 |
| T-218 | Discover card v3 (section 3) incl. item-like sheet, first message from the like, match moment, prefetch/blurhash | T-215, T-216 |
| T-219 | Editor v3 (section 4): per-field visibility, height wheel, searchable languages and cities, coaching checklist, prompt feedback | T-215, T-216 |
| T-220 | Onboarding v2 (section 4) | T-219 |
| T-221 | Likes one at a time (section 5), only if the owner agrees | owner |

T-209 is absorbed into T-219, and T-201 into T-220.

## 7. Premium polish checklist (design QA gate)

1. One icon family, one stroke weight, sizes 16/20/24.
2. Every icon means its attribute literally.
3. Selected = fill icon + colour + shape, never colour alone.
4. Switch tracks, chip outlines and input borders reach 3:1.
5. Body text reaches 4.5:1, including over photos and glass (scrim).
6. At most two typefaces; Fraunces only for names and titles.
7. A type scale of 5–6 sizes, consistent line heights, no orphans.
8. Spacing on a 4/8 grid, with 16–20 pt gutters on both sides.
9. Radii come from 8/16/24/full, and nested radii are concentric.
10. Terracotta only for the single primary action and key states.
11. At most two glass layers, each with a hairline border.
12. Soft, warm shadows with one light direction.
13. Every target is at least 44×44 pt.
14. Safe areas: nothing sits under the notch, the status bar or the gesture bar.
15. Photos keep their aspect, crop to faces and share consistent radii.
16. Empty states: illustration, one sentence, one CTA, no upsell.
17. Errors appear inline in plain language.
18. Loading uses skeletons that match the layout.
19. Locale units (cm/ft, km/mi), never truncated.
20. Text aligns; nothing is centred by accident.
21. Long names, NL/TR/DE text and 200 % font scale do not break the layout.
22. Dark mode designed on its own terms: no pure black, raised surfaces lighter.
23. The status bar reads clearly against the header.
24. Badges align to the icon's optical centre.
25. Disabled never looks selected.
26. One easing family; screen transitions take 400 ms or less.
27. Haptics follow the map, with no double fire.
28. Warm, sincere copy, no exclamation marks in system text, sentence case.
29. Verified and safety badges are identical everywhere.
30. No placeholders, lorem ipsum or debug borders.
