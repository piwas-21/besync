const mockDelete = jest.fn();
const mockPut = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: {
    delete: (...args: unknown[]) => mockDelete(...args),
    put: (...args: unknown[]) => mockPut(...args),
  },
}));

import { discoveryApi } from '../discover';

beforeEach(() => jest.clearAllMocks());

describe('discoveryApi.resetFilterSettings', () => {
  it('returns what the account answers: without Premium the paused values stay (non-null updatedAt)', async () => {
    const answer = { filters: { smoking: ['NEVER'] }, dealbreakers: ['smoking'], runOut: false, updatedAt: 's9', premium: false };
    mockDelete.mockResolvedValue({ data: answer });
    await expect(discoveryApi.resetFilterSettings()).resolves.toEqual(answer);
    expect(mockDelete).toHaveBeenCalledWith('/discovery/filters');
  });

  it.each([['an empty string', ''], ['no body', undefined], ['a body without filters', { ok: true }]])(
    'returns undefined for %s (an older server)',
    async (_name, data) => {
      mockDelete.mockResolvedValue({ data });
      await expect(discoveryApi.resetFilterSettings()).resolves.toBeUndefined();
    },
  );
});

describe('discoveryApi.saveFilterSettings', () => {
  it('adds the cleared keys to the body only when there are some', async () => {
    mockPut.mockResolvedValue({ data: { updatedAt: 's2' } });
    await discoveryApi.saveFilterSettings({ minAge: 30 }, ['smoking']);
    expect(mockPut).toHaveBeenLastCalledWith('/discovery/filters', { minAge: 30, clear: ['smoking'] });
    await discoveryApi.saveFilterSettings({ minAge: 30 }, []);
    expect(mockPut).toHaveBeenLastCalledWith('/discovery/filters', { minAge: 30 });
  });
});
