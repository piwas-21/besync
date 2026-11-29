import type { Translations } from '../types';
import type { photos as en } from '../en/photos';

export const photos: Translations<typeof en> = {
  'photos.photoLabel': 'Profielfoto {n}',
  'photos.main': 'Hoofdfoto',
  'photos.deleteLabel': 'Foto {n} van {total} verwijderen',
  'photos.moveLeft': 'Foto {n} naar links verplaatsen',
  'photos.moveRight': 'Foto {n} naar rechts verplaatsen',
  'photos.makeMain': 'Foto {n} als hoofdfoto instellen',
  'photos.addLabel': 'Een foto toevoegen',
  'photos.add': 'Foto toevoegen',
  'photos.counter': '{count}/{max} foto’s',
  'photos.addTitle': 'Foto toevoegen',
  'photos.addBody': 'Kies een bron',
  'photos.takePhoto': 'Foto maken',
  'photos.fromLibrary': 'Kies uit je bibliotheek',
  'photos.cancel': 'Annuleren',
  'photos.deleteTitle': 'Foto verwijderen',
  'photos.deleteBody': 'Deze foto van je profiel verwijderen?',
  'photos.delete': 'Verwijderen',
  'photos.errorTitle': 'Fout',
  'photos.loadFailed': 'Foto’s laden is niet gelukt.',
  'photos.uploadFailedTitle': 'Uploaden mislukt',
  'photos.uploadFailed': 'Uploaden is niet gelukt. Probeer het opnieuw.',
  'photos.deleteFailed': 'Foto verwijderen is niet gelukt.',
  'photos.primaryFailed': 'Hoofdfoto instellen is niet gelukt.',
  'photos.reorderFailed': 'Volgorde van de foto’s wijzigen is niet gelukt.',
  'photos.limitTitle': 'Maximum aantal foto’s',
  'photos.limitBody': 'Je kunt maximaal {max} foto’s toevoegen.',
  'photos.permissionTitle': 'Toestemming nodig',
  'photos.permissionCamera':
    'BeSync heeft toegang tot je camera nodig om een foto toe te voegen. Je kunt dit aanzetten in Instellingen.',
  'photos.permissionLibrary':
    'BeSync heeft toegang tot je fotobibliotheek nodig om een foto toe te voegen. Je kunt dit aanzetten in Instellingen.',
  'photos.openSettings': 'Instellingen openen',
};
