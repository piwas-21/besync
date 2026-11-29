import type { Translations } from '../types';
import type { dates as en } from '../en/dates';

export const dates: Translations<typeof en> = {
  'dates.error.availabilityDateLimit':
    'Je kunt maximaal 10 verschillende avonden per dag kiezen. Probeer het morgen opnieuw.',
  'dates.push.fallbackName': 'Je match',
  'dates.error.availabilityLimit': 'Je kunt je avonden 3 keer per dag aanpassen. Probeer het morgen opnieuw.',
  'dates.error.dateNotInOverlap': 'Die avond is niet meer vrij voor jullie allebei. Kies een andere.',
  'dates.error.planNotOpen': 'Dit plan is ondertussen veranderd. Hier is de laatste stand.',
  'dates.error.onlyOtherCanAnswer': 'Alleen de ander kan op dit plan reageren.',
  'dates.error.conversationClosed': 'Deze chat is gesloten, dus hier kan geen date meer worden gepland.',
  'dates.cancelReason.somethingCameUp': 'Er kwam iets tussen',
  'dates.cancelReason.reschedule': 'Kunnen we een andere dag kiezen?',
  'dates.cancelReason.notFeelingIt': 'Ik voel het niet',
};
