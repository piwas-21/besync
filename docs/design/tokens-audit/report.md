# BeSync colour tokens: audit and refined theme palettes

Date: 2026-12-02.

**Status.** Proposal for T-237 / T-239 / T-246. It is not wired into the app yet.

**Owner decision.**
- **Free and default:** A "Dusk Clay", light and dark.
- **Premium:** B "Sage at Dusk" and C "Nocturne Plum".
- **All themes:** theme parity is required (§2).

**Run result.** `node audit.mjs --build --report` exits **0**.
- **Final set:** 2718 checks (3 themes × light/dark × 62 roles), **0 gate failures**.
- **Baselines (informational):** 116 gate failures.
  - Today's app: 69
  - Proposal A: 15
  - Proposal B: 20
  - Proposal C: 12

## 1. Verdict

1. **Today's app palette** fails 13 of the 15 per-palette gate families. The main problems:
   - the red-orange primary sits next to danger;
   - navy ink and shadows on a warm ground;
   - a navy-tinted dark mode;
   - dark accents that "vibrate";
   - 24 missing roles.
2. **The first proposal** (`design-system-2.0.md` §3) is calmer, but it is not yet a token set:
   - it defines only 11 of 62 roles;
   - accent fills are 1.9–2.5:1;
   - primary vs danger is 0.009 ΔE (A dark, deuteranopia);
   - trust equals primary in B;
   - dark-mode chroma is barely reduced;
   - B mixes warm and cool neutrals.
3. **The refined set** passes every gate. It is built from shared lightness tables and one role map, so every role has identical lightness in every theme.

## 2. Method (what professional design-system teams check)

**Colour math:**
- OKLab/OKLCH, with CSS Color 4 chroma-reduction gamut mapping;
- WCAG 2.x contrast, computed on the 8-bit hex that ships;
- APCA-W3 0.1.9, verified against its reference values;
- ΔE-OK;
- Machado 2009 colour-vision-deficiency simulation at severity 1.0;
- sRGB alpha compositing.

**Gates** (all thresholds live in `lib/rules.mjs`):

| Gate | Rule |
|---|---|
| Completeness | 62 roles defined |
| Text contrast (WCAG) | ≥ 4.5:1 on 102 pairs per theme and mode, including on-colours on their hover and pressed fills |
| Non-text contrast (WCAG) | ≥ 3:1 for controls, focus ring, selected and switch-on states, accent fill, status icons, and the switch knob on both tracks |
| APCA | Lc ≥ 75 for body ink. Other text pairs are reported as advisories |
| Body contrast | Ink on ground between 13 and 16:1. No pure white or black outside photo text |
| Colour-blind separation | ΔE-OK ≥ 0.08 under normal, protan, deutan and tritan vision for: primary/danger, primary/accent, primary/surface (like vs pass, selected vs unselected chip), trust/primary, success/danger, warning/danger |
| Chroma budget | Neutrals ≤ 0.02, soft fills ≤ 0.05, accents ≤ 0.12, danger ≤ 0.19 |
| Neutral hue | One neutral hue per theme and mode (±30°), shadow and scrim included |
| Grounds | Light L 0.97–0.99. Dark L 0.17–0.21 with chroma ≤ 0.012. Dark elevation steps of +0.03–0.05 |
| Dark mode | Lighter than light mode, with chroma ≤ 0.82 × light |
| Red reserved | Only danger may be a saturated red |
| Gamut | Every colour is inside sRGB |
| Photo scrim | White text stays readable over a worst-case bright photo |
| Parity | ΔL ≤ 0.02 between themes for the same role |
| Build consistency | `themes == build(source)` |
| App coverage | Every key of the app's `ColorRoles` (parsed from `colors.ts`) is mapped |
| Ramps | Lightness changes monotonically along every ramp |

**Why ΔE-OK 0.08.** A ΔE-OK of 0.02 is about one just-noticeable difference. 0.08 means "clearly different at a glance", even at the worst severity. WCAG 1.4.1 (never use colour alone) still applies on top of this.

**Build:**
- **Lightness:** one 12-step table per ramp kind and mode, shared by all themes, with Radix step meanings:

  | Steps | Used for |
  |---|---|
  | 1–2 | Backgrounds |
  | 3–5 | Fills |
  | 6–8 | Borders |
  | 9–10 | Solids |
  | 11–12 | Text |

- **Chroma:** peak × a shared shape. The dark-mode peak is 0.75 × the light peak (danger 0.82 ×).
- **Per theme:** a theme sets only its neutral hue and chroma, its primary and its accent.
- **Shared:** trust/info, success, warning and danger are the same in every theme, so they always mean the same thing.

## 3. Defects in today's app palette

1. **Primary looks like danger.** `#C2412D` is a saturated red-orange (chroma 0.168). It is only ΔE 0.044–0.056 from danger, and 0.049 in dark mode.
2. **Gold accent problems:**
   - white on gold `#B07F0A` is 3.57:1, which fails text contrast;
   - ink on gold passes WCAG (4.96) but scores only Lc 39 in APCA;
   - the dark-mode gold has more chroma than the light one, so it vibrates.
3. **Navy on a warm ground.** Ink and shadow `#15172A` are navy (hue 278). The dark ground is navy too (chroma 0.026, lines up to 0.046).
4. **Switch knob:** the white knob on the dark "on" track is 2.98:1, under the 3:1 minimum.
5. **Smaller defects:**
   - primary used as text on primarySoft is 4.37:1;
   - pure `#FFFFFF` and `#000` are used;
   - dark-mode trust chroma rises (×1.25) instead of falling;
   - 24 roles are missing;
   - there is no photo-scrim specification;
   - the notification and ErrorBoundary indigo `#6366F1` is 4.47:1 with white.

## 4. Proposal failures and fixes

| # | Failure in the first proposal | Fix |
|---|---|---|
| P1 | Only 11 of 62 roles; the control rule had no value | Full role set generated from ramps, identical in every theme |
| P2 | Accent fill too faint to work as a button: 1.9–2.3:1 on the ground | Accent at lightness 0.63 (3.30–3.35:1); the icon on it uses step 12 (5.2:1). The pale tones remain as `accentSoft` and `accentGlow` |
| P3 | Primary vs danger indistinguishable for colour-blind users (A dark ΔE 0.009) | Danger is placed below every primary in lightness: light 0.42 vs 0.52, dark 0.64 vs 0.74. Worst case is now 0.095 |
| P4 | Trust equal to primary in B (0.04 in A and C) | One shared verified deep blue: oklch(0.38 0.09 245) in light, 0.84 lightness in dark. Worst case is now 0.094 |
| P5 | Primary text on primarySoft was 4.11:1 | Text on tinted fills uses step 11 (≥ 6.4:1) |
| P6 | Dark accents kept 87–98% of their light chroma | Dark chroma = 0.75 × light, and always lighter |
| P7 | B mixed warm and cool neutrals | One neutral hue per theme and mode, shared by shadow and scrim |
| P8 | No raised or sheet level in dark mode | Dark ground 0.185 → surface 0.225 → raised 0.265 |
| P9 | Danger in the same lightness band as the primaries, with no soft or text roles | Shared danger ramp with soft, text and pressed roles |
| P10 | No photo-scrim specification | Gradient at 0 / .25 / .60 / .78 alpha; text only in the bottom 35%; ≥ 5.08:1 even over a pure white pixel |

**Kept from the proposal:** warm grounds, 13–15:1 body contrast, and each theme's hue identity.

**Parity result:** every role has identical lightness in every theme (ΔL = 0.000). Contrast for the same pair varies across themes by at most 9.4%, and every value passes.

**Remaining advisories.** These are not gates. Each one has a usage rule:

| Advisory | Rule |
|---|---|
| APCA mid-tone pairs (onAccent / onWarning Lc 37–40; dark onDanger Lc 40–46; WCAG passes) | onAccent is used only for the Sync Signal icon at ≥ 24 px. Warning text uses `warnSoft` + `onWarnSoft`. Destructive labels are 16 px semibold |
| Dark muted text and primary used as text (Lc 47–57) | Brand-coloured text uses `link`. `inkMuted` is for metadata only |
| primarySoft vs dangerSoft look alike | Banners always carry an icon, a coloured title and a 3 px status rule |
| Success vs primary in B | Success never uses the primary fill |
| Accent vs warning | The Sync Signal never appears inside a status message |

## 5. Roles and app migration (T-239)

| Group | Roles |
|---|---|
| Elevation | ground, surface, raised, surfaceMuted, overlay, shadow (warm shadow in light mode; dark mode uses lightness steps) |
| Neutral states | neutralHover, neutralPressed |
| Lines | line (dividers, 1.3–1.6:1), lineStrong, control (anything operable, ≥ 3.65:1), controlStrong (hover/focus) |
| Text | ink, inkSoft, inkMuted (≥ 4.78:1), inkDisabled |
| Brand | primary, primaryHover, primaryPressed, onPrimary, primarySoft (+ hover/pressed), onPrimarySoft, link, focusRing (2 px with a 2 px ground offset) |
| Accent | accent, accentPressed, onAccent, accentSoft, onAccentSoft, accentGlow. Sync moments only; accentGlow is decorative |
| Premium | premiumBadge, onPremiumBadge: an accentSoft pill with a lock icon and label, never red |
| Status | trust/info, success, warning, danger, each with an on-colour, soft fill and soft text; danger also has dangerText and dangerPressed |
| Inverse | inverse, onInverse (toasts) |
| Media | scrim, onMedia (`#FFFFFF`, photos only) |

**Migration notes:**
- Error text: `danger` → `dangerText`.
- Brand-coloured text: `primary` → `link`.
- Switch: use `controlKnob` / `controlKnobOn`.
- Success toast: use `successSoft`.
- Shadows: `#15172A` → `shadow`.
- Pass button border: use `control`.
- Indigo `#6366F1` (notifications, ErrorBoundary) → `primary`.

## 6. Rules for adding a new theme (the script is the gate)

1. Add one entry to `source.themes`: name, tier, neutral hue and chroma for light and dark, primary hue and chroma, accent hue and chroma.
2. Run `node audit.mjs --build --report`. It must exit 0.
3. Never hand-edit the generated themes or the shared tables. If a theme fails, change its hue or chroma.
4. The gates will check:
   - neutral chroma ≤ 0.012–0.02, with one hue per mode;
   - primary chroma 0.06–0.12, not a saturated red, and ≥ 0.08 ΔE-OK from danger, accent, trust and surface under every simulation;
   - accent chroma ≤ 0.12, and ≥ 0.08 ΔE-OK from the primary.
5. Dark mode is generated automatically. The status colours stay shared.
6. Visual QA still applies: 390×844, light and dark, with a colour-blind simulation.

## 7. Generated results

<!-- BEGIN GENERATED -->
_Generated by `node audit.mjs --report` from themes.json. Do not edit by hand._

**Run result: 2718 checks on the final set, 0 gate failures, exit code 0.**

### G1. Gate summary

| Gate | Final set (3 themes) | today | proposal-A | proposal-B | proposal-C |
| --- | --- | --- | --- | --- | --- |
| completeness | pass / 6 | **2 fail** / 2 | **2 fail** / 2 | **2 fail** / 2 | **2 fail** / 2 |
| wcag-text | pass / 408 | **1 fail** / 86 | **2 fail** / 40 | pass / 40 | pass / 40 |
| wcag-non-text | pass / 246 | **1 fail** / 32 | **2 fail** / 16 | **2 fail** / 16 | **2 fail** / 16 |
| apca-body | pass / 24 | pass / 6 | pass / 4 | pass / 4 | pass / 4 |
| apca-advisory | pass / 336 (57 adv.) | pass / 70 (19 adv.) | pass / 34 (13 adv.) | pass / 34 (13 adv.) | pass / 34 (12 adv.) |
| soft-contrast | pass / 12 | **4 fail** / 4 | pass / 4 | pass / 4 | pass / 4 |
| cvd | pass / 54 (18 adv.) | **4 fail** / 10 (2 adv.) | **5 fail** / 8 | **4 fail** / 8 | **4 fail** / 8 |
| chroma-budget | pass / 366 | **29 fail** / 72 | pass / 38 | pass / 38 | pass / 38 |
| temperature | pass / 123 | **10 fail** / 25 | pass / 17 | **8 fail** / 17 | pass / 17 |
| ground | pass / 21 | **1 fail** / 5 | pass / 5 | pass / 5 | pass / 5 |
| dark-shift | pass / 42 | **4 fail** / 10 | **4 fail** / 10 | **4 fail** / 10 | **4 fail** / 10 |
| vibration | pass / 183 | **4 fail** / 36 | pass / 19 | pass / 19 | pass / 19 |
| red-reserved | pass / 342 | **7 fail** / 66 | pass / 34 | pass / 34 | pass / 34 |
| gamut | pass / 372 | pass / 74 | pass / 38 | pass / 38 | pass / 38 |
| media-scrim | pass / 12 | **2 fail** / 4 | — | — | — |
| parity | pass / 126 | — | — | — | — |
| consistency | pass / 1 | — | — | — | — |
| app-coverage | pass / 2 | — | — | — | — |
| ramps | pass / 42 | — | — | — | — |

### G2. Baseline spot checks

| Spot check | fg | bg | WCAG | |Lc| |
| --- | --- | --- | --- | --- |
| White on today's gold accent | `#FFFFFF` | `#B07F0A` | 3.57 | 68 |
| Today's ink on today's gold (what the Signal button uses) | `#15172A` | `#B07F0A` | 4.96 | 39 |
| White on today's terracotta primary | `#FFFFFF` | `#C2412D` | 5.14 | 80 |
| White knob on today's dark primary (switch on) | `#FFFFFF` | `#E8735E` | 2.98 | 61 |
| Notification / ErrorBoundary indigo #6366F1 with white | `#FFFFFF` | `#6366F1` | 4.47 | 76 |

### G3. Baseline defects (every failing gate check)

#### today: 69 gate failures

- light · completeness · 62 required roles: missing 25: raised, neutralHover, neutralPressed, controlStrong, inkDisabled, primaryHover, primarySoftHover, primarySoftPressed, focusRing, accentPressed, accentSoft, onAccentSoft, accentGlow, premiumBadge, onPremiumBadge, onTrust, info, onInfo, infoSoft, onInfoSoft, success, onSuccess, warning, onWarning, dangerPressed — need all present
- dark · completeness · 62 required roles: missing 25: raised, neutralHover, neutralPressed, controlStrong, inkDisabled, primaryHover, primarySoftHover, primarySoftPressed, focusRing, accentPressed, accentSoft, onAccentSoft, accentGlow, premiumBadge, onPremiumBadge, onTrust, info, onInfo, infoSoft, onInfoSoft, success, onSuccess, warning, onWarning, dangerPressed — need all present
- light · wcag-text · link on primarySoft: 4.373 — need 4.5
- dark · wcag-non-text · controlKnobOn on primary: 2.981 — need 3
- light · soft-contrast · ink on ground within soft band: 16.236 — need 13–16
- light · soft-contrast · no pure #FFFFFF / #000000 (photo text exempt): surface, controlKnob, controlKnobOn, onPrimary, onDanger — need none
- dark · soft-contrast · ink on ground within soft band: 16.323 — need 13–16
- dark · soft-contrast · no pure #FFFFFF / #000000 (photo text exempt): controlKnob, controlKnobOn, overlay — need none
- light · cvd · primary vs danger: 0.044 (worst: tritanopia) — need 0.08
- light · cvd · primary vs accent: 0.074 (worst: deuteranopia) — need 0.08
- light · cvd · trust vs primary: 0.068 (worst: protanopia) — need 0.08
- dark · cvd · primary vs danger: 0.049 (worst: tritanopia) — need 0.08
- light · chroma-budget · ink (surface): 0.037 — need ≤ 0.02
- light · chroma-budget · inkSoft (surface): 0.037 — need ≤ 0.02
- light · chroma-budget · inkMuted (surface): 0.031 — need ≤ 0.02
- light · chroma-budget · inverse (surface): 0.037 — need ≤ 0.02
- light · chroma-budget · primary (accent): 0.168 — need ≤ 0.12
- light · chroma-budget · primaryPressed (accent): 0.145 — need ≤ 0.12
- light · chroma-budget · onPrimarySoft (accent): 0.145 — need ≤ 0.12
- light · chroma-budget · link (accent): 0.168 — need ≤ 0.12
- light · chroma-budget · accent (accent): 0.128 — need ≤ 0.12
- light · chroma-budget · overlay (surface): 0.037 — need ≤ 0.02
- light · chroma-budget · shadow (surface): 0.037 — need ≤ 0.02
- light · chroma-budget · scrim (surface): 0.021 — need ≤ 0.02
- dark · chroma-budget · ground (surface): 0.026 — need ≤ 0.02
- dark · chroma-budget · surface (surface): 0.029 — need ≤ 0.02
- dark · chroma-budget · surfaceMuted (surface): 0.046 — need ≤ 0.02
- dark · chroma-budget · line (surface): 0.043 — need ≤ 0.02
- dark · chroma-budget · lineStrong (surface): 0.044 — need ≤ 0.02
- dark · chroma-budget · control (surface): 0.038 — need ≤ 0.02
- dark · chroma-budget · inkSoft (surface): 0.024 — need ≤ 0.02
- dark · chroma-budget · inkMuted (surface): 0.029 — need ≤ 0.02
- dark · chroma-budget · onInverse (surface): 0.026 — need ≤ 0.02
- dark · chroma-budget · primary (accent): 0.149 — need ≤ 0.12
- dark · chroma-budget · primaryPressed (accent): 0.126 — need ≤ 0.12
- dark · chroma-budget · onPrimary (surface): 0.037 — need ≤ 0.02
- dark · chroma-budget · link (accent): 0.149 — need ≤ 0.12
- dark · chroma-budget · accent (accent): 0.139 — need ≤ 0.12
- dark · chroma-budget · onDanger (surface): 0.027 — need ≤ 0.02
- dark · chroma-budget · shadow (surface): 0.037 — need ≤ 0.02
- dark · chroma-budget · scrim (surface): 0.021 — need ≤ 0.02
- light · temperature · ink hue vs neutral hue 85°: 166.438 — need ≤ 30°
- light · temperature · inkSoft hue vs neutral hue 85°: 165.910 — need ≤ 30°
- light · temperature · inkMuted hue vs neutral hue 85°: 165.992 — need ≤ 30°
- light · temperature · inverse hue vs neutral hue 85°: 166.438 — need ≤ 30°
- light · temperature · overlay hue vs neutral hue 85°: 166.438 — need ≤ 30°
- light · temperature · shadow hue vs neutral hue 85°: 166.438 — need ≤ 30°
- light · temperature · scrim hue vs neutral hue 85°: 165.291 — need ≤ 30°
- dark · temperature · ink hue vs neutral hue 280°: 168.415 — need ≤ 30°
- dark · temperature · inverse hue vs neutral hue 280°: 168.415 — need ≤ 30°
- dark · temperature · onDanger hue vs neutral hue 280°: 104.043 — need ≤ 30°
- dark · ground · ground chroma: 0.026 — need ≤ 0.012
- dark · dark-shift · primary chroma dark/light: 0.887 — need ≤ 0.82
- dark · dark-shift · accent chroma dark/light: 1.085 — need ≤ 0.82
- dark · dark-shift · trust chroma dark/light: 1.250 — need ≤ 0.82
- dark · dark-shift · link chroma dark/light: 0.887 — need ≤ 0.82
- dark · vibration · primary chroma on dark: 0.149 — need ≤ 0.12
- dark · vibration · primaryPressed chroma on dark: 0.126 — need ≤ 0.12
- dark · vibration · link chroma on dark: 0.149 — need ≤ 0.12
- dark · vibration · accent chroma on dark: 0.139 — need ≤ 0.12
- light · red-reserved · primary is not a saturated red: h 32 C 0.168 — need not (h 12–42 and C > 0.12)
- light · red-reserved · primaryPressed is not a saturated red: h 31 C 0.145 — need not (h 12–42 and C > 0.12)
- light · red-reserved · onPrimarySoft is not a saturated red: h 31 C 0.145 — need not (h 12–42 and C > 0.12)
- light · red-reserved · link is not a saturated red: h 32 C 0.168 — need not (h 12–42 and C > 0.12)
- dark · red-reserved · primary is not a saturated red: h 32 C 0.149 — need not (h 12–42 and C > 0.12)
- dark · red-reserved · primaryPressed is not a saturated red: h 32 C 0.126 — need not (h 12–42 and C > 0.12)
- dark · red-reserved · link is not a saturated red: h 32 C 0.149 — need not (h 12–42 and C > 0.12)
- light · media-scrim · gradient stops for text on photos specified: no — need yes
- dark · media-scrim · gradient stops for text on photos specified: no — need yes

#### proposal-A: 15 gate failures

- light · completeness · 62 required roles: missing 43: raised, surfaceMuted, neutralHover, neutralPressed, lineStrong, control, controlStrong, controlKnob, controlKnobOn, inkDisabled, overlay, shadow, primaryHover, primaryPressed, primarySoftHover, primarySoftPressed, focusRing, accentPressed, accentSoft, onAccentSoft, accentGlow, premiumBadge, onPremiumBadge, onTrust, trustSoft, onTrustSoft, info, onInfo, infoSoft, onInfoSoft, success, onSuccess, successSoft, onSuccessSoft, warning, onWarning, warnSoft, onWarnSoft, dangerPressed, dangerSoft, onDangerSoft, onMedia, scrim — need all present
- dark · completeness · 62 required roles: missing 43: raised, surfaceMuted, neutralHover, neutralPressed, lineStrong, control, controlStrong, controlKnob, controlKnobOn, inkDisabled, overlay, shadow, primaryHover, primaryPressed, primarySoftHover, primarySoftPressed, focusRing, accentPressed, accentSoft, onAccentSoft, accentGlow, premiumBadge, onPremiumBadge, onTrust, trustSoft, onTrustSoft, info, onInfo, infoSoft, onInfoSoft, success, onSuccess, successSoft, onSuccessSoft, warning, onWarning, warnSoft, onWarnSoft, dangerPressed, dangerSoft, onDangerSoft, onMedia, scrim — need all present
- light · wcag-text · link on primarySoft: 4.113 — need 4.5
- light · wcag-text · onPrimarySoft on primarySoft: 4.113 — need 4.5
- light · wcag-non-text · accent on ground: 2.322 — need 3
- light · wcag-non-text · accent on surface: 2.461 — need 3
- light · cvd · primary vs danger: 0.029 (worst: deuteranopia) — need 0.08
- light · cvd · trust vs primary: 0.039 (worst: protanopia) — need 0.08
- dark · cvd · primary vs danger: 0.009 (worst: deuteranopia) — need 0.08
- dark · cvd · primary vs accent: 0.080 (worst: deuteranopia) — need 0.08
- dark · cvd · trust vs primary: 0.064 (worst: deuteranopia) — need 0.08
- dark · dark-shift · primary chroma dark/light: 0.877 — need ≤ 0.82
- dark · dark-shift · accent chroma dark/light: 0.897 — need ≤ 0.82
- dark · dark-shift · trust chroma dark/light: 0.985 — need ≤ 0.82
- dark · dark-shift · link chroma dark/light: 0.877 — need ≤ 0.82

#### proposal-B: 20 gate failures

- light · completeness · 62 required roles: missing 43: raised, surfaceMuted, neutralHover, neutralPressed, lineStrong, control, controlStrong, controlKnob, controlKnobOn, inkDisabled, overlay, shadow, primaryHover, primaryPressed, primarySoftHover, primarySoftPressed, focusRing, accentPressed, accentSoft, onAccentSoft, accentGlow, premiumBadge, onPremiumBadge, onTrust, trustSoft, onTrustSoft, info, onInfo, infoSoft, onInfoSoft, success, onSuccess, successSoft, onSuccessSoft, warning, onWarning, warnSoft, onWarnSoft, dangerPressed, dangerSoft, onDangerSoft, onMedia, scrim — need all present
- dark · completeness · 62 required roles: missing 43: raised, surfaceMuted, neutralHover, neutralPressed, lineStrong, control, controlStrong, controlKnob, controlKnobOn, inkDisabled, overlay, shadow, primaryHover, primaryPressed, primarySoftHover, primarySoftPressed, focusRing, accentPressed, accentSoft, onAccentSoft, accentGlow, premiumBadge, onPremiumBadge, onTrust, trustSoft, onTrustSoft, info, onInfo, infoSoft, onInfoSoft, success, onSuccess, successSoft, onSuccessSoft, warning, onWarning, warnSoft, onWarnSoft, dangerPressed, dangerSoft, onDangerSoft, onMedia, scrim — need all present
- light · wcag-non-text · accent on ground: 2.032 — need 3
- light · wcag-non-text · accent on surface: 2.162 — need 3
- light · cvd · trust vs primary: 0.000 (worst: normal) — need 0.08
- dark · cvd · primary vs danger: 0.064 (worst: deuteranopia) — need 0.08
- dark · cvd · primary vs accent: 0.048 (worst: protanopia) — need 0.08
- dark · cvd · trust vs primary: 0.000 (worst: normal) — need 0.08
- light · temperature · ink hue vs neutral hue 95°: 106.888 — need ≤ 30°
- light · temperature · inkSoft hue vs neutral hue 95°: 101.334 — need ≤ 30°
- light · temperature · inkMuted hue vs neutral hue 95°: 95.913 — need ≤ 30°
- light · temperature · inverse hue vs neutral hue 95°: 106.888 — need ≤ 30°
- dark · temperature · ink hue vs neutral hue 196°: 97.354 — need ≤ 30°
- dark · temperature · inkSoft hue vs neutral hue 196°: 94.707 — need ≤ 30°
- dark · temperature · inkMuted hue vs neutral hue 196°: 84.814 — need ≤ 30°
- dark · temperature · inverse hue vs neutral hue 196°: 97.354 — need ≤ 30°
- dark · dark-shift · primary chroma dark/light: 0.948 — need ≤ 0.82
- dark · dark-shift · accent chroma dark/light: 0.886 — need ≤ 0.82
- dark · dark-shift · trust chroma dark/light: 0.948 — need ≤ 0.82
- dark · dark-shift · link chroma dark/light: 0.948 — need ≤ 0.82

#### proposal-C: 12 gate failures

- light · completeness · 62 required roles: missing 43: raised, surfaceMuted, neutralHover, neutralPressed, lineStrong, control, controlStrong, controlKnob, controlKnobOn, inkDisabled, overlay, shadow, primaryHover, primaryPressed, primarySoftHover, primarySoftPressed, focusRing, accentPressed, accentSoft, onAccentSoft, accentGlow, premiumBadge, onPremiumBadge, onTrust, trustSoft, onTrustSoft, info, onInfo, infoSoft, onInfoSoft, success, onSuccess, successSoft, onSuccessSoft, warning, onWarning, warnSoft, onWarnSoft, dangerPressed, dangerSoft, onDangerSoft, onMedia, scrim — need all present
- dark · completeness · 62 required roles: missing 43: raised, surfaceMuted, neutralHover, neutralPressed, lineStrong, control, controlStrong, controlKnob, controlKnobOn, inkDisabled, overlay, shadow, primaryHover, primaryPressed, primarySoftHover, primarySoftPressed, focusRing, accentPressed, accentSoft, onAccentSoft, accentGlow, premiumBadge, onPremiumBadge, onTrust, trustSoft, onTrustSoft, info, onInfo, infoSoft, onInfoSoft, success, onSuccess, successSoft, onSuccessSoft, warning, onWarning, warnSoft, onWarnSoft, dangerPressed, dangerSoft, onDangerSoft, onMedia, scrim — need all present
- light · wcag-non-text · accent on ground: 1.897 — need 3
- light · wcag-non-text · accent on surface: 2.019 — need 3
- light · cvd · trust vs primary: 0.040 (worst: deuteranopia) — need 0.08
- dark · cvd · primary vs danger: 0.080 (worst: deuteranopia) — need 0.08
- dark · cvd · primary vs accent: 0.063 (worst: tritanopia) — need 0.08
- dark · cvd · trust vs primary: 0.028 (worst: deuteranopia) — need 0.08
- dark · dark-shift · primary chroma dark/light: 0.886 — need ≤ 0.82
- dark · dark-shift · accent chroma dark/light: 0.873 — need ≤ 0.82
- dark · dark-shift · trust chroma dark/light: 0.985 — need ≤ 0.82
- dark · dark-shift · link chroma dark/light: 0.886 — need ≤ 0.82

### G4. Final key colours

| Role | Ramp step (light / dark) | Dusk Clay light | Dusk Clay dark | Sage at Dusk light | Sage at Dusk dark | Nocturne Plum light | Nocturne Plum dark |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ground` | neutral.2 / neutral.1 | `#FAF6F1` | `#16120E` | `#F7F7F1` | `#0E1413` | `#F9F5F8` | `#151115` |
| `surface` | neutral.1 / neutral.2 | `#FFFCFA` | `#1F1B17` | `#FDFDFA` | `#171D1C` | `#FFFCFE` | `#1F1A1E` |
| `ink` | neutral.12 | `#25211C` | `#EBE7E3` | `#22221C` | `#E3E9E8` | `#252023` | `#EBE6EA` |
| `primary` | primary.9 | `#9A5235` | `#D69B84` | `#347764` | `#87B7A7` | `#8D5375` | `#CB9AB5` |
| `onPrimary` | neutral.1 | `#FFFCFA` | `#16120E` | `#FDFDFA` | `#0E1413` | `#FFFCFE` | `#151115` |
| `accent` | accent.9 | `#AD8031` | `#EFCB93` | `#B57B3F` | `#F6C79B` | `#B7775B` | `#F8C4AD` |
| `onAccent` | accent.12 / neutral.1 | `#1A0F00` | `#16120E` | `#1E0D00` | `#0E1413` | `#230900` | `#151115` |
| `danger` | danger.9 | `#8D1A1E` | `#CC6C65` | `#8D1A1E` | `#CC6C65` | `#8D1A1E` | `#CC6C65` |

### G5. Final text contrast (WCAG ratio · APCA |Lc|; ✗ = fail)

| Pair | Use | Dusk Clay light | Dusk Clay dark | Sage at Dusk light | Sage at Dusk dark | Nocturne Plum light | Nocturne Plum dark |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ink on ground | text | 14.86 · 98 | 15.15 · 92 | 14.87 · 98 | 15.15 · 92 | 14.85 · 98 | 15.17 · 92 |
| ink on surface | text | 15.66 · 101 | 13.91 · 91 | 15.69 · 102 | 13.90 · 91 | 15.74 · 102 | 13.91 · 91 |
| ink on surfaceMuted | text | 13.87 · 93 | 12.48 · 90 | 13.88 · 93 | 12.39 · 90 | 13.88 · 93 | 12.41 · 90 |
| ink on raised | text | 15.66 · 101 | 12.48 · 90 | 15.69 · 102 | 12.39 · 90 | 15.74 · 102 | 12.41 · 90 |
| ink on neutralHover | text | 13.11 · 90 | 11.37 · 88 | 13.12 · 90 | 11.28 · 88 | 13.12 · 90 | 11.27 · 88 |
| ink on neutralPressed | text | 12.31 · 86 | 10.15 · 87 | 12.32 · 86 | 10.05 · 86 | 12.32 · 86 | 10.18 · 87 |
| ink on primarySoft | text | 13.33 · 91 | 12.36 · 90 | 13.54 · 92 | 12.12 · 89 | 13.29 · 90 | 12.33 · 89 |
| ink on accentSoft | text | 13.61 · 92 | 12.25 · 89 | 13.59 · 92 | 12.28 · 90 | 13.53 · 92 | 12.31 · 89 |
| ink on dangerSoft | text | 13.47 · 91 | 12.46 · 90 | 13.47 · 91 | 12.47 · 90 | 13.51 · 91 | 12.43 · 89 |
| ink on trustSoft | text | 13.43 · 91 | 12.19 · 89 | 13.42 · 91 | 12.20 · 89 | 13.46 · 91 | 12.17 · 89 |
| ink on successSoft | text | 13.50 · 92 | 12.16 · 89 | 13.50 · 92 | 12.17 · 89 | 13.54 · 92 | 12.13 · 89 |
| ink on warnSoft | text | 13.59 · 92 | 12.27 · 89 | 13.59 · 92 | 12.28 · 90 | 13.63 · 92 | 12.24 · 89 |
| inkSoft on ground | text | 7.20 · 82 | 10.00 · 67 | 7.20 · 82 | 9.96 · 67 | 7.20 · 82 | 9.99 · 67 |
| inkSoft on surface | text | 7.59 · 85 | 9.18 · 66 | 7.60 · 86 | 9.14 · 66 | 7.63 · 86 | 9.16 · 66 |
| inkSoft on surfaceMuted | text | 6.72 · 77 | 8.24 · 64 | 6.72 · 77 | 8.14 · 64 | 6.73 · 77 | 8.17 · 64 |
| inkSoft on raised | text | 7.59 · 85 | 8.24 · 64 | 7.60 · 86 | 8.14 · 64 | 7.63 · 86 | 8.17 · 64 |
| inkSoft on neutralHover | text | 6.35 · 74 | 7.51 · 63 | 6.35 · 74 | 7.42 · 63 | 6.36 · 74 | 7.42 · 63 |
| inkSoft on neutralPressed | text | 5.97 · 70 | 6.70 · 61 | 5.96 · 70 | 6.61 · 61 | 5.97 · 70 | 6.70 · 61 |
| inkSoft on primarySoft | text | 6.46 · 75 | 8.16 · 64 | 6.56 · 76 | 7.97 · 64 | 6.45 · 74 | 8.12 · 64 |
| inkSoft on accentSoft | text | 6.59 · 76 | 8.09 · 64 | 6.58 · 76 | 8.07 · 64 | 6.56 · 76 | 8.11 · 64 |
| inkSoft on dangerSoft | text | 6.53 · 75 | 8.23 · 64 | 6.52 · 75 | 8.20 · 64 | 6.55 · 75 | 8.19 · 64 |
| inkSoft on trustSoft | text | 6.51 · 75 | 8.05 · 64 | 6.50 · 75 | 8.02 · 64 | 6.53 · 75 | 8.02 · 64 |
| inkSoft on successSoft | text | 6.54 · 76 | 8.03 · 64 | 6.54 · 75 | 8.00 · 64 | 6.57 · 76 | 7.99 · 64 |
| inkSoft on warnSoft | text | 6.59 · 76 | 8.10 · 64 | 6.58 · 76 | 8.07 · 64 | 6.61 · 76 | 8.06 · 64 |
| inkMuted on ground | muted text | 5.12 · 72 | 6.96 · 49 | 5.12 · 72 | 6.99 · 49 | 5.14 · 72 | 6.95 · 49 |
| inkMuted on surface | muted text | 5.39 · 76 | 6.39 · 48 | 5.40 · 76 | 6.41 · 49 | 5.44 · 76 | 6.37 · 48 |
| inkMuted on surfaceMuted | muted text | 4.78 · 68 | 5.73 · 47 | 4.78 · 68 | 5.71 · 47 | 4.80 · 68 | 5.68 · 47 |
| inkMuted on raised | muted text | 5.39 · 76 | 5.73 · 47 | 5.40 · 76 | 5.71 · 47 | 5.44 · 76 | 5.68 · 47 |
| link on ground | link | 7.50 · 82 | 10.49 · 69 | 6.95 · 81 | 10.89 · 71 | 7.52 · 83 | 10.46 · 69 |
| link on surface | link | 7.90 · 86 | 9.64 · 68 | 7.33 · 84 | 10.00 · 71 | 7.97 · 87 | 9.59 · 68 |
| link on surfaceMuted | link | 7.00 · 78 | 8.65 · 67 | 6.48 · 76 | 8.91 · 69 | 7.04 · 78 | 8.55 · 67 |
| link on raised | link | 7.90 · 86 | 8.65 · 67 | 7.33 · 84 | 8.91 · 69 | 7.97 · 87 | 8.55 · 67 |
| link on primarySoft | link | 6.73 · 75 | 8.56 · 67 | 6.33 · 75 | 8.71 · 69 | 6.74 · 75 | 8.50 · 67 |
| primary on ground | primary used as text (quiet button, today's app) | 5.37 · 73 | 7.88 · 55 | 4.92 · 71 | 8.30 · 57 | 5.36 · 73 | 7.86 · 55 |
| primary on surface | primary used as text (quiet button, today's app) | 5.66 · 77 | 7.24 · 54 | 5.19 · 75 | 7.62 · 56 | 5.68 · 77 | 7.21 · 54 |
| primary on surfaceMuted | primary used as text (quiet button, today's app) | 5.02 · 69 | 6.49 · 53 | 4.59 · 66 | 6.79 · 55 | 5.01 · 69 | 6.43 · 52 |
| primary on raised | primary used as text (quiet button, today's app) | 5.66 · 77 | 6.49 · 53 | 5.19 · 75 | 6.79 · 55 | 5.68 · 77 | 6.43 · 52 |
| onPrimary on primary | button label / selected chip | 5.66 · 82 | 7.88 · 57 | 5.19 · 80 | 8.30 · 59 | 5.68 · 83 | 7.86 · 56 |
| onPrimary on primaryHover | button label / selected chip | 7.00 · 88 | 9.12 · 63 | 6.46 · 86 | 9.50 · 65 | 7.03 · 88 | 9.07 · 63 |
| onPrimary on primaryPressed | button label / selected chip | 7.00 · 88 | 9.12 · 63 | 6.46 · 86 | 9.50 · 65 | 7.03 · 88 | 9.07 · 63 |
| onPrimarySoft on primarySoft | quiet button pressed | 6.73 · 75 | 8.56 · 67 | 6.33 · 75 | 8.71 · 69 | 6.74 · 75 | 8.50 · 67 |
| onPrimarySoft on primarySoftHover | quiet button pressed | 6.22 · 70 | 7.72 · 65 | 5.87 · 70 | 7.87 · 67 | 6.23 · 70 | 7.75 · 65 |
| onPrimarySoft on primarySoftPressed | quiet button pressed | 5.73 · 65 | 6.81 · 63 | 5.44 · 65 | 6.94 · 65 | 5.74 · 66 | 6.82 · 63 |
| onAccent on accent | Sync Signal icon | 5.31 · 40 | 12.10 · 78 | 5.27 · 40 | 12.02 · 78 | 5.23 · 40 | 12.01 · 77 |
| onAccent on accentPressed | Sync Signal icon | 4.91 · 38 | 13.34 · 84 | 4.88 · 37 | 13.23 · 83 | 4.81 · 37 | 13.25 · 83 |
| onAccentSoft on accentSoft | sync moment text | 6.15 · 74 | 11.44 · 85 | 6.25 · 74 | 11.48 · 85 | 6.21 · 74 | 11.46 · 85 |
| onPremiumBadge on premiumBadge | premium lock badge | 6.15 · 74 | 11.44 · 85 | 6.25 · 74 | 11.48 · 85 | 6.21 · 74 | 11.46 · 85 |
| onDanger on danger | destructive button | 8.94 · 92 | 5.24 · 40 | 8.96 · 93 | 5.23 · 40 | 8.96 · 93 | 5.25 · 40 |
| onDanger on dangerPressed | destructive button | 10.52 · 95 | 6.15 · 46 | 10.55 · 96 | 6.14 · 46 | 10.55 · 96 | 6.17 · 46 |
| dangerText on ground | error text | 8.49 · 84 | 8.93 · 61 | 8.49 · 85 | 8.92 · 61 | 8.46 · 84 | 8.97 · 61 |
| dangerText on surface | error text | 8.94 · 88 | 8.20 · 60 | 8.96 · 88 | 8.19 · 60 | 8.96 · 88 | 8.22 · 60 |
| dangerText on surfaceMuted | error text | 7.92 · 80 | 7.36 · 59 | 7.93 · 80 | 7.30 · 59 | 7.91 · 80 | 7.33 · 59 |
| dangerText on raised | error text | 8.94 · 88 | 7.36 · 59 | 8.96 · 88 | 7.30 · 59 | 8.96 · 88 | 7.33 · 59 |
| dangerText on dangerSoft | error text | 7.69 · 78 | 7.35 · 59 | 7.69 · 78 | 7.35 · 59 | 7.69 · 78 | 7.35 · 59 |
| onDangerSoft on dangerSoft | error banner | 9.78 · 83 | 7.35 · 59 | 9.78 · 83 | 7.35 · 59 | 9.78 · 83 | 7.35 · 59 |
| onTrust on trust | verified solid | 9.71 · 95 | 11.50 · 75 | 9.73 · 95 | 11.49 · 75 | 9.73 · 95 | 11.54 · 75 |
| onTrustSoft on trustSoft | verified badge / trust text | 10.23 · 86 | 10.89 · 82 | 10.23 · 86 | 10.89 · 82 | 10.23 · 86 | 10.89 · 82 |
| onTrustSoft on ground | verified badge / trust text | 11.32 · 92 | 13.53 · 85 | 11.33 · 92 | 13.51 · 84 | 11.28 · 92 | 13.58 · 85 |
| onTrustSoft on surface | verified badge / trust text | 11.93 · 96 | 12.42 · 84 | 11.95 · 96 | 12.40 · 84 | 11.96 · 96 | 12.45 · 84 |
| onTrustSoft on surfaceMuted | verified badge / trust text | 10.57 · 88 | 11.15 · 82 | 10.57 · 88 | 11.05 · 82 | 10.55 · 88 | 11.10 · 82 |
| onTrustSoft on raised | verified badge / trust text | 11.93 · 96 | 11.15 · 82 | 11.95 · 96 | 11.05 · 82 | 11.96 · 96 | 11.10 · 82 |
| onInfo on info | info solid | 9.71 · 95 | 11.50 · 75 | 9.73 · 95 | 11.49 · 75 | 9.73 · 95 | 11.54 · 75 |
| onInfoSoft on infoSoft | info banner | 10.23 · 86 | 10.89 · 82 | 10.23 · 86 | 10.89 · 82 | 10.23 · 86 | 10.89 · 82 |
| onSuccess on success | success solid | 5.13 · 80 | 8.36 · 59 | 5.15 · 80 | 8.35 · 59 | 5.15 · 80 | 8.39 · 59 |
| onSuccessSoft on successSoft | success toast | 6.31 · 74 | 8.75 · 69 | 6.31 · 74 | 8.75 · 69 | 6.31 · 74 | 8.75 · 69 |
| onWarning on warning | warning solid | 5.00 · 38 | 12.10 · 78 | 5.00 · 38 | 12.08 · 78 | 5.00 · 38 | 12.14 · 78 |
| onWarnSoft on warnSoft | warning banner | 6.14 · 74 | 11.48 · 85 | 6.14 · 74 | 11.48 · 85 | 6.14 · 74 | 11.48 · 85 |
| onInverse on inverse | toast | 14.86 · 100 | 15.15 · 91 | 14.87 · 100 | 15.15 · 91 | 14.85 · 100 | 15.17 · 91 |

### G6. Final non-text contrast (WCAG ratio · APCA |Lc|, need 3:1)

| Pair | Use | Dusk Clay light | Dusk Clay dark | Sage at Dusk light | Sage at Dusk dark | Nocturne Plum light | Nocturne Plum dark |
| --- | --- | --- | --- | --- | --- | --- | --- |
| control on ground | input / chip outline / switch off track | 3.68 · 62 | 4.72 · 34 | 3.65 · 62 | 4.73 · 34 | 3.68 · 62 | 4.71 · 34 |
| control on surface | input / chip outline / switch off track | 3.88 · 66 | 4.33 · 33 | 3.85 · 65 | 4.34 · 33 | 3.90 · 66 | 4.32 · 33 |
| control on surfaceMuted | input / chip outline / switch off track | 3.44 · 57 | 3.89 · 32 | 3.40 · 57 | 3.87 · 32 | 3.44 · 57 | 3.85 · 32 |
| control on raised | input / chip outline / switch off track | 3.88 · 66 | 3.89 · 32 | 3.85 · 65 | 3.87 · 32 | 3.90 · 66 | 3.85 · 32 |
| controlStrong on ground | input / chip outline / switch off track | 6.34 · 78 | 8.37 · 58 | 6.36 · 79 | 8.41 · 58 | 6.36 · 78 | 8.38 · 58 |
| controlStrong on surface | input / chip outline / switch off track | 6.67 · 82 | 7.69 · 57 | 6.71 · 82 | 7.72 · 57 | 6.74 · 82 | 7.68 · 57 |
| controlStrong on surfaceMuted | input / chip outline / switch off track | 5.91 · 74 | 6.90 · 55 | 5.93 · 74 | 6.88 · 56 | 5.94 · 74 | 6.85 · 55 |
| controlStrong on raised | input / chip outline / switch off track | 6.67 · 82 | 6.90 · 55 | 6.71 · 82 | 6.88 · 56 | 6.74 · 82 | 6.85 · 55 |
| focusRing on ground | focus ring (2 px, 2 px offset) | 7.50 · 82 | 10.49 · 69 | 6.95 · 81 | 10.89 · 71 | 7.52 · 83 | 10.46 · 69 |
| focusRing on surface | focus ring (2 px, 2 px offset) | 7.90 · 86 | 9.64 · 68 | 7.33 · 84 | 10.00 · 71 | 7.97 · 87 | 9.59 · 68 |
| focusRing on surfaceMuted | focus ring (2 px, 2 px offset) | 7.00 · 78 | 8.65 · 67 | 6.48 · 76 | 8.91 · 69 | 7.04 · 78 | 8.55 · 67 |
| focusRing on raised | focus ring (2 px, 2 px offset) | 7.90 · 86 | 8.65 · 67 | 7.33 · 84 | 8.91 · 69 | 7.97 · 87 | 8.55 · 67 |
| primary on ground | selected chip, switch on track, like button | 5.37 · 73 | 7.88 · 55 | 4.92 · 71 | 8.30 · 57 | 5.36 · 73 | 7.86 · 55 |
| primary on surface | selected chip, switch on track, like button | 5.66 · 77 | 7.24 · 54 | 5.19 · 75 | 7.62 · 56 | 5.68 · 77 | 7.21 · 54 |
| primary on surfaceMuted | selected chip, switch on track, like button | 5.02 · 69 | 6.49 · 53 | 4.59 · 66 | 6.79 · 55 | 5.01 · 69 | 6.43 · 52 |
| primary on raised | selected chip, switch on track, like button | 5.66 · 77 | 6.49 · 53 | 5.19 · 75 | 6.79 · 55 | 5.68 · 77 | 6.43 · 52 |
| accent on ground | Sync Signal button fill | 3.30 · 58 | 12.10 · 78 | 3.33 · 58 | 12.02 · 77 | 3.35 · 58 | 12.01 · 77 |
| accent on surface | Sync Signal button fill | 3.48 · 61 | 11.11 · 77 | 3.51 · 62 | 11.03 · 76 | 3.55 · 62 | 11.01 · 76 |
| accent on raised | Sync Signal button fill | 3.48 · 61 | 9.97 · 75 | 3.51 · 62 | 9.83 · 75 | 3.55 · 62 | 9.82 · 75 |
| danger on ground | status icon | 8.49 · 84 | 5.24 · 38 | 8.49 · 85 | 5.23 · 38 | 8.46 · 84 | 5.25 · 38 |
| danger on surface | status icon | 8.94 · 88 | 4.81 · 37 | 8.96 · 88 | 4.80 · 37 | 8.96 · 88 | 4.82 · 37 |
| danger on surfaceMuted | status icon | 7.92 · 80 | 4.31 · 36 | 7.93 · 80 | 4.28 · 36 | 7.91 · 80 | 4.30 · 36 |
| danger on raised | status icon | 8.94 · 88 | 4.31 · 36 | 8.96 · 88 | 4.28 · 36 | 8.96 · 88 | 4.30 · 36 |
| trust on ground | status icon | 9.22 · 88 | 11.50 · 75 | 9.22 · 88 | 11.49 · 75 | 9.18 · 87 | 11.54 · 75 |
| trust on surface | status icon | 9.71 · 91 | 10.56 · 74 | 9.73 · 91 | 10.55 · 74 | 9.73 · 91 | 10.58 · 74 |
| trust on surfaceMuted | status icon | 8.60 · 83 | 9.48 · 72 | 8.61 · 83 | 9.40 · 72 | 8.59 · 83 | 9.44 · 72 |
| trust on raised | status icon | 9.71 · 91 | 9.48 · 72 | 9.73 · 91 | 9.40 · 72 | 9.73 · 91 | 9.44 · 72 |
| success on ground | status icon | 4.87 · 71 | 8.36 · 58 | 4.88 · 71 | 8.35 · 58 | 4.85 · 71 | 8.39 · 58 |
| success on surface | status icon | 5.13 · 74 | 7.67 · 57 | 5.15 · 75 | 7.66 · 57 | 5.15 · 75 | 7.69 · 57 |
| success on surfaceMuted | status icon | 4.55 · 66 | 6.89 · 55 | 4.55 · 66 | 6.83 · 55 | 4.54 · 66 | 6.86 · 55 |
| success on raised | status icon | 5.13 · 74 | 6.89 · 55 | 5.15 · 75 | 6.83 · 55 | 5.15 · 75 | 6.86 · 55 |
| warning on ground | status icon | 3.51 · 60 | 12.10 · 78 | 3.51 · 60 | 12.08 · 78 | 3.50 · 60 | 12.14 · 78 |
| warning on surface | status icon | 3.70 · 64 | 11.11 · 77 | 3.71 · 64 | 11.09 · 77 | 3.71 · 64 | 11.13 · 77 |
| warning on surfaceMuted | status icon | 3.28 · 55 | 9.97 · 75 | 3.28 · 55 | 9.88 · 75 | 3.27 · 55 | 9.93 · 75 |
| warning on raised | status icon | 3.70 · 64 | 9.97 · 75 | 3.71 · 64 | 9.88 · 75 | 3.71 · 64 | 9.93 · 75 |
| info on ground | status icon | 9.22 · 88 | 11.50 · 75 | 9.22 · 88 | 11.49 · 75 | 9.18 · 87 | 11.54 · 75 |
| info on surface | status icon | 9.71 · 91 | 10.56 · 74 | 9.73 · 91 | 10.55 · 74 | 9.73 · 91 | 10.58 · 74 |
| info on surfaceMuted | status icon | 8.60 · 83 | 9.48 · 72 | 8.61 · 83 | 9.40 · 72 | 8.59 · 83 | 9.44 · 72 |
| info on raised | status icon | 9.71 · 91 | 9.48 · 72 | 9.73 · 91 | 9.40 · 72 | 9.73 · 91 | 9.44 · 72 |
| controlKnob on control | switch knob on off track | 3.88 · 71 | 3.21 · 57 | 3.85 · 71 | 3.20 · 57 | 3.90 · 71 | 3.22 · 57 |
| controlKnobOn on primary | switch knob on on track | 5.66 · 82 | 7.88 · 57 | 5.19 · 80 | 8.30 · 59 | 5.68 · 83 | 7.86 · 56 |

### G7. APCA advisories (below Lc 60; WCAG passes, see report §4.3)

| Pair | Mode | |Lc| across themes |
| --- | --- | --- |
| onAccent on accent | light | 40–40 |
| onAccent on accentPressed | light | 37–38 |
| onWarning on warning | light | 38–38 |
| inkMuted on ground | dark | 49–49 |
| inkMuted on surface | dark | 48–49 |
| inkMuted on surfaceMuted | dark | 47–47 |
| inkMuted on raised | dark | 47–47 |
| primary on ground | dark | 55–57 |
| primary on surface | dark | 54–56 |
| primary on surfaceMuted | dark | 52–55 |
| primary on raised | dark | 52–55 |
| onPrimary on primary | dark | 56–59 |
| onDanger on danger | dark | 40–40 |
| onDanger on dangerPressed | dark | 46–46 |
| dangerText on surfaceMuted | dark | 59–59 |
| dangerText on raised | dark | 59–59 |
| dangerText on dangerSoft | dark | 59–59 |
| onDangerSoft on dangerSoft | dark | 59–59 |
| onSuccess on success | dark | 59–59 |

### G8. Colour-vision deficiency (min ΔE-OK over normal, protan, deutan, tritan; need ≥ 0.08)

| Pair | Why | Type | Dusk Clay light | Dusk Clay dark | Sage at Dusk light | Sage at Dusk dark | Nocturne Plum light | Nocturne Plum dark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| primary vs danger | brand action vs destructive | gate | 0.095 deut | 0.098 deut | 0.111 deut | 0.108 deut | 0.126 trit | 0.119 deut |
| primary vs accent | Like vs Sync Signal | gate | 0.115 deut | 0.123 deut | 0.089 prot | 0.092 prot | 0.117 trit | 0.116 trit |
| primary vs surface | Like vs Pass; selected vs unselected chip | gate | 0.471 deut | 0.488 prot | 0.449 prot | 0.516 deut | 0.473 deut | 0.496 prot |
| trust vs primary | verified vs brand | gate | 0.152 prot | 0.151 deut | 0.128 trit | 0.099 trit | 0.094 prot | 0.107 deut |
| success vs danger | success vs error | gate | 0.094 deut | 0.097 deut | 0.094 deut | 0.097 deut | 0.094 deut | 0.097 deut |
| warning vs danger | warning vs error | gate | 0.196 deut | 0.220 deut | 0.196 deut | 0.220 deut | 0.196 deut | 0.220 deut |
| primarySoft vs dangerSoft | brand tint vs error banner | advisory | 0.003 trit ✗ | 0.001 deut ✗ | 0.013 deut ✗ | 0.018 deut ✗ | 0.008 trit ✗ | 0.024 prot ✗ |
| success vs primary | success vs brand | advisory | 0.033 deut ✗ | 0.025 deut ✗ | 0.013 trit ✗ | 0.009 trit ✗ | 0.062 deut ✗ | 0.046 deut ✗ |
| accent vs warning | sync moment vs warning | advisory | 0.016 trit ✗ | 0.003 trit ✗ | 0.021 trit ✗ | 0.008 trit ✗ | 0.024 trit ✗ | 0.012 trit ✗ |

### G9. Theme parity

- **light**: 62 roles compared across 3 themes; max ΔL = 0.000 (every role has identical L in every theme).
- **dark**: 62 roles compared across 3 themes; max ΔL = 0.000 (every role has identical L in every theme).

Largest cross-theme contrast spreads (every value still passes):

| Pair | Mode | Min across themes | Max across themes | Spread |
| --- | --- | --- | --- | --- |
| primary on surface (text) | light | 5.19 | 5.68 | 9.4% |
| primary on raised (text) | light | 5.19 | 5.68 | 9.4% |
| onPrimary on primary (text) | light | 5.19 | 5.68 | 9.4% |
| primary on surface (non-text) | light | 5.19 | 5.68 | 9.4% |
| primary on raised (non-text) | light | 5.19 | 5.68 | 9.4% |
| controlKnobOn on primary (non-text) | light | 5.19 | 5.68 | 9.4% |
| primary on surfaceMuted (text) | light | 4.59 | 5.02 | 9.2% |
| primary on surfaceMuted (non-text) | light | 4.59 | 5.02 | 9.2% |
| primary on ground (text) | light | 4.92 | 5.37 | 9.2% |
| primary on ground (non-text) | light | 4.92 | 5.37 | 9.2% |

### G10. Perceptual consistency

Chroma budget per role class:

| Theme | max C surface | max C soft | max C accent | max C signal |
| --- | --- | --- | --- | --- |
| Dusk Clay light | 0.011 (≤ 0.02) | 0.044 (≤ 0.05) | 0.120 (≤ 0.12) | 0.150 (≤ 0.19) |
| Dusk Clay dark | 0.010 (≤ 0.02) | 0.042 (≤ 0.05) | 0.090 (≤ 0.12) | 0.123 (≤ 0.19) |
| Sage at Dusk light | 0.011 (≤ 0.02) | 0.032 (≤ 0.05) | 0.120 (≤ 0.12) | 0.150 (≤ 0.19) |
| Sage at Dusk dark | 0.010 (≤ 0.02) | 0.042 (≤ 0.05) | 0.090 (≤ 0.12) | 0.123 (≤ 0.19) |
| Nocturne Plum light | 0.010 (≤ 0.02) | 0.038 (≤ 0.05) | 0.120 (≤ 0.12) | 0.150 (≤ 0.19) |
| Nocturne Plum dark | 0.010 (≤ 0.02) | 0.042 (≤ 0.05) | 0.090 (≤ 0.12) | 0.123 (≤ 0.19) |

Dark mode shift (lighter, lower chroma):

| Theme | Role | L light → dark | C light → dark |
| --- | --- | --- | --- |
| Dusk Clay | primary | 0.520 → 0.740 | 0.105 → 0.079 (×0.75) |
| Dusk Clay | accent | 0.630 → 0.860 | 0.110 → 0.083 (×0.75) |
| Dusk Clay | trust | 0.380 → 0.840 | 0.090 → 0.068 (×0.76) |
| Dusk Clay | success | 0.520 → 0.740 | 0.100 → 0.075 (×0.75) |
| Dusk Clay | warning | 0.615 → 0.860 | 0.120 → 0.090 (×0.75) |
| Dusk Clay | danger | 0.420 → 0.640 | 0.150 → 0.123 (×0.82) |
| Dusk Clay | link | 0.440 → 0.820 | 0.097 → 0.067 (×0.69) |
| Sage at Dusk | primary | 0.520 → 0.740 | 0.075 → 0.056 (×0.75) |
| Sage at Dusk | accent | 0.630 → 0.860 | 0.105 → 0.079 (×0.75) |
| Sage at Dusk | trust | 0.380 → 0.840 | 0.090 → 0.068 (×0.76) |
| Sage at Dusk | success | 0.520 → 0.740 | 0.100 → 0.075 (×0.75) |
| Sage at Dusk | warning | 0.615 → 0.860 | 0.120 → 0.090 (×0.75) |
| Sage at Dusk | danger | 0.420 → 0.640 | 0.150 → 0.123 (×0.82) |
| Sage at Dusk | link | 0.440 → 0.820 | 0.069 → 0.048 (×0.70) |
| Nocturne Plum | primary | 0.520 → 0.740 | 0.090 → 0.068 (×0.76) |
| Nocturne Plum | accent | 0.630 → 0.860 | 0.090 → 0.068 (×0.76) |
| Nocturne Plum | trust | 0.380 → 0.840 | 0.090 → 0.068 (×0.76) |
| Nocturne Plum | success | 0.520 → 0.740 | 0.100 → 0.075 (×0.75) |
| Nocturne Plum | warning | 0.615 → 0.860 | 0.120 → 0.090 (×0.75) |
| Nocturne Plum | danger | 0.420 → 0.640 | 0.150 → 0.123 (×0.82) |
| Nocturne Plum | link | 0.440 → 0.820 | 0.083 → 0.057 (×0.69) |

Grounds and dark elevation:

| Theme | Light ground L / C / h | Dark ground L / C / h | Dark ground → surface → raised |
| --- | --- | --- | --- |
| Dusk Clay | 0.974 / C 0.007 / h 70 | 0.185 / C 0.010 / h 60 | 0.185 → 0.225 → 0.265 |
| Sage at Dusk | 0.974 / C 0.007 / h 105 | 0.185 / C 0.010 / h 185 | 0.185 → 0.225 → 0.265 |
| Nocturne Plum | 0.974 / C 0.006 / h 340 | 0.185 / C 0.010 / h 330 | 0.185 → 0.225 → 0.265 |

### G11. Photo scrim

Gradient (bottom-up, from `scrim`): 0% → α 0, 35% → α 0.25, 65% → α 0.6, 100% → α 0.78. Text sits only at ≥ 65% (the bottom 35%).

| Theme | scrim | Min α for 4.5:1 over a #FFFFFF pixel | onMedia over white pixel at text-zone α |
| --- | --- | --- | --- |
| Dusk Clay light | `#100D09` | 0.57 | 5.08 · Lc 80 |
| Dusk Clay dark | `#110C09` | 0.57 | 5.14 · Lc 81 |
| Sage at Dusk light | `#0E0E09` | 0.57 | 5.11 · Lc 81 |
| Sage at Dusk dark | `#090F0E` | 0.57 | 5.09 · Lc 81 |
| Nocturne Plum light | `#100C0F` | 0.57 | 5.11 · Lc 81 |
| Nocturne Plum dark | `#100C0F` | 0.57 | 5.11 · Lc 81 |

### G12. Gamut and P3 headroom (all roles are in sRGB; P3 is not used on purpose)

| Theme | Role | C used | sRGB max C at this L/h | Display P3 max C |
| --- | --- | --- | --- | --- |
| Dusk Clay light | primary | 0.105 | 0.157 | 0.178 |
| Dusk Clay light | accent | 0.110 | 0.131 | 0.151 |
| Dusk Clay light | trust | 0.090 | 0.096 | 0.124 |
| Dusk Clay light | success | 0.100 | 0.143 | 0.200 |
| Dusk Clay light | warning | 0.120 | 0.127 | 0.147 |
| Dusk Clay light | danger | 0.150 | 0.170 | 0.192 |
| Dusk Clay dark | primary | 0.079 | 0.166 | 0.210 |
| Dusk Clay dark | accent | 0.083 | 0.128 | 0.160 |
| Dusk Clay dark | trust | 0.068 | 0.085 | 0.093 |
| Dusk Clay dark | success | 0.075 | 0.204 | 0.284 |
| Dusk Clay dark | warning | 0.090 | 0.134 | 0.167 |
| Dusk Clay dark | danger | 0.123 | 0.246 | 0.292 |
| Sage at Dusk light | primary | 0.075 | 0.101 | 0.137 |
| Sage at Dusk light | accent | 0.105 | 0.143 | 0.163 |
| Sage at Dusk light | trust | 0.090 | 0.096 | 0.124 |
| Sage at Dusk light | success | 0.100 | 0.143 | 0.200 |
| Sage at Dusk light | warning | 0.120 | 0.127 | 0.147 |
| Sage at Dusk light | danger | 0.150 | 0.170 | 0.192 |
| Sage at Dusk dark | primary | 0.056 | 0.143 | 0.196 |
| Sage at Dusk dark | accent | 0.079 | 0.099 | 0.125 |
| Sage at Dusk dark | trust | 0.068 | 0.085 | 0.093 |
| Sage at Dusk dark | success | 0.075 | 0.204 | 0.284 |
| Sage at Dusk dark | warning | 0.090 | 0.134 | 0.167 |
| Sage at Dusk dark | danger | 0.123 | 0.246 | 0.292 |
| Nocturne Plum light | primary | 0.090 | 0.221 | 0.247 |
| Nocturne Plum light | accent | 0.090 | 0.180 | 0.204 |
| Nocturne Plum light | trust | 0.090 | 0.096 | 0.124 |
| Nocturne Plum light | success | 0.100 | 0.143 | 0.200 |
| Nocturne Plum light | warning | 0.120 | 0.127 | 0.147 |
| Nocturne Plum light | danger | 0.150 | 0.170 | 0.192 |
| Nocturne Plum dark | primary | 0.068 | 0.202 | 0.264 |
| Nocturne Plum dark | accent | 0.068 | 0.081 | 0.104 |
| Nocturne Plum dark | trust | 0.068 | 0.085 | 0.093 |
| Nocturne Plum dark | success | 0.075 | 0.204 | 0.284 |
| Nocturne Plum dark | warning | 0.090 | 0.134 | 0.167 |
| Nocturne Plum dark | danger | 0.123 | 0.246 | 0.292 |

### G13. Every role, every theme (62 roles)

| Role | Ramp step (light / dark) | Dusk Clay light | Dusk Clay dark | Sage at Dusk light | Sage at Dusk dark | Nocturne Plum light | Nocturne Plum dark |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ground` | neutral.2 / neutral.1 | `#FAF6F1` | `#16120E` | `#F7F7F1` | `#0E1413` | `#F9F5F8` | `#151115` |
| `surface` | neutral.1 / neutral.2 | `#FFFCFA` | `#1F1B17` | `#FDFDFA` | `#171D1C` | `#FFFCFE` | `#1F1A1E` |
| `raised` | neutral.1 / neutral.3 | `#FFFCFA` | `#292420` | `#FDFDFA` | `#202726` | `#FFFCFE` | `#282428` |
| `surfaceMuted` | neutral.3 | `#F3EEE9` | `#292420` | `#F0EFE9` | `#202726` | `#F3EDF0` | `#282428` |
| `neutralHover` | neutral.4 | `#ECE8E3` | `#302B28` | `#E9E9E3` | `#272E2D` | `#ECE7EA` | `#302B2F` |
| `neutralPressed` | neutral.5 | `#E6E1DC` | `#38332F` | `#E3E2DC` | `#2F3635` | `#E6E0E3` | `#373237` |
| `line` | neutral.6 | `#DDD8D3` | `#3D3834` | `#DAD9D3` | `#343B3A` | `#DDD7DB` | `#3C373C` |
| `lineStrong` | neutral.7 | `#C7C1BC` | `#514C48` | `#C3C3BC` | `#474F4E` | `#C6C0C4` | `#504B50` |
| `control` | neutral.8 | `#847F7A` | `#857F7A` | `#81817A` | `#7A8281` | `#847E82` | `#847E83` |
| `controlStrong` | neutral.10 | `#5F5A55` | `#B2ADA8` | `#5B5B55` | `#A8B0AE` | `#5E595C` | `#B1ACB1` |
| `controlKnob` | neutral.1 / neutral.12 | `#FFFCFA` | `#EBE7E3` | `#FDFDFA` | `#E3E9E8` | `#FFFCFE` | `#EBE6EA` |
| `controlKnobOn` | neutral.1 | `#FFFCFA` | `#16120E` | `#FDFDFA` | `#0E1413` | `#FFFCFE` | `#151115` |
| `ink` | neutral.12 | `#25211C` | `#EBE7E3` | `#22221C` | `#E3E9E8` | `#252023` | `#EBE6EA` |
| `inkSoft` | neutral.11 | `#56524D` | `#C2BDB9` | `#53534D` | `#B8BFBE` | `#565154` | `#C1BCC0` |
| `inkMuted` | neutral.9 | `#6D6863` | `#A39D99` | `#6A6963` | `#99A09F` | `#6C676A` | `#A29CA1` |
| `inkDisabled` | neutral.8 | `#847F7A` | `#857F7A` | `#81817A` | `#7A8281` | `#847E82` | `#847E83` |
| `inverse` | neutral.12 | `#25211C` | `#EBE7E3` | `#22221C` | `#E3E9E8` | `#252023` | `#EBE6EA` |
| `onInverse` | neutral.2 / neutral.1 | `#FAF6F1` | `#16120E` | `#F7F7F1` | `#0E1413` | `#F9F5F8` | `#151115` |
| `overlay` | neutral.12 / fixed | `#25211C` @0.45 | `#070505` @0.64 | `#22221C` @0.45 | `#050606` @0.64 | `#252023` @0.45 | `#060506` @0.64 |
| `shadow` | neutral.12 / fixed | `#25211C` | `#070505` | `#22221C` | `#050606` | `#252023` | `#060506` |
| `primary` | primary.9 | `#9A5235` | `#D69B84` | `#347764` | `#87B7A7` | `#8D5375` | `#CB9AB5` |
| `primaryHover` | primary.10 | `#8A4427` | `#E3A891` | `#246856` | `#94C3B3` | `#7E4566` | `#D7A7C1` |
| `primaryPressed` | primary.10 | `#8A4427` | `#E3A891` | `#246856` | `#94C3B3` | `#7E4566` | `#D7A7C1` |
| `onPrimary` | neutral.1 | `#FFFCFA` | `#16120E` | `#FDFDFA` | `#0E1413` | `#FFFCFE` | `#151115` |
| `primarySoft` | primary.3 | `#FCE6DD` | `#32221C` | `#DFF0EA` | `#1D2A25` | `#F7E5EF` | `#2F2229` |
| `primarySoftHover` | primary.4 | `#F9DCD1` | `#3C2921` | `#D3E9E1` | `#22322C` | `#F3DBE8` | `#382831` |
| `primarySoftPressed` | primary.5 | `#F5D2C4` | `#473128` | `#C7E2D8` | `#293B35` | `#EED1E0` | `#43303A` |
| `onPrimarySoft` | primary.11 | `#7E3E24` | `#EBB7A2` | `#215F4E` | `#A5CFC0` | `#723F5D` | `#E0B6CD` |
| `link` | primary.11 | `#7E3E24` | `#EBB7A2` | `#215F4E` | `#A5CFC0` | `#723F5D` | `#E0B6CD` |
| `focusRing` | primary.11 | `#7E3E24` | `#EBB7A2` | `#215F4E` | `#A5CFC0` | `#723F5D` | `#E0B6CD` |
| `accent` | accent.9 | `#AD8031` | `#EFCB93` | `#B57B3F` | `#F6C79B` | `#B7775B` | `#F8C4AD` |
| `accentPressed` | accent.10 | `#A77A29` | `#F9D59E` | `#AF7539` | `#FFD1A7` | `#B07155` | `#FFCFB9` |
| `onAccent` | accent.12 / neutral.1 | `#1A0F00` | `#16120E` | `#1E0D00` | `#0E1413` | `#230900` | `#151115` |
| `accentSoft` | accent.3 | `#F8EBD8` | `#2E2517` | `#FAEADB` | `#302418` | `#FBE8E0` | `#30231D` |
| `onAccentSoft` | accent.11 | `#755002` | `#FBDCAD` | `#7D4A0F` | `#FFDAB8` | `#7E482F` | `#FED8C7` |
| `accentGlow` | accent.7 | `#DDBF91` | `#655234` | `#E4BC97` | `#695038` | `#E5B9A6` | `#6A4E42` |
| `premiumBadge` | accent.3 | `#F8EBD8` | `#2E2517` | `#FAEADB` | `#302418` | `#FBE8E0` | `#30231D` |
| `onPremiumBadge` | accent.11 | `#755002` | `#FBDCAD` | `#7D4A0F` | `#FFDAB8` | `#7E482F` | `#FED8C7` |
| `trust` | trust.9 | `#09466F` | `#A6D0F5` | `#09466F` | `#A6D0F5` | `#09466F` | `#A6D0F5` |
| `onTrust` | neutral.1 | `#FFFCFA` | `#16120E` | `#FDFDFA` | `#0E1413` | `#FFFCFE` | `#151115` |
| `trustSoft` | trust.3 | `#DFEDFA` | `#1D2831` | `#DFEDFA` | `#1D2831` | `#DFEDFA` | `#1D2831` |
| `onTrustSoft` | trust.11 | `#00385D` | `#BCE0FF` | `#00385D` | `#BCE0FF` | `#00385D` | `#BCE0FF` |
| `info` | trust.9 | `#09466F` | `#A6D0F5` | `#09466F` | `#A6D0F5` | `#09466F` | `#A6D0F5` |
| `onInfo` | neutral.1 | `#FFFCFA` | `#16120E` | `#FDFDFA` | `#0E1413` | `#FFFCFE` | `#151115` |
| `infoSoft` | trust.3 | `#DFEDFA` | `#1D2831` | `#DFEDFA` | `#1D2831` | `#DFEDFA` | `#1D2831` |
| `onInfoSoft` | trust.11 | `#00385D` | `#BCE0FF` | `#00385D` | `#BCE0FF` | `#00385D` | `#BCE0FF` |
| `success` | success.9 | `#397949` | `#89B992` | `#397949` | `#89B992` | `#397949` | `#89B992` |
| `onSuccess` | neutral.1 | `#FFFCFA` | `#16120E` | `#FDFDFA` | `#0E1413` | `#FFFCFE` | `#151115` |
| `successSoft` | success.3 | `#E0F0E2` | `#1D2A20` | `#E0F0E2` | `#1D2A20` | `#E0F0E2` | `#1D2A20` |
| `onSuccessSoft` | success.11 | `#266036` | `#A7D0AF` | `#266036` | `#A7D0AF` | `#266036` | `#A7D0AF` |
| `warning` | warning.9 | `#AA7B19` | `#F0CB8D` | `#AA7B19` | `#F0CB8D` | `#AA7B19` | `#F0CB8D` |
| `onWarning` | warning.12 / neutral.1 | `#1A0F00` | `#16120E` | `#1A0F00` | `#0E1413` | `#1A0F00` | `#151115` |
| `warnSoft` | warning.3 | `#F8EBD6` | `#2E2515` | `#F8EBD6` | `#2E2515` | `#F8EBD6` | `#2E2515` |
| `onWarnSoft` | warning.11 | `#735101` | `#FDDCA7` | `#735101` | `#FDDCA7` | `#735101` | `#FDDCA7` |
| `danger` | danger.9 | `#8D1A1E` | `#CC6C65` | `#8D1A1E` | `#CC6C65` | `#8D1A1E` | `#CC6C65` |
| `dangerPressed` | danger.10 | `#800613` | `#D97972` | `#800613` | `#D97972` | `#800613` | `#D97972` |
| `onDanger` | neutral.1 | `#FFFCFA` | `#16120E` | `#FDFDFA` | `#0E1413` | `#FFFCFE` | `#151115` |
| `dangerSoft` | danger.3 | `#FFE6E4` | `#381E1C` | `#FFE6E4` | `#381E1C` | `#FFE6E4` | `#381E1C` |
| `onDangerSoft` | danger.11 | `#750A12` | `#F39D95` | `#750A12` | `#F39D95` | `#750A12` | `#F39D95` |
| `dangerText` | danger.9 / danger.11 | `#8D1A1E` | `#F39D95` | `#8D1A1E` | `#F39D95` | `#8D1A1E` | `#F39D95` |
| `onMedia` | fixed | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `scrim` | fixed | `#100D09` | `#110C09` | `#0E0E09` | `#090F0E` | `#100C0F` | `#100C0F` |
<!-- END GENERATED -->
