/**
 * Reads a complete result set in id-cursor pages, so a large set is never fetched in one query.
 * Used where completeness is required (GDPR export) but the table can grow.
 *
 * `fetchPage` must order by a total order that ends in `id` (for example
 * `[{ createdAt: 'asc' }, { id: 'asc' }]`) and spread the given paging args into `findMany`.
 *
 * @module Common/Pagination
 */

export const FIND_ALL_PAGE_SIZE = 1000;

export interface PageArgs {
  take: number;
  cursor?: { id: string };
  skip?: number;
}

export async function findAllPaged<T extends { id: string }>(
  fetchPage: (args: PageArgs) => Promise<T[]>,
  pageSize: number = FIND_ALL_PAGE_SIZE
): Promise<T[]> {
  const all: T[] = [];
  let cursor: { id: string } | undefined;
  for (;;) {
    const page = await fetchPage(cursor ? { take: pageSize, cursor, skip: 1 } : { take: pageSize });
    all.push(...page);
    if (page.length < pageSize) return all;
    const last = page[page.length - 1];
    if (!last) return all;
    cursor = { id: last.id };
  }
}
