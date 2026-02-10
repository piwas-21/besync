/**
 * BeSync Intention Badge Constants
 *
 * Centralized configuration for dating intention modes.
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
  label: string;
  shortLabel: string;
  color: string;
  bgColor: string;
}

export const INTENTION_CONFIG: Record<DatingMode, IntentionConfig> = {
  LONG_TERM_PARTNER: {
    icon: '💍',
    label: 'Life Partner',
    shortLabel: 'Life Partner',
    color: '#E040FB',
    bgColor: 'rgba(224, 64, 251, 0.15)',
  },
  LONG_TERM: {
    icon: '💜',
    label: 'Long-term Relationship',
    shortLabel: 'Long-term',
    color: '#7C4DFF',
    bgColor: 'rgba(124, 77, 255, 0.15)',
  },
  OPEN_TO_EITHER: {
    icon: '💙',
    label: 'Long-term, Open to Short',
    shortLabel: 'Open to Either',
    color: '#448AFF',
    bgColor: 'rgba(68, 138, 255, 0.15)',
  },
  SHORT_TERM: {
    icon: '⚡',
    label: 'Short-term, Open to Long',
    shortLabel: 'Short-term',
    color: '#FFD740',
    bgColor: 'rgba(255, 215, 64, 0.15)',
  },
  CASUAL: {
    icon: '🌊',
    label: 'Fun, Casual Dates',
    shortLabel: 'Casual',
    color: '#69F0AE',
    bgColor: 'rgba(105, 240, 174, 0.15)',
  },
  FIGURING_OUT: {
    icon: '🔮',
    label: 'Figuring It Out',
    shortLabel: 'Figuring Out',
    color: '#B388FF',
    bgColor: 'rgba(179, 136, 255, 0.15)',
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
