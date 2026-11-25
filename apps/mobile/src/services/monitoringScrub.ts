/**
 * Pure scrubbing helpers for Sentry events, breadcrumbs and transactions.
 * No imports from Sentry runtime so they stay trivially unit-testable.
 */

const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie']);
const URL_BREADCRUMB_CATEGORIES = new Set(['http', 'fetch', 'xhr', 'navigation']);

/** Removes the query string and fragment (socket ?token=, presigned signatures). */
export function stripUrl(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.split('#')[0].split('?')[0];
}

interface BreadcrumbLike {
  category?: string;
  message?: string;
  data?: Record<string, unknown>;
}

/** Returns null to drop the breadcrumb. */
export function scrubBreadcrumb<T extends BreadcrumbLike>(breadcrumb: T): T | null {
  if (breadcrumb.category === 'console') return null;
  if (breadcrumb.category && URL_BREADCRUMB_CATEGORIES.has(breadcrumb.category) && breadcrumb.data) {
    const data = { ...breadcrumb.data };
    for (const key of ['url', 'to', 'from']) {
      if (key in data) data[key] = stripUrl(data[key]);
    }
    return { ...breadcrumb, data };
  }
  return breadcrumb;
}

interface RequestLike {
  url?: string;
  headers?: Record<string, string>;
  data?: unknown;
  cookies?: unknown;
  query_string?: unknown;
}

interface EventLike {
  request?: RequestLike;
  user?: { id?: string | number; [key: string]: unknown };
}

export function scrubEvent<T extends EventLike>(event: T): T {
  const next: T = { ...event };
  if (event.request) {
    const headers = Object.fromEntries(
      Object.entries(event.request.headers ?? {}).filter(
        ([name]) => !SENSITIVE_HEADERS.has(name.toLowerCase()),
      ),
    );
    const { data: _data, cookies: _cookies, query_string: _qs, ...rest } = event.request;
    next.request = {
      ...rest,
      headers,
      ...(rest.url ? { url: stripUrl(rest.url) as string } : {}),
    };
  }
  if (event.user) {
    next.user = event.user.id !== undefined ? { id: event.user.id } : undefined;
  }
  return next;
}

interface SpanLike {
  description?: string;
  data?: Record<string, unknown>;
}

interface TransactionLike extends EventLike {
  transaction?: string;
  spans?: SpanLike[];
}

const URL_IN_TEXT = /(https?:\/\/[^\s]+)/g;

function stripUrlsInText(text: string): string {
  return text.replace(URL_IN_TEXT, (u) => stripUrl(u) as string);
}

function scrubSpan<S extends SpanLike>(span: S): S {
  const next: S = { ...span };
  if (typeof span.description === 'string') next.description = stripUrlsInText(span.description);
  if (span.data) {
    const data = { ...span.data };
    for (const key of ['url', 'http.url', 'http.query', 'http.fragment']) {
      if (key === 'http.query' || key === 'http.fragment') delete data[key];
      else if (key in data) data[key] = stripUrl(data[key]);
    }
    next.data = data;
  }
  return next;
}

export function scrubTransaction<T extends TransactionLike>(event: T): T {
  const next = scrubEvent(event);
  if (typeof event.transaction === 'string') next.transaction = stripUrlsInText(event.transaction);
  if (event.spans) next.spans = event.spans.map(scrubSpan);
  return next;
}
