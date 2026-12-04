const REDACTED = '[Redacted]';
const MAX_DEPTH = 6;

/** Field names whose values are never logged (compared lower-case, `-`/`_` removed). */
const SENSITIVE_KEYS = new Set([
  'authorization',
  'cookie',
  'setcookie',
  'xapikey',
  'password',
  'newpassword',
  'currentpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'secret',
  'apikey',
  'email',
  'phone',
  'phonenumber',
  'body',
  'vault',
  'vaultdata',
  'otp',
  'otpcode',
  'verificationcode',
]);

// Local part capped at 64 and domain at 255 (RFC 5321): an unbounded run would be quadratic on hostile input.
const EMAIL_RE = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,255}\.[A-Za-z]{2,}/g;
const BEARER_RE = /\bBearer\s+[a-z0-9._~+/=-]+/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g;
/**
 * Phone numbers: international (`+` then 8-15 digits) or national (leading 0, 9-15 digits, so
 * `0031...` too), with optional spaces, dots, dashes or brackets between digits. A national
 * number may not continue another word (`\w` before it) or follow a decimal point after a digit
 * (`1.0123456789` is a decimal, but `12.03.0612345678` and `01-02-2026.0612345678` are not and are masked; a decimal comma is ambiguous and masked, so comma lists never leak), but may follow `.`, `-`, `:`, `/` after a letter or after a
 * digit-dash (`Tel.0612345678`, `user-0612345678`, `0612345678-0612345678`). It must not start a
 * date (dd-mm-yyyy / dd.mm.yyyy / dd/mm/yyyy with an optional HH:MM[:SS[.mmm]] time); a date shape that
 * continues with more digits (`06-12-3456-78`, `06-12-3456 7890`) is NOT a date and is masked; a
 * date directly followed by another date (`01/02/2026-03/04/2026`, `01.02.2026 03.04.2026`) is a range and stays readable (a
 * phone written as two such groups is a documented, accepted leak).
 * Neither form may run into more digits or letters, so epoch timestamps (they start with 1-9) and
 * long numeric ids are left alone. Ambiguous input is masked rather than leaked: a bare zero-led
 * 9-15 digit number is masked even if it was an id. uuids (either case) are matched first as a
 * whole by UUID_SRC and returned unchanged, so their digit-only segments are never mistaken for
 * numbers (the uuid lookahead below is a second guard). Every quantifier is bounded and every
 * lookahead has a bounded length, so there is no ReDoS.
 */
const UUID_SRC = String.raw`\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b`;
const PHONE_SRC =
  String.raw`\+\d(?:[ \u00a0./()-]{0,3}\d){7,14}|(?<!\w)` +
  // not the fraction of a standalone decimal (`1.0123456789`); a number-dot that is itself
  // preceded by a digit, a dot or digit-dash is part of a dotted/dashed run (`12.03.06...`,
  // `01-02-2026.06...`), not a decimal, so the number after it is masked
  String.raw`(?<!(?<![\d.]|\d-)\d{1,20}\.)` +
  // dd-mm-yyyy[ HH:MM[:SS[.mmm]]] not continued by more digits: that is a date, leave it alone
  // and not the month-year tail of one (a standalone `0d-`, `0d/` or `0d.` right before)
  String.raw`(?<!(?<![\w.])0\d[-./])` +
  String.raw`(?!0\d[-./]\d{2}[-./]\d{4}(?:[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)?(?!\w|[ .-](?!0\d(?:[ .-]?\d){7}|[0-3]\d[-./]\d{2}[-./]\d{4}(?!\d))\d))` +
  String.raw`(?!0[0-9a-fA-F]{7}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-)` +
  String.raw`0\d(?:[ \u00a0./()-]{0,3}\d){7,13}`;
const PHONE_RE = new RegExp(String.raw`(${UUID_SRC})|(?:${PHONE_SRC})(?!\w)`, 'g');

/** Pino `redact` paths for the Fastify request logger (headers and bodies are never logged). */
export const PINO_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'res.headers["set-cookie"]',
  'req.body',
];

function normaliseKey(key: string): string {
  return key.toLowerCase().replace(/[-_]/g, '');
}

/** Masks emails, bearer tokens, JWTs and phone numbers inside free text. */
export function redactString(text: string): string {
  return text
    .replace(BEARER_RE, `Bearer ${REDACTED}`)
    .replace(JWT_RE, REDACTED)
    .replace(EMAIL_RE, REDACTED)
    .replace(PHONE_RE, (match, uuid?: string) => (uuid ? match : REDACTED));
}

/** Error as a loggable object: name, message, stack and code (when present), all redacted. */
export function describeError(error: Error): Record<string, unknown> {
  const code = (error as { code?: unknown }).code;
  return {
    name: error.name,
    message: redactString(error.message),
    ...(error.stack ? { stack: redactString(error.stack) } : {}),
    ...(typeof code === 'string' || typeof code === 'number' ? { code } : {}),
  };
}

/** Returns a redacted copy; the input is never mutated. */
export function redactValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactString(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return REDACTED;
  if (value instanceof Error) return describeError(value);
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
      key,
      SENSITIVE_KEYS.has(normaliseKey(key)) ? REDACTED : redactValue(entry, depth + 1),
    ])
  );
}
