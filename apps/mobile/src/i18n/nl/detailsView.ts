import type { Translations } from '../types';
import type { detailsView as en } from '../en/detailsView';

export const detailsView: Translations<typeof en> = {
  'detailsView.interests': 'Interesses',
  'detailsView.livesIn': 'Woont in {city}',
  'detailsView.withField': '{field}: {value}',
  'detailsView.locationLabel': 'Locatie: {items}',
  'detailsView.location': 'Locatie',
  'detailsView.basics': 'Basis',
  'detailsView.lifestyle': 'Levensstijl',
  'detailsView.favorite': 'Dol op {interest}', // NL: owner check
  'detailsView.values': 'Eigenschappen die ik waardeer',
  'detailsView.causes': 'Doelen waar ik om geef',
};
