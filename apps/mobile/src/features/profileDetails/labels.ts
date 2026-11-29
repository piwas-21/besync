import { t, type TranslationKey } from '../../i18n';
import { en } from '../../i18n/dictionary';
import type { EnumField, SensitiveField } from './types';

/** Emoji shown next to an interest label. Decorative only: never part of an accessibility label. */
const INTEREST_EMOJI: Readonly<Record<string, string>> = {
  hiking: '🥾',
  camping: '⛺',
  cycling: '🚲',
  beach: '🏖️',
  gardening: '🌱',
  road_trips: '🚗',
  running: '🏃',
  gym: '🏋️',
  yoga: '🧘',
  football: '⚽',
  tennis: '🎾',
  swimming: '🏊',
  dancing: '💃',
  cooking: '🍳',
  baking: '🥐',
  coffee: '☕',
  wine: '🍷',
  craft_beer: '🍺',
  street_food: '🌮',
  restaurants: '🍽️',
  museums: '🏛️',
  live_music: '🎶',
  cinema: '🎬',
  theatre: '🎭',
  reading: '📚',
  photography: '📷',
  festivals: '🎪',
  board_games: '🎲',
  video_games: '🎮',
  series: '📺',
  pets: '🐾',
  diy: '🔨',
  meditation: '🕯️',
  volunteering: '🤝',
  sustainability: '♻️',
  spirituality: '✨',
  personal_growth: '🌿',
  entrepreneurship: '💡',
  language_learning: '🗣️',
  family_time: '👨‍👩‍👧',
};

/** "TRYING_TO_QUIT" / "road_trips" -> "Trying to quit" / "Road trips": for keys this build does not know. */
export function humanizeKey(key: string): string {
  const words = key.replace(/_/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const hasKey = (key: string): key is TranslationKey => Object.prototype.hasOwnProperty.call(en, key);

/** Translated text for a dynamic key, or the fallback when this build has no such key. */
function lookup(key: string, fallback: string): string {
  return hasKey(key) ? t(key) : fallback;
}

/** Label of a single-choice value (education, habits, kids, star sign, religion, politics). */
export function optionLabel(field: EnumField | SensitiveField, value: string): string {
  return lookup(`profileOptions.${field}.${value}`, humanizeKey(value));
}

/** Title of a details field ("Height", "Family plans", ...). */
export function fieldLabel(
  field: EnumField | SensitiveField | 'heightCm' | 'jobTitle' | 'homeCity' | 'languages' | 'interests' | 'lookingFor',
): string {
  return t(`profileOptions.field.${field}` as TranslationKey);
}

export function interestLabel(key: string): string {
  return lookup(`profileOptions.interest.${key}`, humanizeKey(key));
}

/** Emoji for an interest, or null for a key this build does not know. */
export function interestEmoji(key: string): string | null {
  return INTEREST_EMOJI[key] ?? null;
}

export function interestCategoryLabel(category: string): string {
  return lookup(`profileOptions.interestCategory.${category}`, humanizeKey(category));
}

export function lookingForLabel(key: string): string {
  return lookup(`profileOptions.lookingFor.${key}`, humanizeKey(key));
}

/** Language name in the app language; an unknown ISO code shows as the code in capitals. */
export function languageLabel(code: string): string {
  return lookup(`profileOptions.language.${code.toLowerCase()}`, code.toUpperCase());
}
