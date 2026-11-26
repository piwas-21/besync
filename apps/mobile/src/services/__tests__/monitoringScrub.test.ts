import {
  stripUrl,
  scrubBreadcrumb,
  scrubEvent,
  scrubTransaction,
} from '../monitoringScrub';

describe('stripUrl', () => {
  it('removes query string and fragment', () => {
    expect(stripUrl('https://api.x/a?token=SECRET&X-Amz-Signature=abc#frag')).toBe('https://api.x/a');
  });
  it('removes a fragment that contains a question mark', () => {
    expect(stripUrl('https://api.x/a#frag?x')).toBe('https://api.x/a');
  });
  it('passes non-strings through untouched', () => {
    expect(stripUrl(undefined)).toBeUndefined();
    expect(stripUrl(42)).toBe(42);
  });
});

describe('scrubBreadcrumb', () => {
  it('drops console breadcrumbs', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'token=abc' })).toBeNull();
  });
  it.each(['http', 'fetch', 'xhr', 'navigation'])('strips url fields of %s breadcrumbs', (category) => {
    const out = scrubBreadcrumb({
      category,
      data: { url: 'https://a/b?token=1', to: '/chat?id=2#x', from: '/a?b=1', method: 'GET' },
    });
    expect(out?.data).toEqual({ url: 'https://a/b', to: '/chat', from: '/a', method: 'GET' });
  });
  it('does not mutate the input', () => {
    const input = { category: 'http', data: { url: 'https://a/b?token=1' } };
    scrubBreadcrumb(input);
    expect(input.data.url).toBe('https://a/b?token=1');
  });
  it('keeps other breadcrumbs as is', () => {
    const b = { category: 'ui.click', message: 'tap', data: { url: 'x?y=1' } };
    expect(scrubBreadcrumb(b)).toBe(b);
  });
});

describe('scrubEvent', () => {
  it('drops sensitive headers, body, cookies and query string, strips url', () => {
    const out = scrubEvent({
      request: {
        url: 'https://a/b?token=1',
        headers: { Authorization: 'Bearer x', Cookie: 'c', 'Set-Cookie': 's', Accept: 'json' },
        data: { password: 'p' },
        cookies: 'c',
        query_string: 'token=1',
      },
    });
    expect(out.request).toEqual({ url: 'https://a/b', headers: { Accept: 'json' } });
  });
  it('reduces the user to the id only', () => {
    const out = scrubEvent({ user: { id: 'u1', email: 'a@b.c', ip_address: '1.2.3.4' } });
    expect(out.user).toEqual({ id: 'u1' });
  });
  it('removes a user without id entirely', () => {
    expect(scrubEvent({ user: { email: 'a@b.c' } }).user).toBeUndefined();
  });
  it('handles events without request/user', () => {
    expect(scrubEvent({})).toEqual({});
  });
});

describe('scrubTransaction', () => {
  it('strips query strings from the transaction name, span descriptions and span data', () => {
    const out = scrubTransaction({
      transaction: 'GET https://a/b?token=1',
      spans: [
        {
          description: 'GET https://s3/x?X-Amz-Signature=sig done',
          data: {
            url: 'https://s3/x?X-Amz-Signature=sig',
            'http.url': 'https://s3/x?sig=1',
            'http.query': '?sig=1',
            'http.fragment': '#f',
            keep: 1,
          },
        },
      ],
    });
    expect(out.transaction).toBe('GET https://a/b');
    expect(out.spans?.[0].description).toBe('GET https://s3/x done');
    expect(out.spans?.[0].data).toEqual({ url: 'https://s3/x', 'http.url': 'https://s3/x', keep: 1 });
    expect(JSON.stringify(out)).not.toMatch(/token=|Signature|sig=/);
  });
  it('also applies event scrubbing (request + user)', () => {
    const out = scrubTransaction({
      request: { url: 'https://a?x=1', headers: { authorization: 'b' } },
      user: { id: 1, email: 'e' },
    });
    expect(out.request).toEqual({ url: 'https://a', headers: {} });
    expect(out.user).toEqual({ id: 1 });
  });
  it('does not mutate input spans', () => {
    const spans = [{ description: 'https://a?x=1' }];
    scrubTransaction({ spans });
    expect(spans[0].description).toBe('https://a?x=1');
  });
});
