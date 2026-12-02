import { t } from '../../../i18n';
import { ENUM_FIELDS } from '../types';
import { fieldLabel } from '../labels';

type KnownField = Parameters<typeof fieldLabel>[0];

/** Fields of the profile details PATCH (core-api ProfileDetailsDto). */
const KNOWN_FIELDS: ReadonlySet<string> = new Set<KnownField>([
  'heightCm',
  'jobTitle',
  'homeCity',
  'languages',
  'interests',
  'lookingFor',
  ...ENUM_FIELDS,
]);

/** Every raw message of a failed request: `message` is a string or an array of strings. */
function rawMessages(error: unknown): string[] {
  const message = (error as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message;
  const list = Array.isArray(message) ? message : [message];
  return list.filter((m): m is string => typeof m === 'string' && m.trim() !== '').map((m) => m.trim());
}

/** class-validator messages start with the property name ("heightCm must be ...", "each value in interests ..."). */
function fieldOf(message: string): KnownField | null {
  const match = /^(?:each value in )?([A-Za-z]+)\b/.exec(message);
  const name = match?.[1];
  return name && KNOWN_FIELDS.has(name) ? (name as KnownField) : null;
}

/**
 * The text to show for a failed save (T-151). The server's 400 body is English class-validator
 * text, never shown as is: known fields become "Check these details: Height, Interests.", any other
 * message a neutral sentence. Null for any other status, or when a 400 carried no message, so
 * the caller shows its own fallback.
 */
export function readApiMessages(error: unknown): string | null {
  // Only a validation failure (400) is about the details; 429, 5xx, 401 and the rest keep the caller's fallback.
  if ((error as { response?: { status?: number } } | null)?.response?.status !== 400) return null;
  const messages = rawMessages(error);
  if (messages.length === 0) return null;
  const fields = [...new Set(messages.map(fieldOf).filter((f): f is KnownField => f !== null))];
  if (fields.length === 0) return t('detailsEdit.saveInvalid');
  return t('detailsEdit.saveInvalidFields', { fields: fields.map(fieldLabel).join(', ') });
}
