/** The server's own message (a string, or a list joined by new lines), else the given fallback. */
export const extractApiError = (error: unknown, fallback: string): string => {
  const message = (error as { response?: { data?: { message?: string | string[] } } })?.response
    ?.data?.message;
  if (Array.isArray(message)) return message.join('\n');
  if (typeof message === 'string' && message.length > 0) return message;
  return fallback;
};
