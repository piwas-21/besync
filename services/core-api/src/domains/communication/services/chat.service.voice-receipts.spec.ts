/**
 * Chat Service - T-121: voice messages and read receipt masking.
 */

import { ChatService } from './chat.service';
import { VoiceMessageService } from './voice-message.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const CONV = '44444444-4444-4444-8444-444444444444';
const MATCH = '55555555-5555-4555-8555-555555555555';
const UPLOAD = `voice/${ME}/chat-upload/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.m4a`;
const KEY = `voice/${ME}/chat/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.m4a`;
const PLAY_URL = 'https://r2/get?sig=1';

function row(over: Record<string, unknown> = {}) {
  return {
    id: 'm1',
    conversationId: CONV,
    senderId: ME,
    content: 'hi',
    isVoiceNote: false,
    isRead: false,
    voiceKey: null,
    voiceDurationSec: null,
    createdAt: new Date('2026-11-30T10:00:00Z'),
    expiresAt: new Date('2026-12-01T10:00:00Z'),
    systemKey: null,
    systemRef: null,
    systemReason: null,
    ...over,
  };
}

const conversation = (matchOver: Record<string, unknown> = {}) => ({
  id: CONV,
  match: { id: MATCH, user1Id: ME, user2Id: OTHER, status: 'ACTIVE', ...matchOver },
});

function build(receiptsOff: string[] = []) {
  const prisma = {
    conversation: {
      findUnique: jest.fn().mockResolvedValue(conversation()),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    message: {
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => row(data)),
    },
    match: { findMany: jest.fn().mockResolvedValue([]) },
    like: { findMany: jest.fn().mockResolvedValue([]) },
    syncSignal: { findMany: jest.fn().mockResolvedValue([]) },
    block: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([
        { id: ME, accountStatus: 'ACTIVE' },
        { id: OTHER, accountStatus: 'ACTIVE' },
      ]),
    },
  };
  const storage = {
    generateChatVoiceKey: jest.fn().mockReturnValue(KEY),
    generateChatVoiceUploadKey: jest.fn().mockReturnValue(UPLOAD),
    getPresignedUploadUrl: jest
      .fn()
      .mockResolvedValue({ url: 'https://r2/put', key: UPLOAD, expiresIn: 120 }),
    copyObject: jest.fn().mockResolvedValue(undefined),
    deleteObject: jest.fn().mockResolvedValue(undefined),
    getPresignedDownloadUrl: jest.fn().mockResolvedValue(PLAY_URL),
    getObjectSize: jest.fn().mockResolvedValue(50_000),
  };
  const off = new Set(receiptsOff);
  const receipts = {
    usersWithReceiptsOff: jest.fn(async (ids: string[]) => new Set(ids.filter((i) => off.has(i)))),
    bothOn: jest.fn(async (a: string, b: string) => !off.has(a) && !off.has(b)),
  };
  const voice = new VoiceMessageService(
    storage as never,
    new RecordStoreService(createMockRedisService())
  );
  const service = new ChatService(prisma as never, voice, receipts as never);
  return { service, prisma, storage, receipts };
}

const voiceDto = (over: Record<string, unknown> = {}) => ({
  conversationId: CONV,
  isVoiceNote: true,
  voiceKey: UPLOAD,
  voiceDurationSec: 12,
  ...over,
});

describe('ChatService voice messages', () => {
  it('stores a voice message with key, duration and the fixed fallback content (no text rules)', async () => {
    const { service, prisma, storage } = build();

    const result = await service.sendMessage(ME, voiceDto({ content: 'ignored text' }));

    // copy on send: the message holds the fresh copy, the client-writable upload is removed
    expect(storage.copyObject).toHaveBeenCalledWith(UPLOAD, KEY);
    expect(storage.deleteObject).toHaveBeenCalledWith(UPLOAD);
    expect(storage.deleteObject).not.toHaveBeenCalledWith(KEY);

    expect(prisma.message.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        content: 'Voice message',
        isVoiceNote: true,
        voiceKey: KEY,
        voiceDurationSec: 12,
      }),
    });
    expect(result).toMatchObject({
      isVoiceNote: true,
      voiceUrl: PLAY_URL,
      voiceDurationSec: 12,
      isRead: false,
    });
  });

  it('refuses isVoiceNote without a recording and stores nothing', async () => {
    const { service, prisma } = build();
    await expect(
      service.sendMessage(ME, { conversationId: CONV, isVoiceNote: true })
    ).rejects.toMatchObject({ response: { code: 'VOICE_INVALID' } });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it('refuses a key of another user', async () => {
    const { service, prisma } = build();
    const foreign = `voice/${OTHER}/chat-upload/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.m4a`;
    await expect(service.sendMessage(ME, voiceDto({ voiceKey: foreign }))).rejects.toMatchObject({
      response: { code: 'VOICE_INVALID' },
    });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it('refuses a missing upload, an oversize upload and an oversize copy (deleting the copy)', async () => {
    const { service, storage, prisma } = build();

    storage.getObjectSize.mockResolvedValueOnce(null);
    await expect(service.sendMessage(ME, voiceDto())).rejects.toMatchObject({
      response: { code: 'VOICE_NOT_FOUND' },
    });

    storage.getObjectSize.mockResolvedValueOnce(3 * 1024 * 1024);
    await expect(service.sendMessage(ME, voiceDto())).rejects.toMatchObject({
      response: { code: 'VOICE_TOO_LARGE' },
    });

    // the copy is larger than the upload said (swapped in between): copy removed, refused
    storage.getObjectSize.mockResolvedValueOnce(50_000).mockResolvedValueOnce(3 * 1024 * 1024);
    await expect(service.sendMessage(ME, voiceDto())).rejects.toMatchObject({
      response: { code: 'VOICE_TOO_LARGE' },
    });
    expect(storage.deleteObject).toHaveBeenCalledWith(KEY);
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it('lets only one of two concurrent sends of the same upload through', async () => {
    const { service, prisma } = build();
    const results = await Promise.allSettled([
      service.sendMessage(ME, voiceDto()),
      service.sendMessage(ME, voiceDto()),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ response: { code: 'VOICE_ALREADY_USED' } });
    expect(prisma.message.create).toHaveBeenCalledTimes(1);
  });

  it('a second send of the same upload after success is refused (upload gone / claimed)', async () => {
    const { service, storage } = build();
    await service.sendMessage(ME, voiceDto());
    storage.getObjectSize.mockResolvedValue(null);
    await expect(service.sendMessage(ME, voiceDto())).rejects.toMatchObject({
      status: 400,
      response: { code: expect.stringMatching(/VOICE_(ALREADY_USED|NOT_FOUND)/) },
    });
  });

  it('removes the copy and frees the upload when the message could not be stored', async () => {
    const { service, prisma, storage } = build();
    prisma.message.create.mockRejectedValueOnce(new Error('db down'));
    await expect(service.sendMessage(ME, voiceDto())).rejects.toThrow('db down');
    expect(storage.deleteObject).toHaveBeenCalledWith(KEY);
    expect(storage.deleteObject).not.toHaveBeenCalledWith(UPLOAD);

    // the same upload can be sent again
    await expect(service.sendMessage(ME, voiceDto())).resolves.toMatchObject({
      voiceUrl: PLAY_URL,
    });
  });

  it('still succeeds when deleting the upload fails (best effort)', async () => {
    const { service, storage } = build();
    storage.deleteObject.mockRejectedValue(new Error('r2 down'));
    await expect(service.sendMessage(ME, voiceDto())).resolves.toMatchObject({
      voiceUrl: PLAY_URL,
    });
  });

  it('refuses a text message without content', async () => {
    const { service } = build();
    await expect(service.sendMessage(ME, { conversationId: CONV })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('answers the same refusals for the upload as for sending (closed kindly: 409, stranger: 403)', async () => {
    const { service, prisma } = build();
    prisma.conversation.findUnique.mockResolvedValueOnce(conversation({ status: 'UNMATCHED' }));
    await expect(service.createVoiceUpload(ME, CONV)).rejects.toMatchObject({
      status: 409,
      response: { code: 'CONVERSATION_CLOSED' },
    });

    await expect(service.createVoiceUpload('someone-else', CONV)).rejects.toMatchObject({
      status: 403,
      response: { code: 'NOT_PARTICIPANT' },
    });

    prisma.block.findFirst.mockResolvedValueOnce({ id: 'b1' });
    await expect(service.createVoiceUpload(ME, CONV)).rejects.toMatchObject({
      status: 403,
      response: { code: 'CONVERSATION_UNAVAILABLE' },
    });
  });

  it('createVoiceUpload returns the presigned upload for a participant', async () => {
    const { service, storage } = build();
    await expect(service.createVoiceUpload(ME, CONV)).resolves.toEqual({
      voiceKey: UPLOAD,
      uploadUrl: 'https://r2/put',
      expiresIn: 120,
    });
    expect(storage.getPresignedUploadUrl).toHaveBeenCalledWith(UPLOAD, 'audio/mp4', 120);
  });

  it('getMessages adds a presigned play url to voice messages only', async () => {
    const { service, prisma, storage } = build();
    prisma.message.findMany.mockResolvedValue([
      row({
        id: 'v',
        isVoiceNote: true,
        voiceKey: KEY,
        voiceDurationSec: 7,
        content: 'Voice message',
      }),
      row({ id: 't' }),
    ]);

    const result = await service.getMessages(ME, CONV);

    expect(result[0]).toMatchObject({ voiceUrl: PLAY_URL, voiceDurationSec: 7 });
    expect(result[1]).not.toHaveProperty('voiceUrl');
    expect(storage.getPresignedDownloadUrl).toHaveBeenCalledTimes(1);
    expect(storage.getPresignedDownloadUrl).toHaveBeenCalledWith(KEY, 3600);
  });

  it('the conversation list gives a voice lastMessage its url', async () => {
    const { service, prisma } = build();
    const last = row({ isVoiceNote: true, voiceKey: KEY, voiceDurationSec: 9 });
    prisma.match.findMany.mockResolvedValue([
      {
        id: MATCH,
        user1Id: ME,
        user2Id: OTHER,
        status: 'ACTIVE',
        conversation: { id: CONV, createdAt: new Date(), updatedAt: new Date(), messages: [last] },
        user1: { id: ME, profile: null },
        user2: { id: OTHER, profile: null },
      },
    ]);

    const [item] = await service.getUserConversations(ME);

    expect(item!.lastMessage).toMatchObject({ voiceUrl: PLAY_URL, voiceDurationSec: 9 });
  });
});

describe('ChatService read receipt masking', () => {
  const mine = row({ id: 'mine', senderId: ME, isRead: true });
  const theirs = row({ id: 'theirs', senderId: OTHER, isRead: true });

  it('shows isRead on my messages when both have receipts on', async () => {
    const { service, prisma } = build();
    prisma.message.findMany.mockResolvedValue([mine, theirs]);
    const result = await service.getMessages(ME, CONV);
    expect(result.map((m) => m.isRead)).toEqual([true, true]);
  });

  it.each([
    ['I have receipts off', [ME]],
    ['the other person has receipts off', [OTHER]],
  ])('reports my messages as unread to me when %s', async (_name, off) => {
    const { service, prisma } = build(off);
    prisma.message.findMany.mockResolvedValue([mine, theirs]);

    const result = await service.getMessages(ME, CONV);

    // my own message: masked. Their message: my own read state, stays stored
    expect(result.find((m) => m.id === 'mine')!.isRead).toBe(false);
    expect(result.find((m) => m.id === 'theirs')!.isRead).toBe(true);
  });

  it('does not look the settings up when none of my messages is read', async () => {
    const { service, prisma, receipts } = build([OTHER]);
    prisma.message.findMany.mockResolvedValue([row({ senderId: ME, isRead: false })]);
    await service.getMessages(ME, CONV);
    expect(receipts.bothOn).not.toHaveBeenCalled();
  });

  it('masks lastMessage in the list the same way (sender view only)', async () => {
    const { service, prisma } = build([OTHER]);
    const listRow = (last: ReturnType<typeof row>) => ({
      id: MATCH,
      user1Id: ME,
      user2Id: OTHER,
      status: 'ACTIVE',
      conversation: { id: CONV, createdAt: new Date(), updatedAt: new Date(), messages: [last] },
      user1: { id: ME, profile: null },
      user2: { id: OTHER, profile: null },
    });

    prisma.match.findMany.mockResolvedValue([listRow(mine)]);
    const [asSender] = await service.getUserConversations(ME);
    expect(asSender!.lastMessage!.isRead).toBe(false);

    prisma.match.findMany.mockResolvedValue([listRow(theirs)]);
    const [asReader] = await service.getUserConversations(ME);
    expect(asReader!.lastMessage!.isRead).toBe(true);
  });

  it('markAsRead still flips the row but returns no receipt when either side has receipts off', async () => {
    for (const off of [[ME], [OTHER]]) {
      const { service, prisma } = build(off);
      prisma.message.findUnique.mockResolvedValue({
        ...row({ senderId: OTHER }),
        conversation: conversation(),
      });

      await expect(service.markAsRead(ME, 'm1')).resolves.toBeNull();
      expect(prisma.message.updateMany).toHaveBeenCalledWith({
        where: { id: 'm1', isRead: false },
        data: { isRead: true },
      });
    }
  });

  it('markAsRead returns the receipt when both have receipts on', async () => {
    const { service, prisma } = build();
    prisma.message.findUnique.mockResolvedValue({
      ...row({ senderId: OTHER }),
      conversation: conversation(),
    });
    await expect(service.markAsRead(ME, 'm1')).resolves.toEqual({
      conversationId: CONV,
      messageId: 'm1',
      readerId: ME,
      senderId: OTHER,
    });
  });
});
