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

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g;
/**
 * Phone numbers: international (`+` then 8-15 digits) or national (leading 0, 9-15 digits, so
 * `0031...` too), with optional spaces, dots, dashes or brackets between digits. National
 * numbers must not sit inside another token (uuid segments, dates, versions, host:port), and
 * neither form may run into more digits or letters, so epoch timestamps (they start with 1-9)
 * and long numeric ids are left alone.
 */
const PHONE_RE =
  /(?:\+\d(?:[ .()-]{0,2}\d){7,14}|(?<![\w.:/+-])0\d(?:[ .()-]{0,2}\d){7,13})(?!\w)/g;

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
    .replace(PHONE_RE, REDACTED);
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
