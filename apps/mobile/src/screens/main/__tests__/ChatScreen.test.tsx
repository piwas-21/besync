import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { conversation, talking } from '../../../features/chat/__tests__/fixtures';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
// FlashList v2 needs native layout; in jest a FlatList renders the same items.
jest.mock('@shopify/flash-list', () => {
  const { FlatList } = jest.requireActual('react-native');
  return { FlashList: FlatList };
});
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
const mockAskInContext = jest.fn(async () => undefined);
jest.mock('../../../hooks/useNotifications', () => ({
  useNotifications: () => ({ askInContext: mockAskInContext }),
}));
jest.mock('../../../api/chat', () => {
  const actual = jest.requireActual('../../../api/chat');
  return {
    ...actual,
    chatApi: { getConversations: jest.fn(), getYourTurn: jest.fn(), closeConversation: jest.fn() },
  };
});

import { ChatScreen } from '../ChatScreen';
import { recallConversation } from '../../../features/chat/conversationStore';

const chatApi = jest.requireMock('../../../api/chat').chatApi as Record<string, jest.Mock>;
const OLD = '2026-11-01T09:00:00.000Z';
const QUIET = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
const RECENT = new Date(Date.now() - 60 * 60 * 1000).toISOString();

const list = [
  conversation('new'),
  talking('waiting', OLD, { yourTurn: true }),
  talking('theirs', RECENT),
  talking('stale', QUIET),
  talking('ancient', OLD),
  talking('done', OLD, { closed: true, closedAt: OLD }),
];

beforeEach(() => {
  jest.clearAllMocks();
  chatApi.getConversations.mockResolvedValue(list);
  chatApi.getYourTurn.mockResolvedValue({ yourTurnCount: 1, yourTurnCap: 6 });
  chatApi.closeConversation.mockResolvedValue({ conversationId: 'waiting', closedBy: 'me', message: {} });
});

const renderList = async () => {
  render(<ChatScreen />);
  await screen.findByText('Your turn · 1 of 6');
};

describe('ChatScreen', () => {
  it('does not ask for push permission when the tab opens (that moved to after the first like or match, T-220)', async () => {
    await renderList();
    expect(mockAskInContext).not.toHaveBeenCalled();
  });

  it('groups new matches, your turn (n of cap), their turn and closed chats', async () => {
    await renderList();
    expect(screen.getByText('New matches · 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New match: Person new. Say hello' })).toBeTruthy();
    expect(screen.getByText('Their turn')).toBeTruthy();
    expect(screen.getByText('Closed kindly')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Person waiting\. Your turn/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Person theirs\. Their turn/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Person done\. Closed, read only/ })).toBeTruthy();
    expect(recallConversation('waiting')?.yourTurn).toBe(true);
  });

  it('offers Reply / Close kindly on a quiet your-turn chat, only Close kindly on a quiet their-turn chat', async () => {
    await renderList();
    expect(screen.getAllByRole('button', { name: /^Close the chat with .* kindly$/ })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Close the chat with Person stale kindly' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reply to Person stale' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reply to Person theirs' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Reply to Person waiting' }));
    expect(mockNavigate).toHaveBeenCalledWith('ChatThread', expect.objectContaining({ conversationId: 'waiting', otherUserName: 'Person waiting' }));
  });

  it('closes kindly with the chosen key and shows the row as closed', async () => {
    await renderList();
    fireEvent.press(screen.getByRole('button', { name: 'Close the chat with Person waiting kindly' }));
    const sheet = screen.getByTestId('close-kindly-sheet');
    fireEvent.press(within(sheet).getByRole('button', { name: 'Not ready right now' }));
    await act(async () => {
      fireEvent.press(within(sheet).getByRole('button', { name: 'Close the chat with Person waiting kindly' }));
    });
    expect(chatApi.closeConversation).toHaveBeenCalledWith('waiting', 'not_ready');
    expect(screen.getByRole('button', { name: /^Person waiting\. Closed, read only/ })).toBeTruthy();
    expect(chatApi.getYourTurn).toHaveBeenCalledTimes(2);
    expect(recallConversation('waiting')?.closed).toBe(true);
  });

  it('tucks open chats quiet for 14+ days into a collapsed "Older chats (n)" group', async () => {
    await renderList();
    expect(screen.getByText('Older chats (1)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Person ancient\./ })).toBeNull();
    // owed replies and closed chats keep their place
    expect(screen.getByRole('button', { name: /^Person waiting\. Your turn/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Person done\. Closed, read only/ })).toBeTruthy();
    fireEvent.press(screen.getByTestId('older-chats-toggle'));
    expect(screen.getByRole('button', { name: /^Person ancient\./ })).toBeTruthy();
    fireEvent.press(screen.getByTestId('older-chats-toggle'));
    expect(screen.queryByRole('button', { name: /^Person ancient\./ })).toBeNull();
  });

  it('searches by name on the phone, ignoring groups, with an empty-result line', async () => {
    await renderList();
    const field = screen.getByLabelText('Search chats');
    fireEvent.changeText(field, 'PERSON anc');
    expect(screen.getByRole('button', { name: /^Person ancient\./ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Person theirs\./ })).toBeNull();
    expect(screen.queryByText(/^Older chats/)).toBeNull();

    fireEvent.changeText(field, 'nobody');
    expect(screen.getByText('No chats found')).toBeTruthy();
    expect(screen.getByText('Nobody in your chats matches "nobody".')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('Older chats (1)')).toBeTruthy();
  });

  it('shows an empty state and a retryable error', async () => {
    chatApi.getConversations.mockResolvedValueOnce([]);
    render(<ChatScreen />);
    expect(await screen.findByText('No chats yet')).toBeTruthy();
    screen.unmount();

    chatApi.getConversations.mockRejectedValueOnce({ response: { status: 500, data: {} } });
    render(<ChatScreen />);
    expect(await screen.findByText('Could not load your chats.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Your turn · 1 of 6')).toBeTruthy();
  });

  it('empty chats: illustration, one sentence and a Go to Discover button', async () => {
    chatApi.getConversations.mockResolvedValueOnce([]);
    render(<ChatScreen />);
    expect(await screen.findByText('No chats yet')).toBeTruthy();
    expect(screen.getByText('When you and someone like each other, your chat starts here.')).toBeTruthy();
    expect(screen.getByTestId('illustration', { hidden: true })).toBeTruthy();
    expect(screen.queryByText(/premium/i)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Go to Discover' }));
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Discover' });
  });

  it('a plain error that is not a network failure shows the generic error, not offline', async () => {
    chatApi.getConversations.mockRejectedValueOnce(new Error('Invalid base64url'));
    render(<ChatScreen />);
    expect(await screen.findByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText("You're offline")).toBeNull();
  });

  it('a request that never reached the server shows the offline state with a retry', async () => {
    chatApi.getConversations.mockRejectedValueOnce({ isAxiosError: true, message: 'Network Error' });
    render(<ChatScreen />);
    expect(await screen.findByText("You're offline")).toBeTruthy();
    expect(screen.getByText('Check your connection and try again.')).toBeTruthy();
    expect(screen.getByTestId('illustration', { hidden: true })).toBeTruthy();
    chatApi.getConversations.mockRejectedValueOnce({ response: { status: 500, data: {} } });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Something went wrong')).toBeTruthy();
  });
});
