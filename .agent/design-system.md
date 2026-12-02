# Antigravity AI Kit — Design System

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Neuro-aesthetic design principles with anti-dopamine engineering  
> **Updated**: February 4, 2026

---

## Color Psychology

### Primary Palette

| Color           | Hex       | Usage                             | Psychological Effect         |
| --------------- | --------- | --------------------------------- | ---------------------------- |
| **Deep Purple** | `#7C3AED` | Primary actions, trust indicators | Trust, spirituality, premium |
| **Soft Violet** | `#A78BFA` | Secondary elements, hover states  | Calm, creativity             |
| **Warm Rose**   | `#F472B6` | Love/connection indicators        | Romance, warmth              |
| **Midnight**    | `#1E1B4B` | Dark backgrounds                  | Sophistication, depth        |
| **Ivory**       | `#FFFBEB` | Light backgrounds                 | Purity, openness             |

### Bioluminescent Palette (Focus Pulse / Night Mode)

| Color                   | Hex       | Usage                     | Psychological Effect     |
| :---------------------- | :-------- | :------------------------ | :----------------------- |
| **Deep Ocean**          | `#020617` | Primary dark background   | Void, mystery, depth     |
| **Bioluminescent Cyan** | `#0ea5e9` | Glow effects, Focus Pulse | Attention, calm energy   |
| **Electric Violet**     | `#8b5cf6` | Accent glows, resonance   | Spirituality, connection |

### Semantic Colors

| Purpose     | Light Mode | Dark Mode | Usage                  |
| ----------- | ---------- | --------- | ---------------------- |
| **Success** | `#10B981`  | `#34D399` | Matches, verifications |
| **Warning** | `#F59E0B`  | `#FBBF24` | Expiring items         |
| **Error**   | `#EF4444`  | `#F87171` | Errors, blocks         |
| **Info**    | `#3B82F6`  | `#60A5FA` | Tips, guidance         |

### Mood Mode (Time-Adaptive Palette)

The app color temperature automatically adjusts based on time of day:

| Time Period     | Theme        | Psychological Effect                                                 |
| --------------- | ------------ | -------------------------------------------------------------------- |
| **06:00-12:00** | Dawn/Morning | Warm, energizing tones → Hope, fresh start                           |
| **12:00-18:00** | Day          | Balanced, clear tones → Focus, clarity                               |
| **18:00-22:00** | Evening      | Soft violet/rose blend → Romance, connection                         |
| **22:00-06:00** | Night        | Deep midnight/bioluminescent → Mystery, intimacy, melatonin-friendly |

```css
/* Auto-detect and apply time-based theme */
:root[data-mood='night'] {
  --bg-primary: var(--color-midnight);
  --accent: var(--color-soft-violet);
  filter: saturate(0.9); /* Reduce blue light */
}
```

## Animation Principles

### Timing Guidelines

| Type           | Duration | Easing                       | Use Case                 |
| -------------- | -------- | ---------------------------- | ------------------------ |
| **Micro**      | 150ms    | ease-out                     | Button states, toggles   |
| **Standard**   | 300ms    | ease-in-out                  | Card transitions, modals |
| **Emphasis**   | 500ms    | cubic-bezier(0.4, 0, 0.2, 1) | Important reveals        |
| **Deliberate** | 800ms+   | spring                       | Match animations         |

### Anti-Dopamine Animation Rules

1. **No rapid-fire animations** - Minimum 300ms between sequential animations
2. **No infinite loops** - All animations must have clear start/end
3. **Subtle over flashy** - Prefer opacity/transform over color flashing
4. **Purposeful motion** - Every animation must have meaning

```css
/* Preferred: Calming fade */
.connection-made {
  animation: gentle-pulse 2s ease-in-out;
}

/* Avoided: Attention grab */
.connection-made {
  animation: flash 0.2s linear infinite; /* ❌ REJECTED */
}
```

---

## Typography

### Font Stack

```css
:root {
  --font-display: 'Outfit', system-ui, sans-serif; /* Headlines */
  --font-body: 'Inter', system-ui, sans-serif; /* Body text */
  --font-mono: 'JetBrains Mono', monospace; /* Code */
}
```

### Scale (Mobile-first)

| Token         | Size | Weight | Usage                |
| ------------- | ---- | ------ | -------------------- |
| `--text-xs`   | 12px | 400    | Captions, timestamps |
| `--text-sm`   | 14px | 400    | Secondary text       |
| `--text-base` | 16px | 400    | Body text            |
| `--text-lg`   | 18px | 500    | Emphasis             |
| `--text-xl`   | 20px | 600    | Subheadings          |
| `--text-2xl`  | 24px | 700    | Headings             |
| `--text-3xl`  | 30px | 700    | Page titles          |
| `--text-4xl`  | 36px | 800    | Hero text            |

---

## Spacing System

```css
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;
  --space-16: 64px;
}
```

---

## Component Patterns

### Interaction States

```css
/* Button Example */
.btn-primary {
  background: var(--color-deep-purple);
  transition: all 300ms ease-in-out;
}

.btn-primary:hover {
  background: var(--color-soft-violet);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(124, 58, 237, 0.3);
}

.btn-primary:active {
  transform: translateY(0);
}

.btn-primary:focus-visible {
  outline: 2px solid var(--color-soft-violet);
  outline-offset: 2px;
}
```

### Card Patterns

```css
.connection-card {
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.05));
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  transition: transform 300ms ease-in-out;
}

.connection-card:hover {
  transform: scale(1.02);
}
```

---

## Accessibility Standards

### Requirements

- **WCAG 2.1 AA** minimum compliance
- **Color contrast**: 4.5:1 for normal text, 3:1 for large text
- **Focus indicators**: Always visible, never removed
- **Touch targets**: Minimum 44x44px
- **Motion**: Respect `prefers-reduced-motion`

### Implementation

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## Iconography

### Style Guidelines

- **Weight**: 1.5px stroke (consistent with Inter font)
- **Size**: 20px default, 16px compact, 24px emphasis
- **Style**: Outlined, rounded corners
- **Preferred Libraries**: Lucide React, Heroicons

### Semantic Icons

| Action        | Icon          | Color   |
| ------------- | ------------- | ------- |
| Match/Connect | Heart         | Rose    |
| Message       | MessageCircle | Purple  |
| Verified      | BadgeCheck    | Success |
| Premium       | Crown         | Gold    |
| Safety        | Shield        | Info    |

---

## Sound Design (Future Phase)

### Principles

1. **Non-intrusive**: Never startle the user
2. **Meaningful**: Each sound has clear semantic meaning
3. **Optional**: Always respect system sound settings
4. **Harmonious**: All sounds in same key/scale

### Sound Types

| Event            | Sound Character       | Duration |
| ---------------- | --------------------- | -------- |
| Match            | Soft chime, ascending | 800ms    |
| Message received | Gentle ping           | 200ms    |
| Action success   | Subtle confirmation   | 150ms    |
| Error            | Low tone              | 300ms    |

---

## Haptic Feedback (Mobile)

### Patterns

| Action       | Haptic Type | Intensity      | Notes                                          |
| ------------ | ----------- | -------------- | ---------------------------------------------- |
| Connect/Like | Success     | Medium         | Single pulse                                   |
| Skip/Pass    | Light tap   | Light          | Dismissive feel                                |
| Match made   | Celebration | Heavy + Medium | **Heartbeat rhythm** (lub-dub pattern, 80 BPM) |
| Block        | Error       | Heavy          | Weighted, final                                |
| Menu open    | Selection   | Light          | Subtle confirmation                            |

> **Design Philosophy**: Match haptics should feel like a heartbeat (lub-dub), not a slot machine win. The rhythm should be calming and organic, reinforcing the emotional connection.

---

## Anti-Patterns (Never Use)

| Pattern                            | Reason              | Alternative                     |
| ---------------------------------- | ------------------- | ------------------------------- |
| ❌ Infinite scroll                 | Dopamine addiction  | Paginated, intentional browsing |
| ❌ Pull-to-refresh animation       | Slot machine effect | Manual refresh button           |
| ❌ Notification badges with counts | Anxiety inducing    | Dot indicators only             |
| ❌ Celebration confetti            | Gamification        | Subtle glow/pulse               |
| ❌ Progress bars for engagement    | Manipulation        | Clear, honest metrics           |
| ❌ Streak counters                 | Addiction loop      | Quality indicators              |
