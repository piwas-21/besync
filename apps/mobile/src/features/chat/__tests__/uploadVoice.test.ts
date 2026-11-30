import { chatApi } from '../../../api/chat';
import { uploadVoiceNote, VoiceUploadError } from '../uploadVoice';

jest.mock('../../../api/chat', () => ({
  VOICE_CONTENT_TYPE: 'audio/mp4',
  chatApi: { requestVoiceUpload: jest.fn() },
}));

const request = chatApi.requestVoiceUpload as jest.Mock;
const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  request.mockResolvedValue({ voiceKey: 'voice/u/chat/k.m4a', uploadUrl: 'https://s3/put', expiresIn: 300 });
});

describe('uploadVoiceNote', () => {
  it('asks for a slot, PUTs the file as audio/mp4 and returns the key', async () => {
    const blob = { size: 10 };
    fetchMock
      .mockResolvedValueOnce({ blob: async () => blob })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    const out = await uploadVoiceNote('c1', 'file:///a.m4a', 5);
    expect(request).toHaveBeenCalledWith('c1', 5);
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'file:///a.m4a');
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'https://s3/put', {
      method: 'PUT',
      headers: { 'Content-Type': 'audio/mp4' },
      body: blob,
    });
    expect(out).toEqual({ voiceKey: 'voice/u/chat/k.m4a', durationSec: 5 });
  });

  it('throws VoiceUploadError when storage refuses the file', async () => {
    fetchMock
      .mockResolvedValueOnce({ blob: async () => ({}) })
      .mockResolvedValueOnce({ ok: false, status: 403 });
    await expect(uploadVoiceNote('c1', 'file:///a.m4a', 5)).rejects.toBeInstanceOf(VoiceUploadError);
  });

  it('does not touch the file when the API refuses the slot', async () => {
    request.mockRejectedValue(new Error('400'));
    await expect(uploadVoiceNote('c1', 'file:///a.m4a', 5)).rejects.toThrow('400');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
