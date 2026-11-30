import type { Translations } from '../types';
import type { detailsEdit as en } from '../en/detailsEdit';

export const detailsEdit: Translations<typeof en> = {
  'detailsEdit.menu.label': 'Jouw gegevens',
  'detailsEdit.menu.hint': 'Lengte, werk, interesses en meer',
  'detailsEdit.title': 'Jouw gegevens',
  'detailsEdit.subtitle': 'Alles hier is vrijwillig. Deel wat je anderen wilt laten weten.',
  'detailsEdit.loading': 'Je gegevens worden geladen',
  'detailsEdit.loadFailed': 'We konden je gegevens niet laden. Probeer het opnieuw.',
  'detailsEdit.retry': 'Probeer opnieuw',
  'detailsEdit.save': {
    one: '{count} wijziging opslaan',
    other: '{count} wijzigingen opslaan',
  },
  'detailsEdit.noChanges': 'Geen wijzigingen',
  'detailsEdit.discard.title': 'Wijzigingen weggooien?',
  'detailsEdit.discard.message': 'Je wijzigingen worden niet opgeslagen.',
  'detailsEdit.discard.keep': 'Verder bewerken',
  'detailsEdit.discard.confirm': 'Weggooien',
  'detailsEdit.saveFailed': 'We konden je gegevens niet opslaan. Probeer het opnieuw.',
  'detailsEdit.saveInvalid': 'Sommige gegevens konden niet worden opgeslagen. Controleer ze en probeer het opnieuw.', // NL: native-speaker check
  'detailsEdit.saveInvalidFields': 'Deze gegevens konden niet worden opgeslagen: {fields}. Controleer ze en probeer het opnieuw.', // NL: native-speaker check
  'detailsEdit.close': 'Sluiten',
  'detailsEdit.done': 'Klaar',
  'detailsEdit.counter': '{count}/{max}',

  'detailsEdit.section.basics': 'De basis',
  'detailsEdit.section.lifestyle': 'Levensstijl',
  'detailsEdit.section.family': 'Gezin',
  'detailsEdit.section.about': 'Meer over jou',

  'detailsEdit.height.placeholder': 'Bijvoorbeeld 178',
  'detailsEdit.height.invalid': 'Vul een heel getal in tussen {min} en {max} cm.',
  'detailsEdit.job.placeholder': 'Wat doe je?',
  'detailsEdit.city.placeholder': 'Waar woon je?',

  'detailsEdit.clear': 'Wissen',
  'detailsEdit.clear.a11y': '{field} wissen',
  'detailsEdit.limit.reached': 'Meer kan niet ({max} is het maximum). Haal er eerst een weg om een andere te kiezen.',
  'detailsEdit.limit.disabledHint': 'Maximum bereikt. Haal eerst een andere keuze weg.',

  'detailsEdit.interests.hint': 'Kies maximaal {max} dingen waar je van houdt.',
  'detailsEdit.lookingFor.hint': 'Kies maximaal {max} eigenschappen die je waardeert in een partner.',
  'detailsEdit.languages.hint': 'Kies maximaal {max} talen die je spreekt.',
  'detailsEdit.languages.add': 'Talen toevoegen',
  'detailsEdit.languages.sheetTitle': 'Talen die je spreekt',
  'detailsEdit.languages.searchLabel': 'Zoek talen',
  'detailsEdit.languages.searchPlaceholder': 'Zoeken',
  'detailsEdit.languages.none': 'Geen taal gevonden.',
  'detailsEdit.languages.remove': '{name} verwijderen',

  'detailsEdit.private.row.title': 'Religie en politiek',
  'detailsEdit.private.row.hint': 'Vrijwillig en gevoelig. Alleen gedeeld als jij dat wilt.',

  'detailsEdit.sensitive.title': 'Religie en politiek',
  'detailsEdit.sensitive.intro':
    'Dit is gevoelige informatie. Het is helemaal vrijwillig en jij bepaalt of iemand het ziet.',
  'detailsEdit.sensitive.loadFailed': 'We konden dit niet laden. Probeer het opnieuw.',
  'detailsEdit.sensitive.notSet': 'Niet gedeeld',
  'detailsEdit.sensitive.stateVisible': '{value}. Zichtbaar op je profiel.',
  'detailsEdit.sensitive.stateHidden': '{value}. Verborgen op je profiel.',
  'detailsEdit.sensitive.stateNeverShown': '{value}. Opgeslagen, nooit zichtbaar voor anderen.',
  'detailsEdit.sensitive.add': 'Toevoegen',
  'detailsEdit.sensitive.add.a11y': '{field} toevoegen',
  'detailsEdit.sensitive.change': 'Wijzigen',
  'detailsEdit.sensitive.change.a11y': '{field} wijzigen',
  'detailsEdit.sensitive.remove': 'Verwijderen',
  'detailsEdit.sensitive.remove.a11y': '{field} verwijderen',
  'detailsEdit.sensitive.pick.title': 'Jouw {field}',
  'detailsEdit.sensitive.pick.hint': 'Kies een optie, of sla dit over door te sluiten zonder op te slaan.',
  'detailsEdit.sensitive.visible.label': 'Toon dit op mijn profiel',
  'detailsEdit.sensitive.visible.hint': 'Standaard uit. Anderen zien het alleen als je dit aanzet.',
  'detailsEdit.sensitive.neverShown':
    '"Zeg ik liever niet" wordt voor jou bewaard, maar nooit aan iemand getoond.',
  'detailsEdit.sensitive.continue': 'Verder',
  'detailsEdit.sensitive.cancel': 'Annuleren',
  'detailsEdit.sensitive.saveFailed': 'Je keuze is misschien niet opgeslagen. Probeer het opnieuw, of open dit scherm later om het te controleren.',
  'detailsEdit.sensitive.stateUnknown': 'We kunnen nu niet controleren wat er is opgeslagen. Open dit scherm later opnieuw om het te zien.',
  'detailsEdit.sensitive.removeFailed': 'Dit is misschien niet verwijderd. Probeer het opnieuw, of open dit scherm later om het te controleren.',

  'detailsEdit.consent.title': 'Voordat we dit opslaan',
  'detailsEdit.consent.lead':
    'Religie en politieke voorkeur zijn bijzondere persoonsgegevens. We bewaren ze alleen als jij daarmee instemt.',
  'detailsEdit.consent.point.optional': 'Het is vrijwillig. Je kunt het overslaan en alles in BeSync gewoon gebruiken.',
  'detailsEdit.consent.point.hidden':
    'Het is standaard verborgen. Anderen zien het alleen als je ervoor kiest het te tonen.',
  'detailsEdit.consent.point.remove':
    'Je kunt het op elk moment verwijderen, en daarmee trek je ook je toestemming in.',
  'detailsEdit.consent.summary': 'Je staat op het punt dit op te slaan: {field}: {value}.',
  'detailsEdit.consent.shown': 'Het wordt zichtbaar op je profiel.',
  'detailsEdit.consent.notShown': 'Het wordt niet zichtbaar op je profiel.',
  'detailsEdit.consent.agree': 'Ik ga akkoord, opslaan',
  'detailsEdit.consent.back': 'Terug',

  'detailsEdit.removeConfirm.title': '{field} verwijderen?',
  'detailsEdit.removeConfirm.body':
    'We wissen het van je profiel en trekken je toestemming in. Je kunt het later opnieuw toevoegen.',
  'detailsEdit.removeConfirm.confirm': 'Verwijderen',
  'detailsEdit.removeConfirm.cancel': 'Bewaren',

  'detailsEdit.onboarding.interests.title': 'Waar hou jij van?',
  'detailsEdit.onboarding.interests.hint': 'Kies er maximaal {max}. Zo hebben mensen iets om mee te beginnen.',
  'detailsEdit.onboarding.interests.continueEmpty': 'Verder zonder interesses',
  'detailsEdit.onboarding.family.title': 'Toekomstplannen met kinderen',
  'detailsEdit.onboarding.family.hint': 'Eerlijke antwoorden besparen iedereen tijd. Je kunt dit altijd aanpassen.',
  'detailsEdit.onboarding.family.continueEmpty': 'Verder zonder antwoord',
  'detailsEdit.onboarding.languages.title': 'Welke talen spreek je?',
  'detailsEdit.onboarding.languages.hint': 'Kies er maximaal {max}.',
  'detailsEdit.onboarding.languages.continueEmpty': 'Verder zonder talen',
};
