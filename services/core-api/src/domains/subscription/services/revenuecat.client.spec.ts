/**
 * RevenueCatClient - REST calls (global fetch is mocked).
 */

import { BadGatewayException } from '@nestjs/common';
import { RevenueCatClient, mapStore } from './revenuecat.client';

const config = (key?: string) => ({ get: () => key }) as any;

const okResponse = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

const subscriber = {
  subscriber: {
    non_subscriptions: {
      premium_1m: [
        {
          id: 'rc1',
          is_sandbox: false,
          purchase_date: '2026-11-01T10:00:00Z',
          store: 'app_store',
          store_transaction_id: 'tx-1',
        },
      ],
      premium_3m: [
        {
          id: 'rc2',
          is_sandbox: true,
          purchase_date: '2026-11-02T10:00:00Z',
          store: 'play_store',
          store_transaction_id: 'GPA.1',
        },
      ],
      gold_forever: [
        {
          id: 'rc3',
          is_sandbox: false,
          purchase_date: '2026-11-02T10:00:00Z',
          store: 'app_store',
          store_transaction_id: 'tx-x',
        },
      ],
    },
  },
};

describe('RevenueCatClient', () => {
  const realFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('isConfigured reflects REVENUECAT_SECRET_API_KEY', () => {
    expect(new RevenueCatClient(config('sk_x')).isConfigured()).toBe(true);
    expect(new RevenueCatClient(config(undefined)).isConfigured()).toBe(false);
    expect(new RevenueCatClient(config('')).isConfigured()).toBe(false);
  });

  it('calls the subscribers endpoint with the Bearer key and parses known non-subscriptions', async () => {
    fetchMock.mockResolvedValue(okResponse(subscriber));

    const purchases = await new RevenueCatClient(config('sk_secret')).getPurchases('user/1 id');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.revenuecat.com/v1/subscribers/user%2F1%20id');
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer sk_secret');
    expect(purchases).toEqual([
      {
        productId: 'premium_1m',
        transactionId: 'tx-1',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
        purchasedAt: new Date('2026-11-01T10:00:00Z'),
      },
      {
        productId: 'premium_3m',
        transactionId: 'GPA.1',
        store: 'PLAY_STORE',
        environment: 'SANDBOX',
        purchasedAt: new Date('2026-11-02T10:00:00Z'),
      },
    ]);
  });

  it('returns [] when RevenueCat does not know the user (404) or has no non-subscriptions', async () => {
    const client = new RevenueCatClient(config('sk'));
    fetchMock.mockResolvedValueOnce(okResponse({}, 404));
    await expect(client.getPurchases('u')).resolves.toEqual([]);
    fetchMock.mockResolvedValueOnce(okResponse({ subscriber: {} }));
    await expect(client.getPurchases('u')).resolves.toEqual([]);
  });

  it('skips purchases that cannot be used (bad store / date / id)', async () => {
    fetchMock.mockResolvedValue(
      okResponse({
        subscriber: {
          non_subscriptions: {
            premium_1m: [
              { id: 'a', purchase_date: '2026-11-01T10:00:00Z', store: 'stripe' },
              { id: 'b', purchase_date: 'garbage', store: 'app_store' },
              { purchase_date: '2026-11-01T10:00:00Z', store: 'app_store' },
            ],
          },
        },
      })
    );
    await expect(new RevenueCatClient(config('sk')).getPurchases('u')).resolves.toEqual([]);
  });

  it('uses store_transaction_id (the webhook transaction_id) and never falls back to the RevenueCat id', async () => {
    fetchMock.mockResolvedValue(
      okResponse({
        subscriber: {
          non_subscriptions: {
            premium_1m: [
              {
                id: 'rc-only-id',
                is_sandbox: false,
                purchase_date: '2026-11-01T10:00:00Z',
                store: 'app_store',
              },
              {
                id: 'rc-null',
                is_sandbox: false,
                purchase_date: '2026-11-01T10:00:00Z',
                store: 'app_store',
                store_transaction_id: null,
              },
              {
                id: 'rc-ok',
                is_sandbox: false,
                purchase_date: '2026-11-01T10:00:00Z',
                store: 'app_store',
                store_transaction_id: 'store-tx',
              },
            ],
          },
        },
      })
    );

    const purchases = await new RevenueCatClient(config('sk')).getPurchases('u');

    expect(purchases.map((p) => p.transactionId)).toEqual(['store-tx']);
  });

  it('throws 502 on HTTP errors, network errors and invalid JSON', async () => {
    const client = new RevenueCatClient(config('sk'));
    fetchMock.mockResolvedValueOnce(okResponse({}, 500));
    await expect(client.getPurchases('u')).rejects.toThrow(BadGatewayException);
    fetchMock.mockRejectedValueOnce(new Error('ECONNRESET'));
    await expect(client.getPurchases('u')).rejects.toThrow(BadGatewayException);
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error('bad json');
      },
    });
    await expect(client.getPurchases('u')).rejects.toThrow(BadGatewayException);
  });

  it('refuses to call out without a key', async () => {
    await expect(new RevenueCatClient(config(undefined)).getPurchases('u')).rejects.toThrow(
      BadGatewayException
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('mapStore normalises store names', () => {
    expect(mapStore('APP_STORE')).toBe('APP_STORE');
    expect(mapStore('mac_app_store')).toBe('APP_STORE');
    expect(mapStore('play_store')).toBe('PLAY_STORE');
    expect(mapStore('STRIPE')).toBeNull();
    expect(mapStore(undefined)).toBeNull();
  });
});
