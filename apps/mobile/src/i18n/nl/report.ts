import type { Translations } from '../types';
import type { report as en } from '../en/report';

export const report: Translations<typeof en> = {
  'report.title': 'Gebruiker melden',
  'report.cancel': 'Annuleer',
  'report.thisUser': 'deze persoon',
  'report.intro': 'Waarom meld je {name}? Deze persoon wordt ook geblokkeerd.',
  'report.introChat': 'Waarom meld je {name}? Deze persoon wordt ook geblokkeerd en dit gesprek stopt.',
  'report.reason.FAKE_PROFILE': 'Nepprofiel',
  'report.reason.HARASSMENT': 'Intimidatie',
  'report.reason.INAPPROPRIATE_CONTENT': 'Ongepaste inhoud',
  'report.reason.SPAM': 'Spam',
  'report.reason.UNDERAGE': 'Lijkt minderjarig',
  'report.reason.SCAM': 'Oplichting / catfishing',
  'report.reason.OTHER': 'Anders',
  'report.detailsLabel': 'Extra toelichting',
  'report.detailsOptional': 'Extra toelichting (optioneel)',
  'report.detailsPlaceholder': 'Vertel ons meer...',
  'report.submit': 'Melding versturen',
  'report.submitting': 'Versturen...',
  'report.noReasonTitle': 'Kies een reden',
  'report.noReasonBody': 'Kies waarom je deze persoon meldt.',
  'report.doneTitle': 'Melding verstuurd',
  'report.doneBody': 'Bedankt dat je BeSync veilig houdt. {name} is ook geblokkeerd.',
  'report.doneBodyChat': 'Bedankt dat je BeSync veilig houdt. {name} is geblokkeerd en dit gesprek is gestopt.',
  'report.failedTitle': 'Melding versturen is niet gelukt',
  'report.failedFallback': 'Melding versturen is niet gelukt. Probeer het opnieuw.',
};
