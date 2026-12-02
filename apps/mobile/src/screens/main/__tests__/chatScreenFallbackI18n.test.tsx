import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { setLocaleForTests } from '../../../i18n';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('@shopify/flash-list', () => {
  const { FlatList } = jest.requireActual('react-native');
  return { FlashList: FlatList };
});
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useNavigation: () => ({ navigate: jest.fn() }),
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
jest.mock('../../../hooks/useNotifications', () => ({
  useNotifications: () => ({ askInContext: jest.fn(async () => undefined) }),
}));
jest.mock('../../../api/chat', () => {
  const actual = jest.requireActual('../../../api/chat');
  return {
    ...actual,
    chatApi: { getConversations: jest.fn(), getYourTurn: jest.fn(), closeConversation: jest.fn() },
  };
});

import { ChatScreen } from '../ChatScreen';
import { rememberConversations } from '../../../features/chat/conversationStore';

const chatApi = jest.requireMock('../../../api/chat').chatApi as Record<string, jest.Mock>;

describe('T-110 ChatScreen fallbacks in Dutch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    rememberConversations([]);
    setLocaleForTests('nl');
    chatApi.getYourTurn.mockResolvedValue({ yourTurnCount: 0, yourTurnCap: 6 });
  });
  afterEach(() => setLocaleForTests(null));

  it('shows the Dutch load failure and retry', async () => {
    chatApi.getConversations.mockRejectedValue({ response: { status: 500, data: {} } });
    render(<ChatScreen />);
    expect(await screen.findByText('Je chats konden niet worden geladen.')).toBeTruthy();
    expect(screen.getByText('Er ging iets mis')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Opnieuw proberen' })).toBeTruthy();
  });

  it('shows the Dutch offline state when the request never arrived', async () => {
    chatApi.getConversations.mockRejectedValue({ isAxiosError: true, message: 'network' });
    render(<ChatScreen />);
    expect(await screen.findByText('Je bent offline')).toBeTruthy();
    expect(screen.getByText('Controleer je verbinding en probeer het opnieuw.')).toBeTruthy();
  });

  it('shows the Dutch empty state', async () => {
    chatApi.getConversations.mockResolvedValue([]);
    render(<ChatScreen />);
    expect(await screen.findByText('Nog geen chats')).toBeTruthy();
    expect(screen.getByText('Als jij en iemand anders elkaar leuk vinden, begint jullie chat hier.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Naar Ontdekken' })).toBeTruthy();
  });
});
