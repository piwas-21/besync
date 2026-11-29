import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { conversation, message } from '../../../features/chat/__tests__/fixtures';
import { setLocaleForTests } from '../../../i18n';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({
    params: { conversationId: 'c1', otherUserId: 'them', otherUserName: 'Sam', otherUserPhotoUrl: null },
  }),
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
const mockThread = jest.fn();
jest.mock('../../../hooks/useChatThread', () => ({ useChatThread: (...args: unknown[]) => mockThread(...args) }));
jest.mock('../../../hooks/useDatePlan', () => ({
  useDatePlan: () => ({
    availability: { myDates: [], overlap: [] },
    plan: null,
    loading: false,
    busy: false,
    error: null,
    canAnswer: false,
  }),
}));
jest.mock('../../../api/chat', () => {
  const actual = jest.requireActual('../../../api/chat');
  return { ...actual, chatApi: { getConversations: jest.fn(async () => []), closeConversation: jest.fn() } };
});
jest.mock('../../../api/safety', () => ({
  safetyApi: { blockUser: jest.fn() },
  getSafetyErrorMessage: (_: unknown, fallback: string) => fallback,
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../services/safetyEvents', () => ({
  emitUserBlocked: jest.fn(),
  isUserBlocked: jest.fn(() => false),
  subscribeUserBlocked: jest.fn(() => () => undefined),
}));
jest.mock('../../../components/ReportModal', () => ({ ReportModal: () => null }));

import { ChatThreadScreen } from '../ChatThreadScreen';
import { rememberConversations } from '../../../features/chat/conversationStore';

const thread = (blockedReason: string | null) => ({
  messages: [message({ id: 'm1', senderId: 'them', content: 'Hey there' })],
  closed: false,
  isLoading: false,
  isLoadingMore: false,
  hasMore: false,
  status: 'online',
  isOtherTyping: false,
  error: null,
  blockedReason,
  loadMore: jest.fn(),
  sendMessage: jest.fn(async () => true),
  notifyTyping: jest.fn(),
});

describe('T-110 ChatThreadScreen unavailable copy in Dutch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('nl');
    rememberConversations([conversation('c1', { participants: [{ id: 'me' }, { id: 'them', name: 'Sam' }] })]);
  });
  afterEach(() => setLocaleForTests(null));

  it.each([
    ['This conversation is no longer available', 'Dit gesprek is niet beschikbaar. Je kunt hier geen berichten meer sturen.'],
    ['This conversation is not available.', 'Dit gesprek is niet beschikbaar. Je kunt hier geen berichten meer sturen.'],
    ['User is blocked', 'Dit gesprek is niet beschikbaar. Een van jullie heeft de ander geblokkeerd.'],
    ['You are not matched with this user', 'Dit gesprek is niet beschikbaar. Jullie hebben geen match meer.'],
    ['Forbidden resource', 'Dit gesprek is niet beschikbaar. Je kunt hier nu geen berichten sturen.'],
  ])('maps the server reason %j to Dutch without the server text', (reason, expected) => {
    mockThread.mockReturnValue(thread(reason));
    render(<ChatThreadScreen />);
    expect(screen.getByText(expected)).toBeTruthy();
    expect(screen.queryByText(new RegExp(reason.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeNull();
    expect(screen.queryByLabelText('Bericht')).toBeNull();
  });
});
