import type { Translations } from '../types';
import type { help as en } from '../en/help';

export const help: Translations<typeof en> = {
  'help.button': 'Hulp en veiligheid',
  'help.button.hint': 'Opent veiligheidstips en ondersteuning',
  'help.intro': 'Tips om veilig af te spreken, en hoe BeSync omgaat met verificatie, meldingen, blokkades en je gegevens.',

  'help.tips.title': 'Veiligheidstips voor een eerste date',
  'help.tips.public': 'Spreek af op een openbare plek, bijvoorbeeld een café of restaurant.',
  'help.tips.friend': 'Vertel een vriend(in) waar je bent en wanneer.',
  'help.tips.transport': 'Regel je eigen vervoer heen en terug.',
  'help.tips.sober': 'Houd het hoofd koel: drink niet te veel alcohol.',
  'help.tips.leave': 'Je mag op elk moment weggaan, om welke reden dan ook.',
  'help.tips.call': 'Eerst bellen of videobellen is niet verplicht, maar kan helpen om je op je gemak te voelen.',

  'help.verification.title': 'Hoe verificatie werkt',
  'help.verification.email': 'E-mail: we sturen een link naar het adres waarmee je inlogt; tik erop om het te bevestigen.',
  'help.verification.phone': 'Telefoon: we sturen een code van 6 cijfers per sms of WhatsApp en jij voert die in de app in.',
  'help.verification.selfie':
    'Selfie: je maakt een live selfie en wij vergelijken die met je profielfoto. De selfie wordt direct na de controle verwijderd.',
  'help.verification.note':
    'BeSync controleert geen identiteitsbewijs. Een badge betekent dat deze controles zijn gelukt, niet dat iemand gegarandeerd betrouwbaar is.',
  'help.verification.cta': 'Open verificatie',

  'help.reports.title': 'Meldingen en blokkades',
  'help.reports.block':
    'Als je iemand blokkeert, kan die persoon je profiel niet meer zien en je niet meer bereiken, en sluit je chat met die persoon. Je kunt de blokkade altijd opheffen.',
  'help.reports.report':
    'Een melding blokkeert de persoon ook. Ze komt in een moderatiewachtrij die ons team met de hand beoordeelt, en zij kunnen maatregelen nemen tegen het account.',
  'help.reports.noPromise': 'We kunnen niet beloven hoe snel een melding wordt beoordeeld.',
  'help.reports.cta': 'Geblokkeerde gebruikers',

  'help.checkin.title': 'Date-check-in',
  'help.checkin.what':
    'Zodra een date is bevestigd, kies je een check-in-tijd kort na de start. Als meldingen aanstaan, krijg je dan één melding met de vraag hoe je date gaat.',
  'help.checkin.private':
    'Alleen jij ziet dit. De melding noemt de ander of de plek niet, en BeSync neemt niet namens jou contact op met anderen.',
  'help.checkin.share':
    'Je kunt ook de dag, tijd en plek met een vriend(in) delen. Dat gaat via het deelmenu van je telefoon.',

  'help.privacy.title': 'Privacy en je gegevens',
  'help.privacy.body': 'Je kunt je persoonsgegevens exporteren en je account verwijderen in Instellingen.',
  'help.privacy.policy': 'Privacybeleid',
  'help.privacy.terms': 'Gebruiksvoorwaarden',
  'help.privacy.settings': 'Open instellingen',

  'help.contact.title': 'Contact met support',
  'help.contact.body': 'Vragen of is er iets misgegaan? Schrijf ons.',
  'help.contact.cta': 'Mail support',
  'help.contact.subject': 'BeSync support',
  'help.contact.fallback': 'We konden je mailapp niet openen. Schrijf ons op {email}.',

  'help.emergency.title': 'In gevaar',
  'help.emergency.body': 'Bel 112 bij direct gevaar.',

  // Help hub v2 (T-211)
  'help.tab.help': 'Hulp',
  'help.tab.updates': 'Updates',
  'help.tabs.label': 'Onderdelen van hulp',
  'help.search.placeholder': 'Zoek in hulp',
  'help.search.clear': 'Zoekopdracht wissen',
  'help.search.empty': 'Geen artikelen gevonden voor "{query}". Probeer een ander woord, of vraag het ons hieronder.',
  'help.search.count': { one: '{count} artikel gevonden', other: '{count} artikelen gevonden' },
  'help.popular.title': 'Populaire artikelen',
  'help.topics.title': 'Meer onderwerpen',
  'help.results.title': 'Resultaten',
  'help.topic.expand': 'Toont het artikel',
  'help.topic.collapse': 'Verbergt het artikel',

  'help.safety.title': 'Veiligheidsfuncties',
  'help.safety.subtitle': 'Hoe BeSync je helpt veilig te blijven',
  'help.safety.verify': 'Profielen kunnen badges tonen voor een geverifieerd e-mailadres, telefoonnummer en live selfie.',
  'help.safety.blockReport': 'Je kunt iedereen blokkeren of melden, vanaf hun profiel of vanuit je chat.',
  'help.safety.checkin': 'Als een date is bevestigd, kun je een privé check-in voor jezelf instellen.',

  'help.verification.subtitle': 'Checks van e-mail, telefoon en selfie',
  'help.reports.subtitle': 'Wat er gebeurt als je blokkeert of meldt',
  'help.reports.updates': 'Bekijk mijn meldingen',
  'help.checkin.subtitle': 'Een privé herinnering om bij jezelf in te checken',
  'help.checkin.define': 'Een date check-in is een optionele herinnering die je voor jezelf instelt tijdens een date.',
  'help.tips.subtitle': 'Voor als je iemand voor het eerst ontmoet',
  'help.privacy.subtitle': 'Exporteer je gegevens of verwijder je account',

  'help.question.title': 'Nog een vraag?',
  'help.question.body': 'Schrijf ons, dan leest een mens het.',

  'help.updates.intro': 'Meldingen die je hebt gedaan, en hoe ver ze zijn.',
  'help.updates.emptyTitle': 'Nog geen updates',
  'help.updates.emptyBody': 'Als je iemand meldt, zie je hier updates.',
  'help.updates.errorTitle': 'We konden je meldingen niet laden',
  'help.updates.errorBody': 'Controleer je verbinding en probeer het opnieuw.',
  'help.updates.retry': 'Opnieuw proberen',
  'help.updates.loading': 'Je meldingen laden',
  'help.updates.reportedOn': 'Gemeld op {date}',
  'help.updates.reviewedOn': 'Bekeken op {date}',
  'help.updates.about': '{reason} · {name}',
  'help.updates.fallbackName': 'Iemand',
  'help.updates.status.received': 'Ontvangen',
  'help.updates.status.in_review': 'In behandeling',
  'help.updates.status.reviewed': 'Bekeken',
  'help.updates.status.action_taken': 'Actie ondernomen',
  'help.updates.statusLabel': 'Status: {status}',
  'help.updates.privacyNote': 'Om de privacy van iedereen te beschermen kunnen we niet meer delen over wat er is gebeurd.',
};
