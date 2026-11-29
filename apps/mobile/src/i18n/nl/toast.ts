import type { Translations } from '../types';
import type { toast as en } from '../en/toast';

export const toast: Translations<typeof en> = {
  'toast.genericError': 'Er ging iets mis. Probeer het opnieuw.',
  'toast.saved': 'Opgeslagen.',
};
