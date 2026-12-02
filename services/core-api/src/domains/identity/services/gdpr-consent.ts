/**
 * GDPR consent helpers (Art. 7): mapping between the API fields and stored ConsentRecord types,
 * and reduction of the append-only history to the current state.
 *
 * @module Identity/Gdpr
 */

import { ConsentType } from '../../../../prisma/generated/prisma/enums';

/** Label of the policy / terms text currently in force; stored with every consent record. */
export const CURRENT_CONSENT_VERSION = '2026-11';

/** API field name for each stored consent type. */
export const CONSENT_FIELDS = {
  privacyPolicy: ConsentType.PRIVACY_POLICY,
  termsOfService: ConsentType.TERMS_OF_SERVICE,
  dataProcessing: ConsentType.DATA_PROCESSING,
  marketingEmails: ConsentType.MARKETING_EMAILS,
  analytics: ConsentType.ANALYTICS,
  // T-114: special-category profile data (GDPR Art. 9). Only the sensitive-field endpoints write
  // these (together with the value itself); they are NOT answerable through POST /gdpr/consent.
  sensitiveReligion: ConsentType.SENSITIVE_RELIGION,
  sensitivePolitics: ConsentType.SENSITIVE_POLITICS,
} as const;

export type ConsentField = keyof typeof CONSENT_FIELDS;

/** The consent types a user answers through POST /gdpr/consent. */
export const RECORDABLE_CONSENT_FIELDS = [
  'privacyPolicy',
  'termsOfService',
  'dataProcessing',
  'marketingEmails',
  'analytics',
] as const satisfies readonly ConsentField[];

export type RecordableConsentField = (typeof RECORDABLE_CONSENT_FIELDS)[number];

export interface ConsentRow {
  type: ConsentType;
  granted: boolean;
  version: string;
  createdAt: Date;
}

export interface ConsentStatus {
  granted: boolean;
  version: string;
  recordedAt: Date;
}

export type ConsentState = Record<ConsentField, ConsentStatus | null>;

/**
 * Current consent per type = the NEWEST row of that type; null when the user never answered.
 * `rows` may come in any order.
 */
export function summarizeConsent(rows: readonly ConsentRow[]): ConsentState {
  const state = {
    privacyPolicy: null,
    termsOfService: null,
    dataProcessing: null,
    marketingEmails: null,
    analytics: null,
    sensitiveReligion: null,
    sensitivePolitics: null,
  } as ConsentState;

  for (const field of Object.keys(CONSENT_FIELDS) as ConsentField[]) {
    const newest = rows
      .filter((row) => row.type === CONSENT_FIELDS[field])
      .reduce<ConsentRow | null>(
        (best, row) =>
          best === null || row.createdAt.getTime() > best.createdAt.getTime() ? row : best,
        null
      );
    state[field] = newest
      ? { granted: newest.granted, version: newest.version, recordedAt: newest.createdAt }
      : null;
  }
  return state;
}
