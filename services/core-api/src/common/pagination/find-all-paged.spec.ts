import { findAllPaged } from './find-all-paged';

describe('findAllPaged', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `id-${i}` }));

  it('returns a short set with one query', async () => {
    const fetchPage = jest.fn().mockResolvedValue(rows(2));
    await expect(findAllPaged(fetchPage, 5)).resolves.toEqual(rows(2));
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith({ take: 5 });
  });

  it('pages with an id cursor until a short page and returns every row in order', async () => {
    const all = rows(7);
    const fetchPage = jest.fn(
      async ({ take, cursor }: { take: number; cursor?: { id: string } }) => {
        const start = cursor ? all.findIndex((r) => r.id === cursor.id) + 1 : 0;
        return all.slice(start, start + take);
      }
    );
    await expect(findAllPaged(fetchPage, 3)).resolves.toEqual(all);
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(fetchPage).toHaveBeenNthCalledWith(2, { take: 3, cursor: { id: 'id-2' }, skip: 1 });
  });

  it('asks once more when the last page is exactly full, then stops on the empty page', async () => {
    const fetchPage = jest.fn().mockResolvedValueOnce(rows(3)).mockResolvedValueOnce([]);
    await expect(findAllPaged(fetchPage, 3)).resolves.toHaveLength(3);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('returns an empty list for no rows', async () => {
    await expect(findAllPaged(jest.fn().mockResolvedValue([]), 3)).resolves.toEqual([]);
  });
});
