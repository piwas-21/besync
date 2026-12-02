import type { Translations } from '../types';
import type { report as en } from '../en/report';

export const report: Translations<typeof en> = {
  'report.thisUser': 'deze persoon',
  'report.reason.FAKE_PROFILE': 'Nepprofiel',
  'report.reason.HARASSMENT': 'Intimidatie',
  'report.reason.INAPPROPRIATE_CONTENT': 'Ongepaste inhoud',
  'report.reason.SPAM': 'Spam',
  'report.reason.UNDERAGE': 'Lijkt minderjarig',
  'report.reason.SCAM': 'Oplichting / catfishing',
  'report.reason.OTHER': 'Anders',
};
