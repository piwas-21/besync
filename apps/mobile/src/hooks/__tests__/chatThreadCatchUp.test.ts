const mockGetMessages = jest.fn();
jest.mock('../../api', () => ({
  chatApi: { getMessages: (...args: unknown[]) => mockGetMessages(...args) },
}));

import { fetchCatchUp } from '../chatThreadCatchUp';
import { MAX_GAP_PAGES, PAGE_SIZE } from '../chatThreadHelpers';
import type { Message } from '../../api';

const msg = (id: string) => ({ id }) as Message;
const page = (prefix: string, size = PAGE_SIZE) =>
  Array.from({ length: size }, (_, i) => msg(`${prefix}${i}`));
const current = () => true;

beforeEach(() => mockGetMessages.mockReset());

describe('fetchCatchUp', () => {
  it('returns the newest page for an empty list', async () => {
    const newest = page('n', 3);
    mockGetMessages.mockResolvedValueOnce(newest);
    const result = await fetchCatchUp('c1', [], current);
    expect(result).toEqual({ page: newest, reset: false, known: new Set() });
    expect(mockGetMessages).toHaveBeenCalledWith('c1', PAGE_SIZE);
  });

  it('pages back from the oldest fetched message until a known one appears', async () => {
    const first = page('a');
    const second = [...page('b', PAGE_SIZE - 1), msg('known')];
    mockGetMessages.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const result = await fetchCatchUp('c1', [msg('known')], current);
    expect(mockGetMessages).toHaveBeenLastCalledWith('c1', PAGE_SIZE, `a${PAGE_SIZE - 1}`);
    expect(result.reset).toBe(false);
    expect(result.page).toEqual([...first, ...second]);
  });

  it('resets to the newest page past MAX_GAP_PAGES', async () => {
    mockGetMessages.mockImplementation((_c: string, _l: number, before?: string) =>
      Promise.resolve(page(before ?? 'x'))
    );
    const result = await fetchCatchUp('c1', [msg('known')], current);
    expect(mockGetMessages).toHaveBeenCalledTimes(MAX_GAP_PAGES);
    expect(result.reset).toBe(true);
    expect(result.page).toHaveLength(PAGE_SIZE);
  });

  it('keeps what was collected and reports a failed older page', async () => {
    const first = page('a');
    const failure = new Error('net');
    mockGetMessages.mockResolvedValueOnce(first).mockRejectedValueOnce(failure);
    const result = await fetchCatchUp('c1', [msg('known')], current);
    expect(result).toMatchObject({ page: first, reset: true, failure });
  });

  it('stops as stale when the thread is no longer current', async () => {
    mockGetMessages.mockResolvedValueOnce(page('a'));
    const result = await fetchCatchUp('c1', [msg('known')], () => false);
    expect(result).toMatchObject({ page: [], reset: false, stale: true });
  });
});
