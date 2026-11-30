const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days left on an active pass (a started day counts), at least 1; 0 when the expiry is unknown or past. */
export function passDaysLeft(expiresAt: string | null | undefined, now: number = Date.now()): number {
  if (!expiresAt) return 0;
  const end = new Date(expiresAt).getTime();
  if (!Number.isFinite(end) || end <= now) return 0;
  return Math.ceil((end - now) / DAY_MS);
}
