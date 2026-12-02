---
description: Comprehensive UI/UX design workflow with style selection
---

# /ui-ux-pro-max Workflow

> **Purpose**: Create premium, polished UI designs with guided style selection  
> **Triggers**: New feature UI, redesigns, visual polish

---

## Overview

This workflow guides you through creating professional UI implementations using curated design styles, color palettes, and typography choices.

---

## Step 1: Style Selection

Choose a design style that matches the project/feature context:

### Available Styles

| Category       | Styles                                            |
| :------------- | :------------------------------------------------ |
| **Minimalist** | Clean, Swiss, Nordic, Zen, Essential              |
| **Modern**     | Glassmorphism, Neumorphism, Material, Flat, Metro |
| **Bold**       | Brutalist, Maximalist, Pop Art, Retro, Vaporwave  |
| **Nature**     | Organic, Botanical, Earth Tones, Ocean, Forest    |
| **Tech**       | Cyberpunk, Dark Mode, Neon, Terminal, Sci-Fi      |
| **Elegant**    | Luxury, Art Deco, Victorian, Classic, Timeless    |
| **Playful**    | Cartoon, Geometric, Memphis, Candy, Kawaii        |

**BeSync Default**: Nordic + Earth Tones (Anti-Dopamine compliant)

---

## Step 2: Color Palette Selection

### Curated Palettes

#### Warm & Inviting (BeSync Primary)

```css
--primary: #e8c547; /* Gold */
--secondary: #3d2914; /* Deep Brown */
--background: #f5f5f0; /* Warm Cream */
--text: #1a1a1a; /* Near Black */
--accent: #c4a535; /* Darker Gold */
```

#### Cool & Professional

```css
--primary: #3b82f6; /* Blue */
--secondary: #1e40af; /* Dark Blue */
--background: #f8fafc; /* Cool Gray */
--text: #1e293b; /* Slate */
--accent: #60a5fa; /* Light Blue */
```

#### Dark Mode

```css
--primary: #e8c547; /* Gold */
--secondary: #c4a535; /* Darker Gold */
--background: #0f0f0f; /* Near Black */
--surface: #1a1a1a; /* Dark Gray */
--text: #f5f5f0; /* Cream */
```

---

## Step 3: Typography Selection

### Font Pairings

| Style             | Headings           | Body            |
| :---------------- | :----------------- | :-------------- |
| **Modern Sans**   | Inter              | Inter           |
| **Classic Serif** | Playfair Display   | Source Sans Pro |
| **Tech**          | Space Grotesk      | IBM Plex Mono   |
| **Elegant**       | Cormorant Garamond | Lato            |
| **Bold**          | Archivo Black      | Work Sans       |

**BeSync Choice**: Inter (headings + body) - Clean, readable, modern

---

## Step 4: Component Design

### Button Variants

```tsx
// Primary Action
<Button variant="primary" size="lg">
  Get Started
</Button>

// Secondary Action
<Button variant="secondary" size="md">
  Learn More
</Button>

// Ghost/Subtle
<Button variant="ghost" size="sm">
  Back
</Button>

// Destructive
<Button variant="destructive">
  Delete Account
</Button>
```

### Card Pattern

```tsx
<Card className="premium-card">
  <Card.Image src={imageUrl} alt="Description" />
  <Card.Content>
    <Card.Title>Feature Title</Card.Title>
    <Card.Description>Brief description of the feature.</Card.Description>
  </Card.Content>
  <Card.Footer>
    <Button variant="primary">Action</Button>
  </Card.Footer>
</Card>
```

### Input Pattern

```tsx
<FormField>
  <Label htmlFor="email">Email Address</Label>
  <Input id="email" type="email" placeholder="you@example.com" error={errors.email} />
  {errors.email && <ErrorMessage>{errors.email}</ErrorMessage>}
</FormField>
```

---

## Step 5: Animation & Micro-interactions

### Transition Standards

```css
/* Default transition */
--transition-fast: 150ms;
--transition-normal: 300ms;
--transition-slow: 500ms;

/* Easing */
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);
--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
```

### Common Animations

```css
/* Fade in */
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Scale on hover */
.hover-scale {
  transition: transform var(--transition-fast) var(--ease-out);
}
.hover-scale:hover {
  transform: scale(1.02);
}

/* Subtle pulse (for notifications) */
@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}
```

---

## Step 6: Responsive Implementation

### Breakpoint System

```css
/* Mobile first */
/* Base: 0 - 640px */

/* Tablet */
@media (min-width: 640px) {
}

/* Desktop */
@media (min-width: 1024px) {
}

/* Large screens */
@media (min-width: 1280px) {
}
```

### Responsive Patterns

```tsx
// Responsive grid
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
  {items.map(item => <Card key={item.id} {...item} />)}
</div>

// Stack to row
<div className="flex flex-col md:flex-row gap-4">
  <Sidebar />
  <MainContent />
</div>
```

---

## Step 7: BeSync Anti-Dopamine Compliance

### ✅ Requirements

| Requirement           | Implementation            |
| :-------------------- | :------------------------ |
| No infinite scroll    | Fixed pagination          |
| No auto-play          | User-initiated media      |
| Calm colors           | Earth tones, warm palette |
| Clear stopping points | Defined sections          |
| Mindful animations    | Subtle, purposeful only   |

### ❌ Avoid

- Gamification elements (streaks, points)
- Notification badges with counts
- Bright, flashy animations
- "Pull to refresh" addictive patterns
- Social proof numbers (likes, views)

---

## Design Checklist

### Visual Quality

- [ ] Consistent spacing (8px grid)
- [ ] Color contrast AA compliant
- [ ] Typography hierarchy clear
- [ ] Icons consistent style
- [ ] Images optimized

### Interaction Quality

- [ ] Hover states defined
- [ ] Focus states visible
- [ ] Loading states implemented
- [ ] Error states designed
- [ ] Empty states designed

### Responsive Quality

- [ ] Mobile layout works
- [ ] Tablet layout works
- [ ] Desktop layout works
- [ ] Touch targets 44px minimum

---

## Related Resources

- Load skill: `.agent/skills/frontend-design/SKILL.md`
- See BeSync design system: `.agent/design-system.md`
- See product identity: `.agent/product.md`
