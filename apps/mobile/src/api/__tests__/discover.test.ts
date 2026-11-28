const mockPost = jest.fn();
const mockGet = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: {
    post: (...args: unknown[]) => mockPost(...args),
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

import { discoveryApi } from '../discover';

beforeEach(() => {
  jest.clearAllMocks();
  mockPost.mockResolvedValue({ data: { success: true, isMatch: false } });
});

describe('discoveryApi.like', () => {
  it('posts only the user id when there is no content', async () => {
    await discoveryApi.like('u');
    expect(mockPost).toHaveBeenCalledWith('/discovery/like', { toUserId: 'u' });
  });

  it('leaves out blank and empty fields', async () => {
    await discoveryApi.like('u', {
      targetType: 'prompt',
      targetId: 'p',
      note: ' ',
      privateNote: '',
    });
    expect(mockPost).toHaveBeenCalledWith('/discovery/like', {
      toUserId: 'u',
      targetType: 'prompt',
      targetId: 'p',
    });
  });

  it('sends a trimmed note and private note with a photo target', async () => {
    await discoveryApi.like('u', {
      targetType: 'photo',
      targetId: 'ph',
      note: '  nice dog  ',
      privateNote: 'ask about the trip',
    });
    expect(mockPost).toHaveBeenCalledWith('/discovery/like', {
      toUserId: 'u',
      targetType: 'photo',
      targetId: 'ph',
      note: 'nice dog',
      privateNote: 'ask about the trip',
    });
  });

  it('returns the opening context of a match', async () => {
    const openingContext = { fromUserId: 'a', note: 'hi', target: { type: 'photo', id: 'ph' } };
    mockPost.mockResolvedValue({
      data: { success: true, isMatch: true, matchId: 'm', openingContext },
    });
    await expect(discoveryApi.like('u', { note: 'hi' })).resolves.toMatchObject({
      isMatch: true,
      openingContext,
    });
  });
});

describe('discoveryApi likes lists', () => {
  it('unwraps the received likes', async () => {
    const likes = [{ id: 'l1', fromUserId: 'a' }];
    mockGet.mockResolvedValue({ data: { likes } });
    await expect(discoveryApi.getReceivedLikes()).resolves.toEqual(likes);
    expect(mockGet).toHaveBeenCalledWith('/discovery/likes/received');
  });

  it('unwraps the sent likes', async () => {
    const likes = [{ id: 'l2', toUserId: 'b', privateNote: 'x' }];
    mockGet.mockResolvedValue({ data: { likes } });
    await expect(discoveryApi.getSentLikes()).resolves.toEqual(likes);
    expect(mockGet).toHaveBeenCalledWith('/discovery/likes/sent');
  });
});
