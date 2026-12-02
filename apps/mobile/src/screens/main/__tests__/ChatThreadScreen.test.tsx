import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { conversation, message } from '../../../features/chat/__tests__/fixtures';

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
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const defaultParams = { conversationId: 'c1', otherUserId: 'them', otherUserName: 'Sam', otherUserPhotoUrl: 'https://x/p.jpg' };
let mockParams: Record<string, unknown> = defaultParams;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
const mockThread = jest.fn();
jest.mock('../../../hooks/useChatThread', () => ({ useChatThread: (...args: unknown[]) => mockThread(...args) }));
const mockPlanner = jest.fn();
jest.mock('../../../hooks/useDatePlan', () => ({ useDatePlan: () => mockPlanner() }));
jest.mock('../../../api/chat', () => {
  const actual = jest.requireActual('../../../api/chat');
  return { ...actual, chatApi: { getConversations: jest.fn(async () => []), closeConversation: jest.fn() } };
});
jest.mock('../../../api/safety', () => ({
  safetyApi: { blockUser: jest.fn(async () => undefined), reportUser: jest.fn(async () => ({})) },
  getSafetyErrorMessage: (_: unknown, fallback: string) => fallback,
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../services/safetyEvents', () => ({
  emitUserBlocked: jest.fn(),
  isUserBlocked: jest.fn(() => false),
  subscribeUserBlocked: jest.fn(() => () => undefined),
}));
import { ChatThreadScreen } from '../ChatThreadScreen';
import { recallConversation, rememberConversations } from '../../../features/chat/conversationStore';

const chatApi = jest.requireMock('../../../api/chat').chatApi as Record<string, jest.Mock>;
const safetyApi = jest.requireMock('../../../api/safety').safetyApi as Record<string, jest.Mock>;
const safetyEvents = jest.requireMock('../../../services/safetyEvents') as Record<string, jest.Mock>;
const track = jest.requireMock('../../../services/analytics').track as jest.Mock;

const thread = (extra: Record<string, unknown> = {}) => ({
  messages: [message({ id: 'm1', senderId: 'them', content: 'Hey there' })],
  closed: false,
  isLoading: false,
  isLoadingMore: false,
  hasMore: false,
  status: 'online',
  isOtherTyping: false,
  error: null,
  blockedReason: null,
  loadMore: jest.fn(),
  sendMessage: jest.fn(async () => true),
  notifyTyping: jest.fn(),
  ...extra,
});

const planner = (extra: Record<string, unknown> = {}) => ({
  availability: { myDates: [], overlap: [] },
  plan: null,
  loading: false,
  busy: false,
  error: null,
  canAnswer: false,
  setDates: jest.fn(async () => true),
  propose: jest.fn(async () => true),
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = defaultParams;
  rememberConversations([
    conversation('c1', {
      participants: [{ id: 'me' }, { id: 'them', name: 'Sam' }],
      openingContext: { fromUserId: 'them', note: 'Love your hiking answer', target: { type: 'prompt', id: 'p1' } },
    }),
  ]);
  mockThread.mockReturnValue(thread());
  mockPlanner.mockReturnValue(planner());
});

describe('ChatThreadScreen', () => {
  describe('empty thread greeting (T-100)', () => {
    const emptyThread = () => mockThread.mockReturnValue(thread({ messages: [] }));

    it('shows the opening card once, not in both the footer and the empty state (T-225 QA)', () => {
      mockThread.mockReturnValue(thread({ messages: [], hasMore: false }));
      render(<ChatThreadScreen />);
      expect(screen.getAllByTestId('opening-context')).toHaveLength(1);
    });

    it('addresses the other person by name', () => {
      emptyThread();
      render(<ChatThreadScreen />);
      expect(screen.getByText('Say hi to Sam')).toBeTruthy();
      expect(screen.queryByText('Say hi')).toBeNull();
    });

    it.each([['Your match'], ['Chat'], ['']])('uses the neutral copy while the name is the placeholder "%s"', (name) => {
      emptyThread();
      mockParams = { ...defaultParams, otherUserName: name };
      render(<ChatThreadScreen />);
      expect(screen.getByText('Say hi')).toBeTruthy();
      expect(screen.queryByText(/Say hi to/)).toBeNull();
    });
  });

  it('shows the opening context, the your-turn chip and starters; passes the closed flag to the hook', () => {
    render(<ChatThreadScreen />);
    expect(screen.getByTestId('opening-context')).toBeTruthy();
    expect(screen.getByText('Sam liked your answer')).toBeTruthy();
    expect(screen.getByLabelText('Your turn')).toBeTruthy();
    expect(screen.getByTestId('starters')).toBeTruthy();
    expect(mockThread).toHaveBeenCalledWith('c1', 'me', false);
  });

  it('opened from a push (not in memory): fetches the list and passes closed=true to the hook', async () => {
    rememberConversations([]);
    chatApi.getConversations.mockResolvedValueOnce([conversation('c1', { closed: true })]);
    render(<ChatThreadScreen />);
    await act(async () => undefined);
    expect(chatApi.getConversations).toHaveBeenCalledTimes(1);
    expect(mockThread).toHaveBeenLastCalledWith('c1', 'me', true);
  });

  it('renders keyed system messages with their copy, not the raw content', () => {
    mockThread.mockReturnValue(
      thread({ messages: [message({ id: 's1', senderId: 'them', systemKey: 'date_proposed', content: 'I would like to meet on 2026-12-05 at 19:30.' })] })
    );
    render(<ChatThreadScreen />);
    expect(screen.getByText('Sam suggested a date')).toBeTruthy();
    expect(screen.queryByText('I would like to meet on 2026-12-05 at 19:30.')).toBeNull();
  });

  it('a closed thread hides the composer and shows a read-only notice', () => {
    mockThread.mockReturnValue(thread({ closed: true }));
    render(<ChatThreadScreen />);
    expect(screen.getByTestId('thread-read-only')).toBeTruthy();
    expect(screen.getByText(/closed kindly. You can still read it/)).toBeTruthy();
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Plan a date' })).toBeNull();
  });

  it('sends through the hook, nudges first on an unkind text and tracks the first message', async () => {
    const t = thread();
    mockThread.mockReturnValue(t);
    render(<ChatThreadScreen />);
    fireEvent.changeText(screen.getByLabelText('Message'), 'you are so stupid');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send message' }));
    });
    expect(screen.getByText(/Are you sure\?/)).toBeTruthy();
    expect(t.sendMessage).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send anyway' }));
    });
    expect(t.sendMessage).toHaveBeenCalledWith('you are so stupid');
    expect(track).toHaveBeenCalledWith('first_message_sent');
  });

  it('opens Plan a date as a sheet and shows Ready to meet after a real exchange', () => {
    const many = ['1', '2', '3', '4', '5', '6'].map((id, i) =>
      message({ id, senderId: i % 2 ? 'me' : 'them', content: `m${id}` })
    );
    mockThread.mockReturnValue(thread({ messages: many }));
    render(<ChatThreadScreen />);
    fireEvent.press(within(screen.getByTestId('ready-to-meet')).getByRole('button', { name: 'Plan a date' }));
    expect(screen.getByTestId('plan-date-sheet')).toBeTruthy();
    expect(screen.getByText('When are you free?')).toBeTruthy();
  });

  it('closes kindly from the menu', async () => {
    chatApi.closeConversation.mockResolvedValue({ conversationId: 'c1', closedBy: 'me', message: {} });
    render(<ChatThreadScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('menuitem', { name: 'Close kindly' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Close the chat with Sam kindly' }));
    });
    expect(chatApi.closeConversation).toHaveBeenCalledWith('c1', 'thanks_not_a_match');
    expect(screen.getByTestId('thread-read-only')).toBeTruthy();
    expect(recallConversation('c1')?.closed).toBe(true);
  });

  it('Report opens the safety sheet at the reason step, in chat wording', () => {
    render(<ChatThreadScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('menuitem', { name: 'Report' }));
    expect(screen.getByText("Sam won't be told. They're blocked and hidden from you right away, and this chat ends.")).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    expect(screen.queryByTestId('safety-menu')).toBeNull();
    expect(safetyApi.blockUser).not.toHaveBeenCalled();
  });

  it('a report from the chat sends the conversation id and makes the thread unavailable', async () => {
    render(<ChatThreadScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('menuitem', { name: 'Report' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Spam' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    });
    expect(safetyApi.reportUser).toHaveBeenCalledWith({
      reportedUserId: 'them',
      reason: 'SPAM',
      description: undefined,
      conversationId: 'c1',
    });
    expect(screen.getByText("Our team will review it. Sam is blocked, so you won't see them again, and this chat has ended.")).toBeTruthy();
    // The thread reacts when the done step is dismissed, once.
    expect(safetyEvents.emitUserBlocked).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(safetyEvents.emitUserBlocked).toHaveBeenCalledTimes(1);
    expect(safetyEvents.emitUserBlocked).toHaveBeenCalledWith('them');
    expect(screen.getByText(/This conversation is unavailable. You blocked this user./)).toBeTruthy();
  });

  it('Block opens the confirm step, then calls the API, emits the safety event and tracks it', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(<ChatThreadScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('menuitem', { name: 'Block' }));
    expect(screen.getByText('Block Sam?')).toBeTruthy();
    expect(safetyApi.blockUser).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Block Sam' }));
    });
    expect(alert).not.toHaveBeenCalled();
    expect(safetyApi.blockUser).toHaveBeenCalledTimes(1);
    expect(safetyApi.blockUser).toHaveBeenCalledWith('them');
    expect(track).toHaveBeenCalledWith('block_submitted');
    expect(safetyEvents.emitUserBlocked).toHaveBeenCalledWith('them');
    expect(screen.getByTestId('thread-read-only')).toBeTruthy();
    alert.mockRestore();
  });
});
