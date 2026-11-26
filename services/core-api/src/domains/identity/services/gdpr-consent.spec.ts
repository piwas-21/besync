import { ConsentType } from '../../../../prisma/generated/prisma/enums';
import { CONSENT_FIELDS, summarizeConsent } from './gdpr-consent';

describe('summarizeConsent', () => {
  const day = (d: number) => new Date(Date.UTC(2026, 0, d));

  it('maps every API field to a stored consent type', () => {
    expect(CONSENT_FIELDS).toEqual({
      privacyPolicy: ConsentType.PRIVACY_POLICY,
      termsOfService: ConsentType.TERMS_OF_SERVICE,
      dataProcessing: ConsentType.DATA_PROCESSING,
      marketingEmails: ConsentType.MARKETING_EMAILS,
      analytics: ConsentType.ANALYTICS,
    });
  });

  it('is all null when nothing was ever recorded', () => {
    expect(summarizeConsent([])).toEqual({
      privacyPolicy: null,
      termsOfService: null,
      dataProcessing: null,
      marketingEmails: null,
      analytics: null,
    });
  });

  it('takes the NEWEST row per type whatever order the rows come in (grant then withdraw)', () => {
    const rows = [
      { type: ConsentType.MARKETING_EMAILS, granted: false, version: 'v2', createdAt: day(10) },
      { type: ConsentType.MARKETING_EMAILS, granted: true, version: 'v1', createdAt: day(2) },
      { type: ConsentType.PRIVACY_POLICY, granted: true, version: 'v1', createdAt: day(2) },
    ];

    for (const ordered of [rows, [...rows].reverse()]) {
      const state = summarizeConsent(ordered);
      expect(state.marketingEmails).toEqual({ granted: false, version: 'v2', recordedAt: day(10) });
      expect(state.privacyPolicy).toEqual({ granted: true, version: 'v1', recordedAt: day(2) });
      expect(state.termsOfService).toBeNull();
    }
  });
});
