import type { Translations } from '../types';
import type { photos as en } from '../en/photos';

export const photos: Translations<typeof en> = {
  'photos.takePhoto': 'Foto maken',
  'photos.fromLibrary': 'Kies uit je bibliotheek',
  'photos.cancel': 'Annuleren',
  'photos.limitTitle': 'Maximum aantal foto’s',
  'photos.limitBody': 'Je kunt maximaal {max} foto’s toevoegen.',
  'photos.permissionTitle': 'Toestemming nodig',
  'photos.permissionCamera':
    'BeSync heeft toegang tot je camera nodig om een foto toe te voegen. Je kunt dit aanzetten in Instellingen.',
  'photos.permissionLibrary':
    'BeSync heeft toegang tot je fotobibliotheek nodig om een foto toe te voegen. Je kunt dit aanzetten in Instellingen.',
  'photos.openSettings': 'Instellingen openen',
};
