import type { Translations } from '../types';
import type { discoverFilters as en } from '../en/discoverFilters';

/** De filtertekst van Ontdekken (samengevoegd in de `discover`-groep, sleutels ongewijzigd). */
export const discoverFilters: Translations<typeof en> = {
  'discover.filters.title': 'Filters',
  'discover.filters.button.a11y': 'Filters',
  'discover.filters.button.a11yActive': 'Filters, {count} actief',
  'discover.filters.ageHeading': '{min}–{max}',
  'discover.filters.ageHeadingOpen': '{min}–{max}+',
  'discover.filters.ageHeadingFrom': '{min}+',
  'discover.filters.ageHeadingExact': '{age}',
  'discover.filters.ageMin': 'Minimumleeftijd',
  'discover.filters.ageMax': 'Maximumleeftijd',
  'discover.filters.distance': 'Maximale afstand',
  'discover.filters.distanceKm': '{km} km',
  'discover.filters.distanceUpTo': 'Tot {km} km',
  'discover.filters.noLimit': 'Geen limiet',
  'discover.filters.distanceUnavailable': 'Voeg je locatie toe om op afstand te filteren.',
  'discover.filters.limit': 'Je kunt er maximaal {max} kiezen.',
  'discover.filters.moved':
    'We hebben je Vault-voorkeuren hierheen verplaatst. Dealbreakers werken twee kanten op: mensen die er niet aan voldoen, zien jou ook niet.',
  'discover.filters.privacy': 'Je voorkeuren zijn privé. Ze worden aan niemand getoond.',
  'discover.filters.apply': 'Toon mensen',
  'discover.filters.reset': 'Herstel',
  'discover.filters.empty.title': 'Op dit moment past niemand bij je filters',
  'discover.filters.empty.body': 'Probeer ze ruimer te zetten. Elke dag komen er nieuwe mensen bij.',
  'discover.filters.empty.adjust': 'Filters aanpassen',
  'discover.filters.q.age': 'Hoe oud zijn ze?',
  'discover.filters.q.distance': 'Hoe ver weg zijn ze?',
  'discover.filters.q.height': 'Hoe lang zijn ze?',
  'discover.filters.q.intentions': 'Waar zijn ze naar op zoek?',
  'discover.filters.q.languages': 'Welke talen spreken ze?',
  'discover.filters.q.familyPlans': 'Willen ze kinderen?',
  'discover.filters.q.smoking': 'Roken ze?',
  'discover.filters.q.education': 'Wat is hun opleiding?',
  'discover.filters.q.exercise': 'Hoe vaak sporten ze?',
  'discover.filters.q.drinking': 'Drinken ze?',
  'discover.filters.q.kids': 'Hebben ze kinderen?',
  'discover.filters.q.starSign': 'Wat is hun sterrenbeeld?',
  'discover.filters.name.age': 'Leeftijd',
  'discover.filters.name.distance': 'Afstand',
  'discover.filters.ageYears': '{count} jaar',
  'discover.filters.ageYearsOpen': '{count} jaar of ouder',
  'discover.filters.heightMin': 'Minimale lengte',
  'discover.filters.heightMax': 'Maximale lengte',
  'discover.filters.heightCm': '{cm} cm',
  'discover.filters.heightAny': 'Elke lengte',
  'discover.filters.heightHeadingRange': '{min}–{max}',
  'discover.filters.heightHeadingFrom': 'Vanaf {min}',
  'discover.filters.heightHeadingUpTo': 'Tot {max}',
  'discover.filters.heightUnit.a11y': 'Eenheid van lengte',
  'discover.filters.heightUnit.cm': 'cm',
  'discover.filters.heightUnit.ft': 'ft',
  'discover.filters.clearA11y': 'Verwijder het filter {name}',
  'discover.filters.verified': 'Alleen geverifieerd',
  'discover.filters.verifiedExplain':
    'Geverifieerde mensen hebben met een selfie of een ID-check bevestigd dat hun foto’s echt van hen zijn.',
  'discover.filters.section.basics': 'Basis', // NL: owner check
  'discover.filters.section.preferences': 'Voorkeuren', // NL: owner check
  'discover.filters.basicsHint': 'Geldt altijd.', // NL: owner check
  'discover.filters.preferencesHint': 'Wie past, komt eerst. Maak een voorkeur een dealbreaker om alleen matches te zien.', // NL: owner check
  'discover.filters.runOut': 'Toon anderen als ik door mijn opties heen ben', // NL: owner check
  'discover.filters.runOutHint': 'Vergroot de leeftijdsgrens met maximaal 3 jaar en de afstand met maximaal 25%. Nooit voorbij een dealbreaker.', // NL: owner check
  'discover.filters.openToAll': 'Open voor iedereen', // NL: owner check
  'discover.filters.addYoursFirst': 'Vul eerst die van jou in', // NL: owner check
  'discover.filters.addYoursHint': 'Opent je profiel zodat je dit eerst invult', // NL: owner check
  'discover.filters.dealbreaker': 'Dealbreaker', // NL: owner check
  'discover.filters.dealbreakerExplain': 'Toon alleen mensen die passen. Zij zien jou ook niet als jij niet bij hen past.', // NL: owner check
  'discover.filters.dealbreakerEmpty': 'Mensen die dit niet hebben ingevuld, zie je niet.', // NL: owner check
  'discover.filters.dealbreakerPick': 'Kies eerst iets om er een dealbreaker van te maken.', // NL: owner check
  'discover.filters.dealbreakerFull': 'Je kunt maximaal {max} dealbreakers hebben. Zet er een uit om een andere toe te voegen.', // NL: owner check
  'discover.filters.done': 'Klaar', // NL: owner check
  'discover.filters.applyCount': 'Toon {count} mensen', // NL: owner check
  'discover.filters.applyCapped': 'Toon {count}+ mensen', // NL: owner check
  'discover.filters.advice': 'Als je {name} uitzet, komen er ongeveer {count} mensen bij.', // NL: owner check
  'discover.filters.adviceMore': 'Als je {name} uitzet, komen er meer dan {count} mensen bij.', // NL: owner check
  'discover.filters.resetTitle': 'Filters herstellen?', // NL: owner check
  'discover.filters.resetMessage': 'Dit wist al je filters en voorkeuren.', // NL: owner check
  'discover.filters.resetHint': 'Wist alle filters nadat je bevestigt', // NL: owner check
  'discover.filters.verifiedValue': 'Alleen geverifieerd', // NL: owner check
  'discover.filters.q.cannabis': 'Gebruiken ze cannabis?', // NL: owner check
  'discover.filters.q.verified': 'Alleen geverifieerde mensen?', // NL: owner check
  'discover.filters.name.verified': 'Geverifieerd', // NL: owner check
  'discover.filters.name.intentions': 'Op zoek naar', // NL: owner check
  'discover.filters.name.lookingFor': "Eigenschappen die ze waarderen", // NL: owner check
  'discover.filters.q.lookingFor': "Wat waarderen ze in een partner?", // NL: owner check
  'discover.filters.applyFew': "Bekijk wie er past", // NL: owner check
  'discover.filters.q.interests': 'Waar houden ze van?', // NL: owner check
  'discover.filters.tab.a11y': 'Filtergroepen', // NL: owner check
  'discover.filters.tab.basic': 'Basis', // NL: owner check
  'discover.filters.tab.advanced': 'Geavanceerd', // NL: owner check
  'discover.filters.tab.advancedCount': 'Geavanceerd · {count}', // NL: owner check
  'discover.filters.section.advanced': 'Geavanceerd', // NL: owner check
  'discover.filters.advancedFree': 'Je basisfilters zijn altijd gratis. Geavanceerde filters horen bij Premium.', // NL: owner check
  'discover.filters.premiumChip': 'Premium', // NL: owner check
  'discover.filters.premiumHint': 'Hoort bij Premium. Opent een uitleg', // NL: owner check
  'discover.filters.pausedValue': 'Gepauzeerd · terug met Premium', // NL: owner check
  'discover.filters.premium.what': 'Wie bij je keuze past komt eerst, en je kunt er een dealbreaker van maken.', // NL: owner check
  'discover.filters.premium.comes': 'Dit filter hoort bij Premium.', // NL: owner check
  'discover.filters.premium.see': 'Bekijk Premium', // NL: owner check
  'discover.filters.premium.notNow': 'Nu niet', // NL: owner check
  'discover.filters.heightSelfReported': 'Lengte is zelf opgegeven, zie het als richtlijn.', // NL: owner check
  'discover.filters.noneYet': "Nog maar heel weinig mensen passen. Probeer een filter ruimer te zetten.", // NL: owner check
  'discover.filters.showYoursFirst': "Toon het eerst op je profiel", // NL: owner check
  'discover.filters.showYoursHint': "Opent je profiel zodat je dit veld eerst zichtbaar maakt", // NL: owner check
};
