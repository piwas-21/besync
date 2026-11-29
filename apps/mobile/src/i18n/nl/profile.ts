import type { Translations } from '../types';
import type { profile as en } from '../en/profile';

// Stub from T-076 part A: the part that owns this namespace replaces the file.
export const profile: Translations<typeof en> = {
  'profile.stub': 'Tijdelijk',
};
