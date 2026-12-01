const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import { likesApi } from '../likes';

beforeEach(() => jest.clearAllMocks());

describe('likesApi', () => {
  it('returns the summary payload as is', async () => {
    const summary = {
      count: 2,
      identityVisible: false,
      items: [{ target: null }, { target: { type: 'photo', id: 'p' } }],
    };
    mockGet.mockResolvedValue({ data: summary });
    await expect(likesApi.getSummary()).resolves.toEqual(summary);
    expect(mockGet).toHaveBeenCalledWith('/discovery/likes/received/summary');
  });

  it('unwraps the received likes', async () => {
    const likes = [{ id: 'l1', fromUserId: 'a', liker: { id: 'a', displayName: 'Sam' } }];
    mockGet.mockResolvedValue({ data: { likes } });
    await expect(likesApi.getReceived()).resolves.toEqual(likes);
    expect(mockGet).toHaveBeenCalledWith('/discovery/likes/received');
  });

  it('reads the next like and the waiting count', async () => {
    const next = { like: { id: 'l1', note: 'Hi', liker: { displayName: 'Sam' } }, count: 3 };
    mockGet.mockResolvedValue({ data: next });
    await expect(likesApi.getNext()).resolves.toEqual(next);
    expect(mockGet).toHaveBeenCalledWith('/discovery/likes/received/next');
  });

  it('likes back with a POST to the like-back route and returns the match result', async () => {
    mockPost.mockResolvedValue({ data: { success: true, isMatch: true, matchId: 'm1' } });
    await expect(likesApi.likeBack('like/1')).resolves.toEqual({ success: true, isMatch: true, matchId: 'm1' });
    expect(mockPost).toHaveBeenCalledWith('/discovery/likes/received/like%2F1/like-back');
  });

  it('dismisses a like with a POST to its dismiss route', async () => {
    mockPost.mockResolvedValue({ data: undefined });
    await expect(likesApi.dismiss('like/1')).resolves.toBeUndefined();
    expect(mockPost).toHaveBeenCalledWith('/discovery/likes/received/like%2F1/dismiss');
  });
});
