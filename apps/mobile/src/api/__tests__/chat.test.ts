const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: {
    patch: (...args: unknown[]) => mockPatch(...args),
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import { chatApi, CLOSE_MESSAGE_KEYS, getOtherParticipant } from '../chat';

const conv = (participants: unknown) => ({ id: 'c1', participants }) as never;

describe('getOtherParticipant', () => {
  it('handles string participants', () => {
    expect(getOtherParticipant(conv(['me', 'them']), 'me')).toEqual({
      id: 'them',
      name: 'Your match',
      photoUrl: null,
    });
  });
  it('handles object participants', () => {
    const out = getOtherParticipant(
      conv([{ id: 'me', name: 'Me' }, { id: 'them', name: '  Ann ', photoUrl: 'http://p' }]),
      'me',
    );
    expect(out).toEqual({ id: 'them', name: 'Ann', photoUrl: 'http://p' });
  });
  it('handles mixed participants', () => {
    expect(getOtherParticipant(conv(['me', { id: 'them', name: 'Bo' }]), 'me').id).toBe('them');
  });
  it.each([undefined, ''])('returns id null when current user id is %p', (id) => {
    expect(getOtherParticipant(conv(['a', 'b']), id as never)).toEqual({
      id: null,
      name: 'Your match',
      photoUrl: null,
    });
  });
  it('never throws on missing/odd participants', () => {
    expect(getOtherParticipant(conv(undefined), 'me').id).toBeNull();
    expect(getOtherParticipant(conv([]), 'me').id).toBeNull();
    expect(getOtherParticipant(conv(['me']), 'me').id).toBeNull();
    expect(() => getOtherParticipant(conv([null, { id: 'x' }]), 'me')).not.toThrow();
  });
  it('falls back to default name when blank', () => {
    expect(getOtherParticipant(conv([{ id: 'x', name: '   ' }]), 'me').name).toBe('Your match');
  });
});

describe('chatApi your turn and close kindly', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the your-turn counter', async () => {
    mockGet.mockResolvedValue({ data: { yourTurnCount: 3, yourTurnCap: 6 } });
    await expect(chatApi.getYourTurn()).resolves.toEqual({ yourTurnCount: 3, yourTurnCap: 6 });
    expect(mockGet).toHaveBeenCalledWith('/chat/your-turn');
  });

  it('closes with a message key', async () => {
    const payload = { conversationId: 'c1', closedBy: 'me', message: { id: 'm1' } };
    mockPost.mockResolvedValue({ data: payload });
    await expect(chatApi.closeConversation('c1', 'not_ready')).resolves.toEqual(payload);
    expect(mockPost).toHaveBeenCalledWith('/chat/conversations/c1/close', {
      messageKey: 'not_ready',
    });
  });

  it('closes without a key (server default) with an empty body', async () => {
    mockPost.mockResolvedValue({ data: {} });
    await chatApi.closeConversation('c1');
    expect(mockPost).toHaveBeenCalledWith('/chat/conversations/c1/close', {});
  });

  it('asks for a voice upload slot with the duration only', async () => {
    mockPost.mockResolvedValue({ data: { voiceKey: 'voice/u/chat/k.m4a', uploadUrl: 'https://s3', expiresIn: 300 } });
    const slot = await chatApi.requestVoiceUpload('c1', 12);
    expect(mockPost).toHaveBeenCalledWith('/chat/conversations/c1/voice-upload', { durationSec: 12 });
    expect(slot.voiceKey).toBe('voice/u/chat/k.m4a');
  });

  it('reads and updates the chat settings', async () => {
    mockGet.mockResolvedValue({ data: { readReceipts: true } });
    expect(await chatApi.getSettings()).toEqual({ readReceipts: true });
    expect(mockGet).toHaveBeenCalledWith('/chat/settings');
    mockPatch.mockResolvedValue({ data: { readReceipts: false } });
    expect(await chatApi.updateSettings({ readReceipts: false })).toEqual({ readReceipts: false });
    expect(mockPatch).toHaveBeenCalledWith('/chat/settings', { readReceipts: false });
  });

  it('offers the three server close keys with English copy', () => {
    expect(CLOSE_MESSAGE_KEYS.map((k) => k.key)).toEqual([
      'thanks_not_a_match',
      'not_ready',
      'met_someone',
    ]);
    CLOSE_MESSAGE_KEYS.forEach((k) => {
      expect(k.label.length).toBeGreaterThan(0);
      expect(k.message).toMatch(/wish you all the best/);
    });
  });
});
