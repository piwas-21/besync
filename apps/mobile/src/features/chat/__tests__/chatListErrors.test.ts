import { errorMessage, isNetworkError, statusOf } from '../chatListErrors';

describe('chat list errors', () => {
  it('uses the server message only when it is a string', () => {
    expect(errorMessage({ response: { data: { message: 'Nope' } } }, 'fallback')).toBe('Nope');
    expect(errorMessage({ response: { data: { message: ['a'] } } }, 'fallback')).toBe('fallback');
    expect(errorMessage(null, 'fallback')).toBe('fallback');
  });

  it('counts only an uncancelled axios request without a reply as offline', () => {
    expect(isNetworkError({ isAxiosError: true })).toBe(true);
    expect(isNetworkError({ isAxiosError: true, response: { status: 500 } })).toBe(false);
    expect(isNetworkError({ isAxiosError: true, code: 'ERR_CANCELED' })).toBe(false);
    expect(isNetworkError(new Error('x'))).toBe(false);
    expect(isNetworkError(null)).toBe(false);
  });

  it('reads the status code', () => {
    expect(statusOf({ response: { status: 404 } })).toBe(404);
    expect(statusOf(undefined)).toBeUndefined();
  });
});
