# Frontend Design Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: UI/UX patterns and React/React Native design systems  
> **Updated**: February 5, 2026

---

## Overview

This skill provides UI/UX design patterns, React component architecture, and styling guidelines for web and mobile applications. Aligned with BeSync's Anti-Dopamine design philosophy.

---

## Design System Architecture

### Token Hierarchy

```
Design Tokens
├── Primitives        (Raw values: colors, sizes)
├── Semantic          (Intent: primary, error, surface)
└── Component         (Specific: button-bg, card-border)
```

### CSS Custom Properties (Web)

```css
:root {
  /* Primitives */
  --color-neutral-100: #f5f5f0;
  --color-neutral-900: #1a1a1a;
  --color-brand-500: #e8c547;

  /* Semantic */
  --color-primary: var(--color-brand-500);
  --color-background: var(--color-neutral-100);
  --color-text: var(--color-neutral-900);

  /* Spacing Scale */
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 16px;
  --space-lg: 24px;
  --space-xl: 32px;

  /* Typography Scale */
  --font-size-xs: 0.75rem; /* 12px */
  --font-size-sm: 0.875rem; /* 14px */
  --font-size-base: 1rem; /* 16px */
  --font-size-lg: 1.125rem; /* 18px */
  --font-size-xl: 1.25rem; /* 20px */
  --font-size-2xl: 1.5rem; /* 24px */

  /* Border Radius */
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 16px;
  --radius-full: 9999px;
}
```

### React Native Theming

```typescript
// theme.ts
export const theme = {
  colors: {
    primary: '#E8C547',
    background: '#F5F5F0',
    text: '#1A1A1A',
    textSecondary: '#666666',
    error: '#DC2626',
    success: '#16A34A',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
  },
  typography: {
    h1: { fontSize: 32, fontWeight: '700' as const },
    h2: { fontSize: 24, fontWeight: '600' as const },
    body: { fontSize: 16, fontWeight: '400' as const },
    caption: { fontSize: 12, fontWeight: '400' as const },
  },
  borderRadius: {
    sm: 4,
    md: 8,
    lg: 16,
    full: 9999,
  },
} as const;
```

---

## Component Architecture

### Atomic Design Pattern

```
atoms/          (Button, Input, Icon, Text)
molecules/      (FormField, SearchBar, Avatar)
organisms/      (Header, ProfileCard, MatchList)
templates/      (AuthLayout, MainLayout)
pages/          (LoginScreen, ProfileScreen)
```

### Component Structure

```typescript
// components/Button/Button.tsx
import { ButtonProps } from './Button.types';
import styles from './Button.module.css';

export function Button({
  variant = 'primary',
  size = 'medium',
  isLoading = false,
  disabled = false,
  children,
  onClick,
  ...props
}: ButtonProps) {
  const className = `
    ${styles.button}
    ${styles[variant]}
    ${styles[size]}
    ${isLoading ? styles.loading : ''}
  `.trim();

  return (
    <button
      className={className}
      disabled={disabled || isLoading}
      onClick={onClick}
      {...props}
    >
      {isLoading ? <Spinner size={size} /> : children}
    </button>
  );
}
```

### Compound Component Pattern

```typescript
// components/Card/index.tsx
function Card({ children }: { children: React.ReactNode }) {
  return <div className={styles.card}>{children}</div>;
}

function CardHeader({ children }: { children: React.ReactNode }) {
  return <div className={styles.header}>{children}</div>;
}

function CardBody({ children }: { children: React.ReactNode }) {
  return <div className={styles.body}>{children}</div>;
}

Card.Header = CardHeader;
Card.Body = CardBody;

export { Card };

// Usage
<Card>
  <Card.Header>Profile</Card.Header>
  <Card.Body>Content here</Card.Body>
</Card>
```

---

## React Patterns

### Custom Hooks

```typescript
// hooks/useAuth.ts
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChange((user) => {
      setUser(user);
      setIsLoading(false);
    });
    return unsubscribe;
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    return authService.login(email, password);
  }, []);

  const logout = useCallback(async () => {
    return authService.logout();
  }, []);

  return { user, isLoading, login, logout };
}
```

### Error Boundary

```typescript
class ErrorBoundary extends Component<Props, State> {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    // Send to error tracking service
  }

  render() {
    if (this.state.hasError) {
      return <ErrorFallback error={this.state.error} />;
    }
    return this.props.children;
  }
}
```

### State Management Patterns

```typescript
// Context for global state
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const auth = useProvideAuth();
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuthContext() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }
  return context;
}
```

---

## Responsive Design

### Mobile-First Breakpoints

```css
/* Base: Mobile first */
.container {
  padding: var(--space-md);
}

/* Tablet: 768px+ */
@media (min-width: 48em) {
  .container {
    padding: var(--space-lg);
  }
}

/* Desktop: 1024px+ */
@media (min-width: 64em) {
  .container {
    max-width: 1200px;
    margin: 0 auto;
  }
}
```

### Container Queries (Modern)

```css
.card-container {
  container-type: inline-size;
}

@container (min-width: 400px) {
  .card {
    display: grid;
    grid-template-columns: 1fr 2fr;
  }
}
```

---

## Accessibility

### WCAG 2.1 AA Checklist

- [ ] Color contrast ratio ≥ 4.5:1 (text), ≥ 3:1 (large text)
- [ ] All interactive elements keyboard accessible
- [ ] Focus indicators visible
- [ ] Alt text for all images
- [ ] Form labels associated with inputs
- [ ] Error messages descriptive and linked to fields

### Accessible Components

```typescript
// Accessible button with ARIA
<button
  aria-label={ariaLabel || undefined}
  aria-pressed={isToggle ? isPressed : undefined}
  aria-expanded={hasMenu ? isExpanded : undefined}
  aria-busy={isLoading}
  disabled={disabled || isLoading}
>
  {children}
</button>

// Accessible form field
<div className={styles.formField}>
  <label htmlFor={id}>{label}</label>
  <input
    id={id}
    aria-invalid={!!error}
    aria-describedby={error ? `${id}-error` : undefined}
    {...inputProps}
  />
  {error && <span id={`${id}-error`} role="alert">{error}</span>}
</div>
```

---

## Animation Guidelines

### Performance-First Animations

```css
/* ✅ Use transform and opacity (GPU accelerated) */
.fade-in {
  animation: fadeIn 300ms ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* ❌ Avoid animating layout properties */
@keyframes badAnimation {
  from {
    width: 0;
    height: 0;
  } /* Causes layout thrashing */
  to {
    width: 100%;
    height: 100%;
  }
}
```

### Reduced Motion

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

### React Native Animations

```typescript
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring
} from 'react-native-reanimated';

function AnimatedCard() {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    scale.value = withSpring(0.95, {}, () => {
      scale.value = withSpring(1);
    });
  };

  return (
    <Animated.View style={animatedStyle}>
      <Pressable onPress={handlePress}>
        <CardContent />
      </Pressable>
    </Animated.View>
  );
}
```

---

## BeSync-Specific Design Principles

### Anti-Dopamine UI Guidelines

| ✅ DO                 | ❌ DON'T           |
| :-------------------- | :----------------- |
| Fixed pagination      | Infinite scroll    |
| Intentional actions   | Auto-play anything |
| Clear stopping points | Gamification loops |
| Mindful notifications | Notification spam  |
| Quality connections   | Quantity metrics   |

### Bio-Mimicry UI

- Use organic shapes and warm colors
- Avoid harsh contrasts and flashy animations
- Design for calm, focused interaction
- Encourage real-world connection

### Focus Pulse Design

```typescript
// Connection quality indicator, not engagement metrics
<ConnectionQuality
  alignmentScore={85}
  label="High alignment with shared values"
  showDetails={false} // Don't gamify
/>
```

### Color Palette (BeSync Identity)

```css
:root {
  /* Primary: Warm Gold */
  --besync-gold: #e8c547;
  --besync-gold-light: #f5e6a3;
  --besync-gold-dark: #c4a535;

  /* Secondary: Deep Brown */
  --besync-brown: #3d2914;

  /* Background: Warm Cream */
  --besync-cream: #f5f5f0;

  /* Text */
  --besync-text-primary: #1a1a1a;
  --besync-text-secondary: #666666;
}
```

---

## Quick Reference

| Pattern | Usage |
|:--------|:------|
| Atomic Design | Atoms  Molecules  Organisms |
| Custom Hooks | `use` prefix for logic extraction |
| Context | Global state (auth, theme) |
| Error Boundary | Graceful error handling |

### Component Structure
```tsx
// ComponentName.tsx
export function ComponentName({ prop1, prop2 }: Props) {
  const [state, setState] = useState();
  return <View style={styles.container}>...</View>;
}
```
