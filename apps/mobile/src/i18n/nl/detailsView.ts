import type { Translations } from '../types';
import type { detailsView as en } from '../en/detailsView';

export const detailsView: Translations<typeof en> = {
  'detailsView.interests': 'Interesses',
  'detailsView.withField': '{field}: {value}',
  'detailsView.basics': 'Basis',
  'detailsView.lifestyle': 'Levensstijl',
  'detailsView.favorite': 'Dol op {interest}', // NL: owner check
  'detailsView.values': 'Eigenschappen die ik waardeer',
  'detailsView.causes': 'Doelen waar ik om geef',
};
