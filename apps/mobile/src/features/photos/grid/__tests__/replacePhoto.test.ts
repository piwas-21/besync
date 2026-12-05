import type { PhotoRecord } from '../../../../api/photos';
import { replacePhoto, type ReplaceDeps } from '../replacePhoto';

const photo = (id: string, order: number, isPrimary = false): PhotoRecord => ({
  id,
  url: `https://cdn/${id}.jpg`,
  isPrimary,
  isLive: true,
  order,
  createdAt: '2026-01-01T00:00:00Z',
});

const MAX = 6;

function setup(over: Partial<Record<'upload' | 'reorder' | 'setPrimary' | 'remove' | 'cache', jest.Mock>> = {}) {
  const calls: string[] = [];
  const log = (name: string, impl?: jest.Mock) =>
    jest.fn(async (...args: unknown[]) => {
      calls.push(`${name}:${args.map(String).join(',')}`);
      return impl ? impl(...args) : undefined;
    });
  const upload = log('upload', over.upload ?? jest.fn(async (uri: string) => photo(uri === 'cached://old' ? 'restored' : 'new', 99)));
  const reorder = log('reorder', over.reorder);
  const setPrimary = log('setPrimary', over.setPrimary);
  const remove = log('remove', over.remove);
  const cacheOldPhoto = log('cache', over.cache ?? jest.fn(async () => 'cached://old'));
  const discardCache = jest.fn((uri: string) => void calls.push(`discard:${uri}`));
  const deps: ReplaceDeps = {
    api: { upload, reorder, setPrimary, remove } as unknown as ReplaceDeps['api'],
    cacheOldPhoto,
    discardCache,
    maxPhotos: MAX,
  };
  return { deps, calls, upload, reorder, setPrimary, remove };
}

const four = [photo('a', 0, true), photo('b', 1), photo('c', 2), photo('d', 3)];
const six = [...four, photo('e', 4), photo('f', 5)];

describe('replacePhoto below the cap', () => {
  it('uploads, moves the new photo into the old slot (old last), then deletes the old one', async () => {
    const { deps, calls } = setup();
    const outcome = await replacePhoto(deps, { photos: four, oldId: 'b', newUri: 'file://new.jpg' });
    expect(outcome).toEqual({ status: 'ok' });
    expect(calls).toEqual(['upload:file://new.jpg', 'reorder:a,new,c,d,b', 'remove:b']);
  });

  it('makes the new photo main when the old one was main, before deleting the old', async () => {
    const { deps, calls } = setup();
    await replacePhoto(deps, { photos: four, oldId: 'a', newUri: 'file://new.jpg' });
    expect(calls).toEqual(['upload:file://new.jpg', 'reorder:new,b,c,d,a', 'setPrimary:new', 'remove:a']);
  });

  it('a failed upload changes nothing', async () => {
    const { deps, calls } = setup({ upload: jest.fn().mockRejectedValue(new Error('offline')) });
    const outcome = await replacePhoto(deps, { photos: four, oldId: 'b', newUri: 'file://new.jpg' });
    expect(outcome).toEqual({ status: 'unchanged' });
    expect(calls).toEqual(['upload:file://new.jpg']);
  });

  it('a failed reorder stops there: the old photo is not deleted (worst case one extra photo)', async () => {
    const { deps, calls } = setup({ reorder: jest.fn().mockRejectedValue(new Error('x')) });
    const outcome = await replacePhoto(deps, { photos: four, oldId: 'b', newUri: 'file://new.jpg' });
    expect(outcome).toEqual({ status: 'partial' });
    expect(calls.some((c) => c.startsWith('remove'))).toBe(false);
  });

  it('a failed setPrimary or delete is partial and never deletes the old photo first', async () => {
    const primary = setup({ setPrimary: jest.fn().mockRejectedValue(new Error('x')) });
    expect(await replacePhoto(primary.deps, { photos: four, oldId: 'a', newUri: 'u' })).toEqual({ status: 'partial' });
    expect(primary.remove).not.toHaveBeenCalled();

    const del = setup({ remove: jest.fn().mockRejectedValue(new Error('x')) });
    expect(await replacePhoto(del.deps, { photos: four, oldId: 'b', newUri: 'u' })).toEqual({ status: 'partial' });
  });

  it('does nothing for an unknown photo', async () => {
    const { deps, calls } = setup();
    expect(await replacePhoto(deps, { photos: four, oldId: 'zzz', newUri: 'u' })).toEqual({ status: 'unchanged' });
    expect(calls).toEqual([]);
  });
});

describe('replacePhoto at the cap', () => {
  it('caches the old photo before deleting it, then uploads and places the new one', async () => {
    const { deps, calls } = setup();
    const outcome = await replacePhoto(deps, { photos: six, oldId: 'c', newUri: 'file://new.jpg' });
    expect(outcome).toEqual({ status: 'ok' });
    expect(calls).toEqual([
      'cache:https://cdn/c.jpg',
      'remove:c',
      'upload:file://new.jpg',
      'reorder:a,b,new,d,e,f',
      'discard:cached://old',
    ]);
  });

  it('makes the new photo main when the old one was main', async () => {
    const { deps, calls } = setup();
    await replacePhoto(deps, { photos: six, oldId: 'a', newUri: 'file://new.jpg' });
    expect(calls).toContain('reorder:new,b,c,d,e,f');
    expect(calls).toContain('setPrimary:new');
  });

  it('no local copy, no delete', async () => {
    const { deps, remove } = setup({ cache: jest.fn().mockRejectedValue(new Error('disk')) });
    expect(await replacePhoto(deps, { photos: six, oldId: 'c', newUri: 'u' })).toEqual({ status: 'unchanged' });
    expect(remove).not.toHaveBeenCalled();
  });

  it('a failed delete leaves everything as it was', async () => {
    const { deps, upload } = setup({ remove: jest.fn().mockRejectedValue(new Error('x')) });
    expect(await replacePhoto(deps, { photos: six, oldId: 'c', newUri: 'u' })).toEqual({ status: 'unchanged' });
    expect(upload).not.toHaveBeenCalled();
  });

  it('when the new upload fails, the cached old photo is uploaded again into its slot', async () => {
    const upload = jest.fn(async (uri: string) => {
      if (uri === 'file://new.jpg') throw new Error('offline');
      return photo('restored', 99);
    });
    const { deps, calls } = setup({ upload });
    const outcome = await replacePhoto(deps, { photos: six, oldId: 'a', newUri: 'file://new.jpg' });
    expect(outcome).toEqual({ status: 'restored' });
    expect(calls).toEqual([
      'cache:https://cdn/a.jpg',
      'remove:a',
      'upload:file://new.jpg',
      'upload:cached://old',
      'reorder:restored,b,c,d,e,f',
      'setPrimary:restored',
      'discard:cached://old',
    ]);
  });

  it('when both uploads fail the outcome says the photo is lost', async () => {
    const { deps } = setup({ upload: jest.fn().mockRejectedValue(new Error('offline')) });
    expect(await replacePhoto(deps, { photos: six, oldId: 'c', newUri: 'u' })).toEqual({ status: 'lost' });
  });

  it('a failed placement after the upload asks for a reload', async () => {
    const { deps } = setup({ reorder: jest.fn().mockRejectedValue(new Error('x')) });
    expect(await replacePhoto(deps, { photos: six, oldId: 'c', newUri: 'u' })).toEqual({ status: 'misplaced' });
  });

  it('when the old photo was put back and the reorder then fails, the outcome stays "restored"', async () => {
    const upload = jest.fn(async (uri: string) => {
      if (uri === 'file://new.jpg') throw new Error('offline');
      return photo('restored', 99);
    });
    const { deps } = setup({ upload, reorder: jest.fn().mockRejectedValue(new Error('x')) });
    expect(await replacePhoto(deps, { photos: six, oldId: 'a', newUri: 'file://new.jpg' })).toEqual({
      status: 'restored',
    });
  });
});
