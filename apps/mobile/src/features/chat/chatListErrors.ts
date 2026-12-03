/** How the Chats screen reads a failed request: the server's message, offline, or the status code. */

/** The server's message when it sent one, else the fallback copy. */
export const errorMessage = (err: unknown, fallback: string): string => {
  const data = (err as { response?: { data?: { message?: unknown } } } | null)?.response?.data;
  return typeof data?.message === 'string' ? data.message : fallback;
};

/** Only an axios request that got no reply (and was not cancelled) counts as offline. */
export const isNetworkError = (err: unknown): boolean => {
  const e = err as { isAxiosError?: unknown; response?: unknown; code?: unknown } | null;
  return !!e && e.isAxiosError === true && e.response == null && e.code !== 'ERR_CANCELED';
};

export const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } } | null)?.response?.status;
