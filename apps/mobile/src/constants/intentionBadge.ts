/**
 * BeSync Intention Badge Constants
 *
 * Centralized configuration for dating intention modes (icon and order; colours come from the
 * design tokens, texts from the dictionary).
 * Used by IntentionBadge component, EditProfileScreen, IntentionStep, etc.
 */

export type DatingMode =
  | 'LONG_TERM_PARTNER'
  | 'LONG_TERM'
  | 'OPEN_TO_EITHER'
  | 'SHORT_TERM'
  | 'CASUAL'
  | 'FIGURING_OUT';

export interface IntentionConfig {
  icon: string;
  /** English text for the one non-UI consumer (features/discover/whyYouTwo, T-090); screens use the `onboarding.intention.*` / `editProfile.intention.*` keys. */
  label: string;
}

export const INTENTION_CONFIG: Record<DatingMode, IntentionConfig> = {
  LONG_TERM_PARTNER: {
    icon: '💍',
    label: 'Life Partner',
  },
  LONG_TERM: {
    icon: '💜',
    label: 'Long-term Relationship',
  },
  OPEN_TO_EITHER: {
    icon: '💙',
    label: 'Long-term, Open to Short',
  },
  SHORT_TERM: {
    icon: '⚡',
    label: 'Short-term, Open to Long',
  },
  CASUAL: {
    icon: '🌊',
    label: 'Fun, Casual Dates',
  },
  FIGURING_OUT: {
    icon: '🔮',
    label: 'Figuring It Out',
  },
};

/** Ordered array for pickers and selectors */
export const INTENTION_OPTIONS: { value: DatingMode; config: IntentionConfig }[] = [
  { value: 'LONG_TERM_PARTNER', config: INTENTION_CONFIG.LONG_TERM_PARTNER },
  { value: 'LONG_TERM', config: INTENTION_CONFIG.LONG_TERM },
  { value: 'OPEN_TO_EITHER', config: INTENTION_CONFIG.OPEN_TO_EITHER },
  { value: 'SHORT_TERM', config: INTENTION_CONFIG.SHORT_TERM },
  { value: 'CASUAL', config: INTENTION_CONFIG.CASUAL },
  { value: 'FIGURING_OUT', config: INTENTION_CONFIG.FIGURING_OUT },
];
