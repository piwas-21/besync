import { AccessibilityInfo } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import type { PhotoRecord } from '../../../../api/photos';
import { UNDO_MS, UNDO_MS_SCREEN_READER, usePhotoGrid, type PhotoGridApi, type PhotoGridOptions } from '../usePhotoGrid';

const mockToast = { show: jest.fn() };
jest.mock('../../../../design', () => ({
  ...jest.requireActual('../../../../design'),
  useToast: () => mockToast,
}));
jest.mock('../../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../photoCache', () => ({ cachePhoto: jest.fn(), discardCachedPhoto: jest.fn() }));
jest.mock('../../../../utils/pickImage', () => ({ pickImage: jest.fn() }));

const photo = (id: string, order: number, isPrimary = false): PhotoRecord => ({
  id,
  url: `https://cdn/${id}.jpg`,
  isPrimary,
  isLive: true,
  order,
  createdAt: '2026-01-01T00:00:00Z',
});

const server = () => [photo('a', 0, true), photo('b', 1), photo('c', 2)];

type Api = { [K in keyof PhotoGridApi]: jest.Mock };

function makeApi(list: PhotoRecord[] = server()): Api {
  return {
    list: jest.fn().mockResolvedValue(list),
    upload: jest.fn().mockResolvedValue(photo('new', 9)),
    reorder: jest.fn().mockResolvedValue([]),
    setPrimary: jest.fn().mockResolvedValue(photo('x', 0, true)),
    remove: jest.fn().mockResolvedValue(undefined),
  };
}

const flush = () => act(async () => undefined);
const ids = (photos: PhotoRecord[]) => photos.map((p) => p.id);
const slotKeys = (photoIds: string[]) => [...photoIds, ...Array.from({ length: 6 - photoIds.length }, (_, i) => `empty-${photoIds.length + i}`)];

async function setup(opts: Partial<PhotoGridOptions> = {}, api: Api = makeApi()) {
  const confirmMainChange = jest.fn().mockResolvedValue(true);
  const onMainChanged = jest.fn();
  const pick = jest.fn().mockResolvedValue('file://new.jpg');
  const hook = renderHook(() =>
    usePhotoGrid({
      api: api as unknown as PhotoGridApi,
      verified: false,
      confirmMainChange,
      onMainChanged,
      pick,
      cache: { cachePhoto: jest.fn().mockResolvedValue('cached://old'), discardCachedPhoto: jest.fn() },
      ...opts,
    }),
  );
  await flush();
  return { ...hook, api, confirmMainChange, onMainChanged, pick };
}

beforeEach(() => {
  jest.useFakeTimers();
  mockToast.show.mockClear();
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('usePhotoGrid loading', () => {
  it('shows the order with the primary first and writes nothing on load', async () => {
    const api = makeApi([photo('a', 0), photo('b', 1, true), photo('c', 2)]);
    const { result } = await setup({}, api);
    expect(ids(result.current.photos)).toEqual(['b', 'a', 'c']);
    expect(result.current.isLoading).toBe(false);
    expect(api.reorder).not.toHaveBeenCalled();
    expect(api.setPrimary).not.toHaveBeenCalled();
  });

  it('reports a failed load, and a missing profile (404) as an empty grid', async () => {
    const failing = makeApi();
    failing.list.mockRejectedValue(new Error('offline'));
    const failed = await setup({}, failing);
    expect(failed.result.current.loadFailed).toBe(true);

    const none = makeApi();
    none.list.mockRejectedValue({ response: { status: 404 } });
    const empty = await setup({}, none);
    expect(empty.result.current.loadFailed).toBe(false);
    expect(empty.result.current.photos).toEqual([]);
  });
});

describe('usePhotoGrid failed reload', () => {
  it('keeps the grid on screen and shows an error toast when a later reload fails', async () => {
    const { result, api } = await setup();
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
    api.list.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.loadFailed).toBe(false);
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
    expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
  });

  it('sets loadFailed only when nothing has been shown yet', async () => {
    const api = makeApi();
    api.list.mockRejectedValueOnce(new Error('offline'));
    const { result } = await setup({}, api);
    expect(result.current.loadFailed).toBe(true);
    expect(mockToast.show).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.loadFailed).toBe(false);
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
  });
});

describe('usePhotoGrid drop and move', () => {
  it('saves a new order optimistically and makes the new first photo primary', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.drop(slotKeys(['b', 'a', 'c']));
    });
    expect(ids(result.current.photos)).toEqual(['b', 'a', 'c']);
    expect(api.reorder).toHaveBeenCalledWith(['b', 'a', 'c']);
    expect(api.setPrimary).toHaveBeenCalledWith('b');
  });

  it('does not touch the primary when the first photo stays', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.drop(slotKeys(['a', 'c', 'b']));
    });
    expect(api.reorder).toHaveBeenCalledWith(['a', 'c', 'b']);
    expect(api.setPrimary).not.toHaveBeenCalled();
  });

  it('ignores a drop that changes nothing', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.drop(slotKeys(['a', 'b', 'c']));
    });
    expect(api.reorder).not.toHaveBeenCalled();
  });

  it('rolls back, reloads and shows an error toast when saving the order fails', async () => {
    const api = makeApi();
    api.reorder.mockRejectedValue(new Error('500'));
    const { result } = await setup({}, api);
    const version = result.current.layoutVersion;
    await act(async () => {
      await result.current.drop(slotKeys(['c', 'a', 'b']));
    });
    await flush();
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
    expect(result.current.layoutVersion).toBeGreaterThan(version);
    expect(api.setPrimary).not.toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
  });

  it('a reload that started after a failed job is dropped when a newer drag was queued meanwhile', async () => {
    const api = makeApi();
    api.reorder.mockRejectedValueOnce(new Error('500')).mockResolvedValue([]);
    const { result } = await setup({}, api);
    let release: (list: PhotoRecord[]) => void = () => undefined;
    // The reload after the failure is slow.
    api.list.mockImplementationOnce(() => new Promise<PhotoRecord[]>((resolve) => (release = resolve)));
    await act(async () => {
      await result.current.drop(slotKeys(['c', 'a', 'b']));
    });
    await flush();
    // The person drags again while that reload is out.
    await act(async () => {
      await result.current.drop(slotKeys(['b', 'a', 'c']));
    });
    expect(ids(result.current.photos)).toEqual(['b', 'a', 'c']);
    await act(async () => {
      release(server());
    });
    await flush();
    expect(ids(result.current.photos)).toEqual(['b', 'a', 'c']);
  });

  it('make main moves the photo to the front; screen reader moves stop at the edges', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.makeMain('c');
    });
    expect(ids(result.current.photos)).toEqual(['c', 'a', 'b']);
    expect(api.setPrimary).toHaveBeenCalledWith('c');

    api.reorder.mockClear();
    await act(async () => {
      expect(await result.current.move('c', -1)).toBe(false);
      await result.current.move('c', 1);
    });
    expect(api.reorder).toHaveBeenCalledTimes(1);
    expect(api.reorder).toHaveBeenCalledWith(['a', 'c', 'b']);
  });
});

describe('usePhotoGrid verified badge', () => {
  it('asks before a change of the main photo; declining keeps the order and resets the grid', async () => {
    const { result, api, confirmMainChange } = await setup({ verified: true });
    confirmMainChange.mockResolvedValue(false);
    const version = result.current.layoutVersion;
    await act(async () => {
      await result.current.drop(slotKeys(['b', 'a', 'c']));
    });
    expect(confirmMainChange).toHaveBeenCalledTimes(1);
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
    expect(result.current.layoutVersion).toBeGreaterThan(version);
    expect(api.reorder).not.toHaveBeenCalled();
  });

  it('goes ahead after a yes and tells the screen the badge is gone', async () => {
    const { result, api, onMainChanged } = await setup({ verified: true });
    await act(async () => {
      await result.current.makeMain('b');
    });
    expect(api.setPrimary).toHaveBeenCalledWith('b');
    expect(onMainChanged).toHaveBeenCalledTimes(1);
  });

  it('does not ask when the first photo stays, or when nobody is verified', async () => {
    const verified = await setup({ verified: true });
    await act(async () => {
      await verified.result.current.drop(slotKeys(['a', 'c', 'b']));
    });
    expect(verified.confirmMainChange).not.toHaveBeenCalled();

    const plain = await setup({ verified: false });
    await act(async () => {
      await plain.result.current.makeMain('b');
    });
    expect(plain.confirmMainChange).not.toHaveBeenCalled();
  });

  it('asks before removing the main photo and keeps it on no', async () => {
    const { result, confirmMainChange } = await setup({ verified: true });
    confirmMainChange.mockResolvedValue(false);
    await act(async () => {
      await result.current.remove('a');
    });
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
    expect(mockToast.show).not.toHaveBeenCalled();
  });
});

describe('usePhotoGrid removal commit callback', () => {
  it('fires after the DELETE went out (timer or commitPending), never after an Undo', async () => {
    const onRemovalCommitted = jest.fn();
    const { result, api } = await setup({ onRemovalCommitted });
    await act(async () => {
      await result.current.remove('b');
    });
    expect(onRemovalCommitted).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(UNDO_MS);
    });
    expect(api.remove).toHaveBeenCalledWith('b');
    expect(onRemovalCommitted).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.remove('c');
    });
    await act(async () => {
      await result.current.commitPending();
    });
    expect(onRemovalCommitted).toHaveBeenCalledTimes(2);

    await act(async () => {
      await result.current.remove('a');
    });
    const undo = mockToast.show.mock.calls.at(-1)?.[0].action.onPress;
    await act(async () => {
      undo();
      jest.advanceTimersByTime(UNDO_MS);
    });
    expect(onRemovalCommitted).toHaveBeenCalledTimes(2);
  });
});

describe('usePhotoGrid remove with undo', () => {
  it('hides the photo at once, offers Undo for 5 s and sends the DELETE when the time is up', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.remove('b');
    });
    expect(ids(result.current.photos)).toEqual(['a', 'c']);
    expect(mockToast.show).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Photo removed',
        durationMs: UNDO_MS,
        action: expect.objectContaining({ label: 'Undo' }),
      }),
    );
    expect(api.remove).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(UNDO_MS - 1);
    });
    expect(api.remove).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(api.remove).toHaveBeenCalledWith('b');
    expect(ids(result.current.photos)).toEqual(['a', 'c']);
  });

  it('Undo puts the photo back at its old index and no DELETE ever goes out', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.remove('b');
    });
    const { action } = mockToast.show.mock.calls[0][0];
    act(() => action.onPress());
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
    await act(async () => {
      jest.advanceTimersByTime(20000);
    });
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('gives a screen reader 10 s', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const { result, api } = await setup();
    await act(async () => {
      await result.current.remove('b');
    });
    expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ durationMs: UNDO_MS_SCREEN_READER }));
    await act(async () => {
      jest.advanceTimersByTime(UNDO_MS);
    });
    expect(api.remove).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(UNDO_MS_SCREEN_READER - UNDO_MS);
    });
    expect(api.remove).toHaveBeenCalledWith('b');
  });

  it('sends the DELETE when the screen is left (fire and forget)', async () => {
    const { result, api, unmount } = await setup();
    await act(async () => {
      await result.current.remove('b');
    });
    unmount();
    expect(api.remove).toHaveBeenCalledWith('b');
    await act(async () => {
      jest.advanceTimersByTime(20000);
    });
    expect(api.remove).toHaveBeenCalledTimes(1);
  });

  it('a failed DELETE brings the photo back and says so', async () => {
    const api = makeApi();
    api.remove.mockRejectedValue(new Error('500'));
    const { result } = await setup({}, api);
    await act(async () => {
      await result.current.remove('b');
    });
    await act(async () => {
      jest.advanceTimersByTime(UNDO_MS);
    });
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
    expect(mockToast.show).toHaveBeenLastCalledWith(expect.objectContaining({ tone: 'error' }));
  });

  it('a second removal ends the first one window at once', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.remove('b');
    });
    await act(async () => {
      await result.current.remove('c');
    });
    expect(api.remove).toHaveBeenCalledWith('b');
    expect(ids(result.current.photos)).toEqual(['a']);
  });

  it('a reorder while a photo is pending still names it at the end', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.remove('b');
    });
    await act(async () => {
      await result.current.makeMain('c');
    });
    expect(api.reorder).toHaveBeenCalledWith(['c', 'a', 'b']);
  });
});

describe('usePhotoGrid edge cases', () => {
  it('a DELETE that answers 404 counts as done: no restore, no error toast', async () => {
    const api = makeApi();
    api.remove.mockRejectedValue({ response: { status: 404 } });
    const { result } = await setup({}, api);
    await act(async () => {
      await result.current.remove('b');
    });
    mockToast.show.mockClear();
    await act(async () => {
      jest.advanceTimersByTime(UNDO_MS);
    });
    expect(ids(result.current.photos)).toEqual(['a', 'c']);
    expect(mockToast.show).not.toHaveBeenCalled();
  });

  it('undo into the first slot reloads so the view and the server agree', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.remove('a');
    });
    const { action } = mockToast.show.mock.calls[0][0];
    await act(async () => action.onPress());
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('after a failed write the queued ones are dropped and the list is reloaded', async () => {
    const api = makeApi();
    let failFirst: (e: Error) => void = () => undefined;
    api.reorder.mockReturnValueOnce(new Promise((_r, rej) => (failFirst = rej)));
    const { result } = await setup({}, api);
    await act(async () => {
      await result.current.drop(slotKeys(['b', 'a', 'c']));
      await result.current.drop(slotKeys(['b', 'c', 'a']));
    });
    await act(async () => {
      failFirst(new Error('500'));
    });
    await flush();
    expect(api.reorder).toHaveBeenCalledTimes(1);
    expect(ids(result.current.photos)).toEqual(['a', 'b', 'c']);
  });

  it('a partial replacement of the verified main photo still reports the badge change', async () => {
    const api = makeApi();
    api.reorder.mockRejectedValue(new Error('x'));
    const { result, onMainChanged } = await setup({ verified: true }, api);
    await act(async () => {
      await result.current.replace('a', 'library');
    });
    expect(onMainChanged).toHaveBeenCalledTimes(1);
  });
});

describe('usePhotoGrid add and replace', () => {
  it('flushes a pending removal before the upload, then reloads', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.remove('b');
    });
    await act(async () => {
      await result.current.add('library');
    });
    const removeOrder = api.remove.mock.invocationCallOrder[0];
    const uploadOrder = api.upload.mock.invocationCallOrder[0];
    expect(removeOrder).toBeLessThan(uploadOrder);
    expect(api.upload).toHaveBeenCalledWith('file://new.jpg');
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('runs prepare (onboarding creates the profile there) before the upload', async () => {
    const prepare = jest.fn().mockResolvedValue(undefined);
    const { result, api } = await setup({ prepare });
    await act(async () => {
      await result.current.add('library');
    });
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(prepare.mock.invocationCallOrder[0]).toBeLessThan(api.upload.mock.invocationCallOrder[0]);
  });

  it('does not upload when prepare fails, and says so', async () => {
    const prepare = jest.fn().mockRejectedValue(new Error('no profile'));
    const { result, api } = await setup({ prepare });
    await act(async () => {
      await result.current.add('library');
    });
    expect(api.upload).not.toHaveBeenCalled();
    expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
    expect(result.current.uploading).toBe(false);
  });

  it('a cancelled picker changes nothing', async () => {
    const { result, api, pick } = await setup();
    pick.mockResolvedValue(null);
    await act(async () => {
      await result.current.add('camera');
      await result.current.replace('b', 'camera');
    });
    expect(api.upload).not.toHaveBeenCalled();
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('shows an error toast when the upload fails', async () => {
    const api = makeApi();
    api.upload.mockRejectedValue(new Error('offline'));
    const { result } = await setup({}, api);
    await act(async () => {
      await result.current.add('library');
    });
    expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error' }));
    expect(result.current.uploading).toBe(false);
  });

  it('replace below the cap uploads first, moves the new photo into the slot and deletes the old one', async () => {
    const { result, api } = await setup();
    await act(async () => {
      await result.current.replace('b', 'library');
    });
    expect(api.upload).toHaveBeenCalledWith('file://new.jpg');
    expect(api.reorder).toHaveBeenCalledWith(['a', 'new', 'c', 'b']);
    expect(api.remove).toHaveBeenCalledWith('b');
    expect(result.current.busyId).toBeNull();
  });

  it('replacing the main photo of a verified person asks first', async () => {
    const { result, api, confirmMainChange } = await setup({ verified: true });
    confirmMainChange.mockResolvedValue(false);
    await act(async () => {
      await result.current.replace('a', 'library');
    });
    expect(api.upload).not.toHaveBeenCalled();
  });

  it('a failed replacement upload says nothing changed', async () => {
    const api = makeApi();
    api.upload.mockRejectedValue(new Error('offline'));
    const { result } = await setup({}, api);
    await act(async () => {
      await result.current.replace('b', 'library');
    });
    expect(api.remove).not.toHaveBeenCalled();
    expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Could not replace the photo. Nothing changed.' }));
  });
});
