import type { ErrorEvent } from '@sentry/node';

const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie', 'x-api-key']);
const SENSITIVE_QUERY = /(token|password|secret|code|key|auth)/i;
const REDACTED = '[Filtered]';

function scrubQueryString(query: string): string {
  const params = new URLSearchParams(query);
  const out = new URLSearchParams();
  params.forEach((value, name) => {
    out.append(name, SENSITIVE_QUERY.test(name) ? REDACTED : value);
  });
  return out.toString();
}

function scrubUrl(url: string): string {
  const idx = url.indexOf('?');
  if (idx === -1) return url;
  return `${url.slice(0, idx)}?${scrubQueryString(url.slice(idx + 1))}`;
}

/**
 * Sentry beforeSend: removes auth headers, cookies, request bodies and
 * sensitive query params; keeps only the user id (no email/IP/username).
 * Pure: returns a new event and never mutates the input.
 */
export function scrubEvent<T extends ErrorEvent>(event: T): T {
  const next: T = { ...event };
  const request = event.request;

  if (request) {
    const headers = Object.fromEntries(
      Object.entries(request.headers ?? {}).filter(
        ([name]) => !SENSITIVE_HEADERS.has(name.toLowerCase())
      )
    );
    // data and cookies are dropped on purpose by omitting them from `rest`
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { data, cookies, query_string: queryString, ...rest } = request;
    next.request = {
      ...rest,
      headers,
      ...(request.url ? { url: scrubUrl(request.url) } : {}),
      ...(typeof queryString === 'string' ? { query_string: scrubQueryString(queryString) } : {}),
    };
  }

  if (event.user) {
    next.user = event.user.id !== undefined ? { id: event.user.id } : undefined;
  }

  return next;
}
