import { asPromise } from './as-promise';

describe('asPromise', () => {
  it('resolves with a plain value', async () => {
    await expect(asPromise(() => 42)).resolves.toBe(42);
  });

  it('follows a promise the body returns', async () => {
    await expect(asPromise(() => Promise.resolve('x'))).resolves.toBe('x');
    await expect(asPromise(() => Promise.reject(new Error('later')))).rejects.toThrow('later');
  });

  it('turns a synchronous throw into a rejection, never a synchronous throw', async () => {
    let returned: Promise<number> | undefined;
    expect(() => {
      returned = asPromise<number>(() => {
        throw new Error('boom');
      });
    }).not.toThrow();
    await expect(returned).rejects.toThrow('boom');
  });

  it('runs the body synchronously, before the call returns', () => {
    const order: string[] = [];
    void asPromise(() => order.push('body'));
    order.push('after');
    expect(order).toEqual(['body', 'after']);
  });
});
