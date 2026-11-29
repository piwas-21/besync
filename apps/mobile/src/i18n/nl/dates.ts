import type { Translations } from '../types';
import type { dates as en } from '../en/dates';

export const dates: Translations<typeof en> = {
  'dates.error.availabilityDateLimit':
    'Je kunt maximaal 10 verschillende avonden per dag kiezen. Probeer het morgen opnieuw.',
  'dates.push.fallbackName': 'Je match',
};
