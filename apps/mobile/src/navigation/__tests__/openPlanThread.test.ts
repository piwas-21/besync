import { openPlanThread } from '../openPlanThread';
import { navigationRef } from '../navigationRef';
import { chatApi, getOtherParticipant } from '../../api/chat';

jest.mock('../navigationRef', () => ({
  navigationRef: { navigate: jest.fn(), dispatch: jest.fn(), getCurrentRoute: jest.fn(), getRootState: jest.fn() },
}));
jest.mock('../../api/chat', () => ({
  chatApi: { getConversations: jest.fn() },
  getOtherParticipant: jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  CommonActions: { setParams: (params: unknown) => ({ type: 'SET_PARAMS', payload: { params } }) },
}));
jest.mock('../../i18n', () => ({ t: (key: string) => key }));

const nav = navigationRef as unknown as {
  navigate: jest.Mock;
  dispatch: jest.Mock;
  getCurrentRoute: jest.Mock;
  getRootState: jest.Mock;
};
const getConversations = chatApi.getConversations as jest.Mock;
const getOther = getOtherParticipant as jest.Mock;

const flush = () => new Promise((resolve) => setImmediate(resolve));
const onThread = (conversationId: string, key = `key-${conversationId}`) => {
  nav.getCurrentRoute.mockReturnValue({ key, name: 'ChatThread', params: { conversationId } });
  nav.getRootState.mockReturnValue({ routes: [{ key: 'main' }, { key }] });
};

beforeEach(() => {
  jest.clearAllMocks();
  getOther.mockReturnValue({ id: 'u2', name: 'Sam', photoUrl: 'p.jpg' });
});

describe('openPlanThread (T-100)', () => {
  it('opens the thread at once with the neutral title', () => {
    getConversations.mockReturnValue(new Promise(() => undefined));
    openPlanThread('c1', 'me');
    expect(nav.navigate).toHaveBeenCalledWith('ChatThread', {
      conversationId: 'c1',
      otherUserId: null,
      otherUserName: 'dates.push.fallbackName',
      otherUserPhotoUrl: null,
    });
  });

  it('sets the resolved params when the thread is still on top', async () => {
    getConversations.mockResolvedValue([{ id: 'c1' }]);
    onThread('c1');
    openPlanThread('c1', 'me');
    await flush();
    expect(nav.dispatch).toHaveBeenCalledWith({
      type: 'SET_PARAMS',
      payload: { params: { otherUserId: 'u2', otherUserName: 'Sam', otherUserPhotoUrl: 'p.jpg' } },
      source: 'key-c1',
    });
  });

  it('still fills the thread when another screen was pushed over it', async () => {
    getConversations.mockResolvedValue([{ id: 'c1' }]);
    onThread('c1');
    openPlanThread('c1', 'me');
    // a screen (for example a profile) is pushed over the thread before the lookup resolves
    nav.getCurrentRoute.mockReturnValue({ key: 'profile', name: 'UserProfile', params: {} });
    nav.getRootState.mockReturnValue({ routes: [{ key: 'main' }, { key: 'key-c1' }, { key: 'profile' }] });
    await flush();
    expect(nav.dispatch).toHaveBeenCalledWith(expect.objectContaining({ source: 'key-c1' }));
  });

  it('finds the thread route inside a nested navigator state', async () => {
    getConversations.mockResolvedValue([{ id: 'c1' }]);
    onThread('c1');
    openPlanThread('c1', 'me');
    nav.getRootState.mockReturnValue({ routes: [{ key: 'root', state: { routes: [{ key: 'key-c1' }] } }] });
    await flush();
    expect(nav.dispatch).toHaveBeenCalledWith(expect.objectContaining({ source: 'key-c1' }));
  });

  it('keeps the fallback when the other participant has no id', async () => {
    getConversations.mockResolvedValue([{ id: 'c1' }]);
    getOther.mockReturnValue({ id: null, name: 'Sam', photoUrl: null });
    onThread('c1');
    openPlanThread('c1', 'me');
    await flush();
    expect(getOther).toHaveBeenCalledWith({ id: 'c1' }, 'me');
    expect(nav.dispatch).not.toHaveBeenCalled();
  });

  it('does nothing when the user navigated away', async () => {
    getConversations.mockResolvedValue([{ id: 'c1' }]);
    onThread('c1');
    openPlanThread('c1', 'me');
    nav.getCurrentRoute.mockReturnValue({ key: 'main', name: 'Main', params: undefined });
    nav.getRootState.mockReturnValue({ routes: [{ key: 'main' }] });
    await flush();
    expect(nav.dispatch).not.toHaveBeenCalled();
  });

  it('does nothing when the thread was replaced by another thread', async () => {
    getConversations.mockResolvedValue([{ id: 'c1' }]);
    onThread('c1');
    openPlanThread('c1', 'me');
    onThread('c2');
    await flush();
    expect(nav.dispatch).not.toHaveBeenCalled();
  });

  it('keeps the fallback when the lookup fails', async () => {
    getConversations.mockRejectedValue(new Error('network'));
    onThread('c1');
    openPlanThread('c1', 'me');
    await flush();
    expect(nav.dispatch).not.toHaveBeenCalled();
  });

  it('keeps the fallback when the conversation is not in the list', async () => {
    getConversations.mockResolvedValue([{ id: 'other' }]);
    onThread('c1');
    openPlanThread('c1', 'me');
    await flush();
    expect(nav.dispatch).not.toHaveBeenCalled();
  });

  it('skips the lookup without a signed-in user id', () => {
    openPlanThread('c1', undefined);
    expect(nav.navigate).toHaveBeenCalled();
    expect(getConversations).not.toHaveBeenCalled();
  });
});
