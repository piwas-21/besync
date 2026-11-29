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
  'help.privacy.settings': 'Open Instellingen',

  'help.contact.title': 'Contact met support',
  'help.contact.body': 'Vragen of is er iets misgegaan? Schrijf ons.',
  'help.contact.cta': 'Mail support',
  'help.contact.subject': 'BeSync support',
  'help.contact.fallback': 'We konden je mailapp niet openen. Schrijf ons op {email}.',

  'help.emergency.title': 'In gevaar',
  'help.emergency.body': 'Bel 112 bij direct gevaar.',
};
