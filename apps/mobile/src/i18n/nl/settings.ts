import type { Translations } from '../types';
import type { settings as en } from '../en/settings';

// Stub from T-076 part A: the part that owns this namespace replaces the file.
export const settings: Translations<typeof en> = {
  'settings.stub': 'Tijdelijk',
};
