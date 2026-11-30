/**
 * The readable text of a failed request: the server's 400 body has `message` as a string or an
 * array of strings (class-validator). Anything else (network, 5xx without text) gives null so the
 * caller shows its own fallback.
 */
export function readApiMessages(error: unknown): string | null {
  const response = (error as { response?: { data?: { message?: unknown } } } | null)?.response;
  const message = response?.data?.message;
  if (typeof message === 'string' && message.trim()) return message.trim();
  if (Array.isArray(message)) {
    const lines = message.filter((m): m is string => typeof m === 'string' && m.trim() !== '');
    return lines.length > 0 ? lines.join('\n') : null;
  }
  return null;
}
