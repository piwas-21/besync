/** Support address resolution and mailto building. Pure: the env value is passed in. */

export const DEFAULT_SUPPORT_EMAIL = 'support@besync.app';

/** The trimmed configured address, or the default when it is unset or blank. */
export function resolveSupportEmail(raw: string | null | undefined): string {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : DEFAULT_SUPPORT_EMAIL;
}

/** mailto: URL with the subject percent-encoded (spaces as %20, not +). */
export function buildMailtoUrl(address: string, subject?: string): string {
  const base = `mailto:${address}`;
  return subject ? `${base}?subject=${encodeURIComponent(subject)}` : base;
}
