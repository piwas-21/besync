/**
 * Chat Service - Unit Tests
 *
 * Comprehensive tests for real-time chat functionality
 *
 * @module Communication/Chat
 */

import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import { ChatService } from './chat.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage/storage.service';
import { VoiceMessageService } from './voice-message.service';
import { ReadReceiptsService } from './read-receipts.service';
import { RecordStoreService } from '../../../common/redis/record-store.service';

// Mock data
type MockedDb = {
  photo: { findMany: jest.Mock };
  profilePrompt: { findMany: jest.Mock };
  syncSignal: { findMany: jest.Mock };
};

const mockUserId = 'user-123';
const mockOtherUserId = 'user-456';
const mockConversationId = 'conv-123';
const mockMatchId = 'match-123';
const mockMessageId = 'msg-123';

const mockMatch = {
  id: mockMatchId,
  user1Id: mockUserId,
  user2Id: mockOtherUserId,
  status: 'ACTIVE',
};

const mockConversation = {
  id: mockConversationId,
  matchId: mockMatchId,
  match: mockMatch,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockMessage = {
  id: mockMessageId,
  conversationId: mockConversationId,
  senderId: mockUserId,
  content: 'Hello!',
  isVoiceNote: false,
  isRead: false,
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  createdAt: new Date(),
  fadedAt: null,
  conversation: mockConversation,
};

describe('ChatService', () => {
  let service: ChatService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatService,
        VoiceMessageService,
        { provide: StorageService, useValue: {} },
        { provide: RecordStoreService, useValue: {} },
        {
          provide: ReadReceiptsService,
          useValue: {
            bothOn: jest.fn().mockResolvedValue(true),
            usersWithReceiptsOff: jest.fn().mockResolvedValue(new Set()),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            like: { findMany: jest.fn().mockResolvedValue([]) },
            syncSignal: { findMany: jest.fn().mockResolvedValue([]) },
            photo: { findMany: jest.fn().mockResolvedValue([]) },
            profilePrompt: { findMany: jest.fn().mockResolvedValue([]) },
            conversation: {
              findUnique: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            message: {
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              findMany: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
              updateMany: jest.fn(),
            },
            match: {
              findMany: jest.fn(),
              findUnique: jest.fn(),
            },
            block: {
              findFirst: jest.fn().mockResolvedValue(null),
              findMany: jest.fn().mockResolvedValue([]),
            },
            user: {
              findMany: jest.fn().mockResolvedValue([
                { id: mockUserId, accountStatus: 'ACTIVE' },
                { id: mockOtherUserId, accountStatus: 'ACTIVE' },
              ]),
              findUnique: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<ChatService>(ChatService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  // ============================================
  // SEND MESSAGE TESTS
  // ============================================
  describe('sendMessage', () => {
    const sendMessageDto = {
      conversationId: mockConversationId,
      content: 'Hello there!',
      isVoiceNote: false,
    };

    it('should_send_message_when_user_is_participant', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      jest.spyOn(prisma.message, 'create').mockResolvedValue(mockMessage as any);
      jest.spyOn(prisma.conversation, 'update').mockResolvedValue(mockConversation as any);

      // Act
      const result = await service.sendMessage(mockUserId, sendMessageDto);

      // Assert
      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('content');
      expect(result).toHaveProperty('senderId');
    });

    it('should_set_message_expiry_24_hours_from_now', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const createSpy = jest.spyOn(prisma.message, 'create').mockResolvedValue(mockMessage as any);
      jest.spyOn(prisma.conversation, 'update').mockResolvedValue(mockConversation as any);

      // Act
      await service.sendMessage(mockUserId, sendMessageDto);

      // Assert
      const createCall = createSpy.mock.calls[0]![0] as { data: { expiresAt: Date } };
      const expiresAt = createCall.data.expiresAt;
      const hoursDiff = (expiresAt.getTime() - Date.now()) / (1000 * 60 * 60);
      expect(hoursDiff).toBeGreaterThan(23.9);
      expect(hoursDiff).toBeLessThan(24.1);
    });

    it('should_throw_forbidden_when_user_not_participant', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);

      // Act & Assert
      await expect(service.sendMessage('unknown-user', sendMessageDto)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should_throw_not_found_when_conversation_missing', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.sendMessage(mockUserId, sendMessageDto)).rejects.toThrow(
        NotFoundException
      );
    });

    it('should_update_conversation_timestamp_after_message', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      jest.spyOn(prisma.message, 'create').mockResolvedValue(mockMessage as any);
      const updateSpy = jest
        .spyOn(prisma.conversation, 'update')
        .mockResolvedValue(mockConversation as any);

      // Act
      await service.sendMessage(mockUserId, sendMessageDto);

      // Assert
      expect(updateSpy).toHaveBeenCalledWith({
        where: { id: mockConversationId },
        data: { updatedAt: expect.any(Date) },
      });
    });

    it('should_refuse_a_voice_note_flag_without_a_recording', async () => {
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const createSpy = jest.spyOn(prisma.message, 'create');

      await expect(
        service.sendMessage(mockUserId, { ...sendMessageDto, isVoiceNote: true })
      ).rejects.toMatchObject({ response: { code: 'VOICE_INVALID' } });
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  // ============================================
  // GET MESSAGES TESTS
  // ============================================
  describe('getMessages', () => {
    it('should_return_messages_for_participant', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      jest.spyOn(prisma.message, 'findMany').mockResolvedValue([mockMessage] as any);

      // Act
      const result = await service.getMessages(mockUserId, mockConversationId);

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('content');
    });

    it('should_exclude_faded_messages', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const findManySpy = jest.spyOn(prisma.message, 'findMany').mockResolvedValue([]);

      // Act
      await service.getMessages(mockUserId, mockConversationId);

      // Assert
      const findManyCall = findManySpy.mock.calls[0]![0] as { where: { fadedAt: null } };
      expect(findManyCall.where.fadedAt).toBeNull();
    });

    it('should_respect_limit_parameter', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const findManySpy = jest.spyOn(prisma.message, 'findMany').mockResolvedValue([]);

      // Act
      await service.getMessages(mockUserId, mockConversationId, 25);

      // Assert
      const findManyCall = findManySpy.mock.calls[0]![0] as { take: number };
      expect(findManyCall.take).toBe(25);
    });

    it('should_throw_forbidden_when_not_participant', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);

      // Act & Assert
      await expect(service.getMessages('unknown-user', mockConversationId)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should_return_messages_in_descending_order', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const findManySpy = jest.spyOn(prisma.message, 'findMany').mockResolvedValue([]);

      // Act
      await service.getMessages(mockUserId, mockConversationId);

      // Assert: newest first, id as the tiebreak for equal timestamps
      const findManyCall = findManySpy.mock.calls[0]![0] as { orderBy: unknown };
      expect(findManyCall.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    });

    describe('createdAt cursor pagination', () => {
      const anchorCreatedAt = new Date('2026-01-01T10:00:00.000Z');
      const where = (spy: jest.SpyInstance) => spy.mock.calls[0]![0].where;

      beforeEach(() => {
        jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      });

      it('should_not_filter_by_cursor_on_the_first_page', async () => {
        const findMany = jest.spyOn(prisma.message, 'findMany').mockResolvedValue([]);

        await service.getMessages(mockUserId, mockConversationId);

        expect(where(findMany)).toEqual({ conversationId: mockConversationId, fadedAt: null });
        expect(prisma.message.findFirst).not.toHaveBeenCalled();
      });

      it('should_resolve_before_message_to_a_created_at_id_keyset', async () => {
        (prisma.message.findFirst as jest.Mock).mockResolvedValue({
          id: 'msg-anchor',
          createdAt: anchorCreatedAt,
        });
        const findMany = jest.spyOn(prisma.message, 'findMany').mockResolvedValue([]);

        await service.getMessages(mockUserId, mockConversationId, 20, 'msg-anchor');

        // The anchor is looked up inside this conversation only
        expect(prisma.message.findFirst).toHaveBeenCalledWith({
          where: { id: 'msg-anchor', conversationId: mockConversationId },
          select: { id: true, createdAt: true },
        });
        // strictly older: earlier createdAt, or same createdAt with a smaller id
        expect(where(findMany).OR).toEqual([
          { createdAt: { lt: anchorCreatedAt } },
          { createdAt: anchorCreatedAt, id: { lt: 'msg-anchor' } },
        ]);
        // and never the old `id < before` comparison on its own
        expect(where(findMany)).not.toHaveProperty('id');
      });

      it('should_reject_a_cursor_that_is_not_in_this_conversation', async () => {
        (prisma.message.findFirst as jest.Mock).mockResolvedValue(null);

        await expect(
          service.getMessages(mockUserId, mockConversationId, 20, 'msg-elsewhere')
        ).rejects.toThrow(BadRequestException);
        expect(prisma.message.findMany).not.toHaveBeenCalled();
      });

      it('should_accept_a_created_at_only_cursor', async () => {
        const findMany = jest.spyOn(prisma.message, 'findMany').mockResolvedValue([]);

        await service.getMessages(
          mockUserId,
          mockConversationId,
          20,
          undefined,
          anchorCreatedAt.toISOString()
        );

        expect(where(findMany).OR).toEqual([{ createdAt: { lt: anchorCreatedAt } }]);
        expect(prisma.message.findFirst).not.toHaveBeenCalled();
      });

      it('should_prefer_before_when_both_cursor_params_are_sent', async () => {
        (prisma.message.findFirst as jest.Mock).mockResolvedValue({
          id: 'msg-anchor',
          createdAt: anchorCreatedAt,
        });
        const findMany = jest.spyOn(prisma.message, 'findMany').mockResolvedValue([]);

        await service.getMessages(
          mockUserId,
          mockConversationId,
          20,
          'msg-anchor',
          '1999-01-01T00:00:00.000Z'
        );

        expect(where(findMany).OR).toHaveLength(2);
      });

      it('should_reject_an_unparseable_created_at', async () => {
        await expect(
          service.getMessages(mockUserId, mockConversationId, 20, undefined, 'garbage')
        ).rejects.toThrow(BadRequestException);
      });
    });
  });

  // ============================================
  // MARK AS READ TESTS
  // ============================================
  describe('markAsRead', () => {
    it('should_mark_message_as_read_for_recipient', async () => {
      // Arrange
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue({
        ...mockMessage,
        senderId: mockOtherUserId, // Other user sent the message
      } as any);
      (prisma.message as any).updateMany.mockResolvedValue({ count: 1 });

      // Act
      const receipt = await service.markAsRead(mockUserId, mockMessageId);

      // Assert: compare-and-set on isRead=false
      expect((prisma.message as any).updateMany).toHaveBeenCalledWith({
        where: { id: mockMessageId, isRead: false },
        data: { isRead: true },
      });
      // Returned so the gateway can broadcast it (senderId routes the event)
      expect(receipt).toEqual({
        conversationId: mockConversationId,
        messageId: mockMessageId,
        readerId: mockUserId,
        senderId: mockOtherUserId,
      });
    });

    it('should_return_no_receipt_when_the_message_was_already_read', async () => {
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue({
        ...mockMessage,
        senderId: mockOtherUserId,
        isRead: true,
      } as any);
      // another call flipped it first: nothing changed in the database
      (prisma.message as any).updateMany.mockResolvedValue({ count: 0 });

      await expect(service.markAsRead(mockUserId, mockMessageId)).resolves.toBeNull();
    });

    it('should_return_no_receipt_when_the_sender_reads_their_own_message', async () => {
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue(mockMessage as any);

      await expect(service.markAsRead(mockUserId, mockMessageId)).resolves.toBeNull();
    });

    it('should_not_mark_own_message_as_read', async () => {
      // Arrange - sender tries to mark their own message
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue(mockMessage as any);
      // Act
      await service.markAsRead(mockUserId, mockMessageId);

      // Assert - nothing is written
      expect((prisma.message as any).updateMany).not.toHaveBeenCalled();
      expect(prisma.message.update).not.toHaveBeenCalled();
    });

    it('should_throw_not_found_when_message_missing', async () => {
      // Arrange
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.markAsRead(mockUserId, mockMessageId)).rejects.toThrow(
        NotFoundException
      );
    });

    it('should_throw_forbidden_when_not_participant', async () => {
      // Arrange
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue({
        ...mockMessage,
        conversation: {
          ...mockConversation,
          match: {
            ...mockMatch,
            user1Id: 'other-1',
            user2Id: 'other-2',
          },
        },
      } as any);

      // Act & Assert
      await expect(service.markAsRead(mockUserId, mockMessageId)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  // ============================================
  // GET USER CONVERSATIONS TESTS
  // ============================================
  describe('getUserConversations', () => {
    const mockMatchWithConversation = {
      ...mockMatch,
      conversation: {
        ...mockConversation,
        messages: [mockMessage],
      },
      user1: {
        id: mockUserId,
        profile: { displayName: 'Me', photos: [{ url: 'https://cdn/me.jpg' }] },
      },
      user2: {
        id: mockOtherUserId,
        profile: { displayName: 'Alex', photos: [{ url: 'https://cdn/alex.jpg' }] },
      },
    };

    it('should_warn_without_user_ids_when_the_list_hits_its_limit', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      jest
        .spyOn(prisma.match, 'findMany')
        .mockResolvedValue([mockMatchWithConversation, mockMatchWithConversation] as never);

      await service.getUserConversations(mockUserId, 2);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain('limit (2)');
      expect(String(warn.mock.calls[0]?.[0])).not.toContain(mockUserId);

      warn.mockClear();
      await service.getUserConversations(mockUserId, 3);
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it('should_expose_the_earliest_public_note_as_openingContext_and_never_the_private_note', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);
      const likeFindMany = jest.spyOn(prisma.like, 'findMany').mockResolvedValue([
        {
          fromUserId: mockOtherUserId,
          toUserId: mockUserId,
          note: 'Later note',
          targetType: null,
          targetId: null,
          createdAt: new Date('2026-11-28T10:00:00Z'),
        },
        {
          fromUserId: mockUserId,
          toUserId: mockOtherUserId,
          note: 'Love this trail',
          targetType: 'photo',
          targetId: 'photo-1',
          createdAt: new Date('2026-11-28T09:00:00Z'),
        },
      ] as never);

      const [conversation] = await service.getUserConversations(mockUserId);

      expect(conversation!.openingContext).toEqual({
        fromUserId: mockUserId,
        note: 'Love this trail',
        target: { type: 'photo', id: 'photo-1' },
      });
      const query = likeFindMany.mock.calls[0]![0] as { select: Record<string, boolean> };
      expect(query.select).not.toHaveProperty('privateNote');
      expect(JSON.stringify(conversation)).not.toContain('privateNote');
    });

    it('should_show_the_liked_photo_and_the_comment_as_the_opening_card_of_a_conversation', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);
      jest.spyOn(prisma.like, 'findMany').mockResolvedValue([
        {
          fromUserId: mockUserId,
          toUserId: mockOtherUserId,
          note: 'Love this trail',
          targetType: 'photo',
          targetId: 'photo-1',
          createdAt: new Date('2026-11-28T09:00:00Z'),
        },
      ] as never);
      // The photo belongs to the liked person (the other user).
      (prisma as unknown as MockedDb).photo.findMany.mockResolvedValue([
        { id: 'photo-1', url: 'https://cdn/trail.jpg', profile: { userId: mockOtherUserId } },
      ]);

      const [conversation] = await service.getUserConversations(mockUserId);

      expect(conversation!.openingContext).toEqual({
        fromUserId: mockUserId,
        note: 'Love this trail',
        target: { type: 'photo', id: 'photo-1' },
        item: { type: 'photo', url: 'https://cdn/trail.jpg' },
      });
    });

    it('should_keep_a_like_that_only_pointed_at_an_item_as_the_opening_card', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);
      const likeFindMany = jest.spyOn(prisma.like, 'findMany').mockResolvedValue([
        {
          fromUserId: mockOtherUserId,
          toUserId: mockUserId,
          note: null,
          targetType: 'prompt',
          targetId: 'pp-1',
          createdAt: new Date('2026-11-28T09:00:00Z'),
        },
      ] as never);
      (prisma as unknown as MockedDb).profilePrompt.findMany.mockResolvedValue([
        {
          id: 'pp-1',
          answer: 'Tea',
          prompt: { text: 'Morning ritual' },
          profile: { userId: mockUserId },
        },
      ]);

      const [conversation] = await service.getUserConversations(mockUserId);

      expect(conversation!.openingContext).toEqual({
        fromUserId: mockOtherUserId,
        note: '',
        target: { type: 'prompt', id: 'pp-1' },
        item: { type: 'prompt', question: 'Morning ritual', answer: 'Tea' },
      });
      const where = (likeFindMany.mock.calls[0]![0] as { where: { AND: unknown[] } }).where;
      expect(JSON.stringify(where.AND[0])).toContain('targetType');
    });

    describe('accepted Sync Signal as opening context (T-225)', () => {
      const likeWithNote = {
        fromUserId: mockUserId,
        toUserId: mockOtherUserId,
        note: 'A like note',
        targetType: null,
        targetId: null,
        createdAt: new Date('2026-11-20T09:00:00Z'),
      };

      it('should_use_the_accepted_signal_over_likes_with_source_signal_and_the_receivers_item', async () => {
        const db = prisma as unknown as MockedDb;
        jest
          .spyOn(prisma.match, 'findMany')
          .mockResolvedValue([mockMatchWithConversation] as never);
        jest.spyOn(prisma.like, 'findMany').mockResolvedValue([likeWithNote] as never);
        // The other user sent the signal, so the receiver (the viewer) owns the item.
        db.syncSignal.findMany.mockResolvedValue([
          {
            fromUserId: mockOtherUserId,
            toUserId: mockUserId,
            message: 'Your trail photo is great',
            targetType: 'photo',
            targetId: 'photo-9',
            createdAt: new Date('2026-11-28T09:00:00Z'),
          },
        ]);
        db.photo.findMany.mockResolvedValue([
          { id: 'photo-9', url: 'https://cdn/mine.jpg', profile: { userId: mockUserId } },
        ]);

        const [conversation] = await service.getUserConversations(mockUserId);

        expect(conversation!.openingContext).toEqual({
          fromUserId: mockOtherUserId,
          note: 'Your trail photo is great',
          target: { type: 'photo', id: 'photo-9' },
          item: { type: 'photo', url: 'https://cdn/mine.jpg' },
          source: 'signal',
        });
        const query = db.syncSignal.findMany.mock.calls[0]![0] as { where: { AND?: unknown[] } };
        expect(JSON.stringify(query.where)).toContain('"responded":true');
        expect(db.syncSignal.findMany).toHaveBeenCalledTimes(1);
        expect(db.photo.findMany).toHaveBeenCalledTimes(1);
      });

      it('should_pick_the_earliest_accepted_signal_when_both_directions_exist_and_hide_a_foreign_item', async () => {
        const db = prisma as unknown as MockedDb;
        jest
          .spyOn(prisma.match, 'findMany')
          .mockResolvedValue([mockMatchWithConversation] as never);
        db.syncSignal.findMany.mockResolvedValue([
          {
            fromUserId: mockOtherUserId,
            toUserId: mockUserId,
            message: 'Later one here',
            targetType: null,
            targetId: null,
            createdAt: new Date('2026-11-29T09:00:00Z'),
          },
          {
            fromUserId: mockUserId,
            toUserId: mockOtherUserId,
            message: 'Earliest signal',
            targetType: 'photo',
            targetId: 'photo-1',
            createdAt: new Date('2026-11-28T09:00:00Z'),
          },
        ]);
        // The photo is not the receiver's (the other user): left out.
        db.photo.findMany.mockResolvedValue([
          { id: 'photo-1', url: 'https://cdn/x.jpg', profile: { userId: mockUserId } },
        ]);

        const [conversation] = await service.getUserConversations(mockUserId);

        expect(conversation!.openingContext).toEqual({
          fromUserId: mockUserId,
          note: 'Earliest signal',
          target: { type: 'photo', id: 'photo-1' },
          source: 'signal',
        });
      });

      it('should_keep_the_like_context_without_a_source_when_no_signal_was_accepted', async () => {
        jest
          .spyOn(prisma.match, 'findMany')
          .mockResolvedValue([mockMatchWithConversation] as never);
        jest.spyOn(prisma.like, 'findMany').mockResolvedValue([likeWithNote] as never);

        const [conversation] = await service.getUserConversations(mockUserId);

        expect(conversation!.openingContext).toEqual({
          fromUserId: mockUserId,
          note: 'A like note',
          target: null,
        });
      });
    });

    it('should_omit_openingContext_when_no_like_has_a_note', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);

      const [conversation] = await service.getUserConversations(mockUserId);

      expect(conversation).not.toHaveProperty('openingContext');
    });

    it('should_return_participants_as_id_name_photo_objects_without_email', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);

      const [conversation] = await service.getUserConversations(mockUserId);

      expect(conversation!.participants).toEqual([
        { id: mockUserId, name: 'Me', photoUrl: 'https://cdn/me.jpg' },
        { id: mockOtherUserId, name: 'Alex', photoUrl: 'https://cdn/alex.jpg' },
      ]);
      expect(JSON.stringify(conversation)).not.toContain('email');
    });

    it('should_put_the_caller_first_whichever_side_of_the_match_they_are', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([
        {
          ...mockMatchWithConversation,
          user1Id: mockOtherUserId,
          user2Id: mockUserId,
          user1: mockMatchWithConversation.user2,
          user2: mockMatchWithConversation.user1,
        },
      ] as any);

      const [conversation] = await service.getUserConversations(mockUserId);

      expect(conversation!.participants.map((p) => p.id)).toEqual([mockUserId, mockOtherUserId]);
    });

    it('should_use_null_name_and_photo_when_the_profile_is_missing', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([
        {
          ...mockMatchWithConversation,
          user2: { id: mockOtherUserId, profile: null },
        },
      ] as any);

      const [conversation] = await service.getUserConversations(mockUserId);

      expect(conversation!.participants[1]).toEqual({
        id: mockOtherUserId,
        name: null,
        photoUrl: null,
      });
    });

    it('should_select_the_primary_photo_and_never_the_email', async () => {
      const findManySpy = jest.spyOn(prisma.match, 'findMany').mockResolvedValue([]);

      await service.getUserConversations(mockUserId);

      const args = findManySpy.mock.calls[0]![0] as any;
      expect(args.include.user1.select.profile.select.photos.orderBy).toEqual([
        { isPrimary: 'desc' },
        { order: 'asc' },
      ]);
      expect(args.include.user1.select.profile.select.photos.take).toBe(1);
      expect(args.include.user1.select).not.toHaveProperty('email');
      expect(args.include.user2.select).not.toHaveProperty('email');
    });

    it('should_bound_the_query_by_default_and_by_an_explicit_limit', async () => {
      const findManySpy = jest.spyOn(prisma.match, 'findMany').mockResolvedValue([]);

      await service.getUserConversations(mockUserId);
      await service.getUserConversations(mockUserId, 7);

      expect((findManySpy.mock.calls[0]![0] as any).take).toBe(100);
      expect((findManySpy.mock.calls[2]![0] as any).take).toBe(7);
    });

    it('should_exclude_non_active_participants_in_the_query', async () => {
      const findManySpy = jest.spyOn(prisma.match, 'findMany').mockResolvedValue([]);

      await service.getUserConversations(mockUserId);

      const args = findManySpy.mock.calls[0]![0] as any;
      expect(args.where.user1).toEqual({ accountStatus: 'ACTIVE', deletedAt: null });
      expect(args.where.user2).toEqual({ accountStatus: 'ACTIVE', deletedAt: null });
    });

    it.each([
      ['I blocked them', { blockerUserId: mockUserId, blockedUserId: mockOtherUserId }],
      ['they blocked me', { blockerUserId: mockOtherUserId, blockedUserId: mockUserId }],
    ])('should_exclude_the_conversation_when_%s', async (_label, block) => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);
      (prisma as any).block.findMany.mockResolvedValue([block]);

      await expect(service.getUserConversations(mockUserId)).resolves.toEqual([]);
    });

    it('should_keep_conversations_when_the_only_block_involves_other_people', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);
      (prisma as any).block.findMany.mockResolvedValue([]);

      await expect(service.getUserConversations(mockUserId)).resolves.toHaveLength(1);
    });

    it('should_return_user_conversations', async () => {
      // Arrange
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);

      // Act
      const result = await service.getUserConversations(mockUserId);

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('id');
      expect(result[0]).toHaveProperty('matchId');
      expect(result[0]).toHaveProperty('participants');
    });

    it('should_include_last_message', async () => {
      // Arrange
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as never);

      // Act
      const result = await service.getUserConversations(mockUserId);

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]!.lastMessage).toBeDefined();
      expect(result[0]!.lastMessage?.content).toBe('Hello!');
    });

    it('should_only_return_active_or_closed_kindly_matches', async () => {
      // Arrange
      const findManySpy = jest.spyOn(prisma.match, 'findMany').mockResolvedValue([]);

      // Act
      await service.getUserConversations(mockUserId);

      // Assert
      const findManyCall = findManySpy.mock.calls[0]![0] as { where: { status: unknown } };
      expect(findManyCall.where.status).toBe('ACTIVE');
      const closedCall = findManySpy.mock.calls[1]![0] as { where: { status: unknown } };
      expect(closedCall.where.status).toBe('UNMATCHED');
    });

    it('should_return_empty_array_when_no_conversations', async () => {
      // Arrange
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([]);

      // Act
      const result = await service.getUserConversations(mockUserId);

      // Assert
      expect(result).toEqual([]);
    });
  });

  // ============================================
  // CREATE CONVERSATION TESTS
  // ============================================
  describe('createConversation', () => {
    beforeEach(() => {
      (prisma.match.findUnique as jest.Mock).mockResolvedValue(mockMatch);
    });

    it('should_create_conversation_for_match', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.conversation, 'create').mockResolvedValue(mockConversation as any);

      // Act
      const result = await service.createConversation(mockUserId, mockMatchId);

      // Assert
      expect(result).toBe(mockConversationId);
    });

    it('should_return_existing_conversation_if_exists', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const createSpy = jest.spyOn(prisma.conversation, 'create');

      // Act
      const result = await service.createConversation(mockOtherUserId, mockMatchId);

      // Assert
      expect(result).toBe(mockConversationId);
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('should_refuse_a_caller_who_is_not_in_the_match_with_403', async () => {
      const createSpy = jest.spyOn(prisma.conversation, 'create');

      await expect(service.createConversation('stranger', mockMatchId)).rejects.toMatchObject({
        status: 403,
        response: { code: 'NOT_PARTICIPANT' },
      });
      expect(createSpy).not.toHaveBeenCalled();
    });

    it.each(['BLOCKED', 'UNMATCHED'])(
      'should_refuse_with_403_when_the_match_is_%s',
      async (status) => {
        (prisma.match.findUnique as jest.Mock).mockResolvedValue({ ...mockMatch, status });
        const createSpy = jest.spyOn(prisma.conversation, 'create');

        await expect(service.createConversation(mockUserId, mockMatchId)).rejects.toMatchObject({
          status: 403,
          response: { code: 'CONVERSATION_UNAVAILABLE' },
        });
        expect(createSpy).not.toHaveBeenCalled();
      }
    );

    it('should_refuse_with_403_when_the_pair_is_blocked', async () => {
      (prisma as any).block.findFirst.mockResolvedValue({ id: 'b1' });

      await expect(service.createConversation(mockUserId, mockMatchId)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should_404_for_an_unknown_match', async () => {
      (prisma.match.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.createConversation(mockUserId, mockMatchId)).rejects.toThrow(
        NotFoundException
      );
    });
  });

  // ============================================
  // SAFETY ENFORCEMENT
  // ============================================
  describe('safety enforcement', () => {
    const blockedMatchConversation = {
      ...mockConversation,
      match: { ...mockMatch, status: 'BLOCKED' },
    };

    it('should_refuse_send_when_match_is_not_active', async () => {
      jest
        .spyOn(prisma.conversation, 'findUnique')
        .mockResolvedValue(blockedMatchConversation as any);
      const create = jest.spyOn(prisma.message, 'create');
      create.mockClear();

      await expect(
        service.sendMessage(mockUserId, { conversationId: mockConversationId, content: 'hi' })
      ).rejects.toThrow(ForbiddenException);
      expect(create).not.toHaveBeenCalled();
    });

    it('should_refuse_read_when_match_is_not_active', async () => {
      jest
        .spyOn(prisma.conversation, 'findUnique')
        .mockResolvedValue(blockedMatchConversation as any);

      await expect(service.getMessages(mockUserId, mockConversationId)).rejects.toThrow(
        ForbiddenException
      );
    });

    it.each([
      [
        'participant 1 blocked participant 2',
        { blockerUserId: mockUserId, blockedUserId: mockOtherUserId },
      ],
      [
        'participant 2 blocked participant 1',
        { blockerUserId: mockOtherUserId, blockedUserId: mockUserId },
      ],
    ])('should_refuse_send_and_read_when_%s', async (_label, block) => {
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      (prisma as any).block.findFirst.mockResolvedValue({ id: 'b1', ...block });
      const create = jest.spyOn(prisma.message, 'create');
      create.mockClear();

      await expect(
        service.sendMessage(mockUserId, { conversationId: mockConversationId, content: 'hi' })
      ).rejects.toThrow(ForbiddenException);
      await expect(service.getMessages(mockOtherUserId, mockConversationId)).rejects.toThrow(
        ForbiddenException
      );
      expect(create).not.toHaveBeenCalled();
    });

    it('keeps chat send and read working when one participant has a paused profile (T-075)', async () => {
      const findMany = (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany;
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as never);
      jest.spyOn(prisma.message, 'create').mockResolvedValue(mockMessage as never);
      jest.spyOn(prisma.conversation, 'update').mockResolvedValue(mockConversation as never);
      jest.spyOn(prisma.message, 'findMany').mockResolvedValue([mockMessage] as never);
      findMany.mockResolvedValue([
        { id: mockUserId, accountStatus: 'ACTIVE', profilePausedAt: new Date() },
        { id: mockOtherUserId, accountStatus: 'ACTIVE', profilePausedAt: null },
      ]);

      for (const sender of [mockUserId, mockOtherUserId]) {
        await expect(
          service.sendMessage(sender, { conversationId: mockConversationId, content: 'hi' })
        ).resolves.toHaveProperty('id');
        await expect(service.getMessages(sender, mockConversationId)).resolves.toHaveLength(1);
      }
      // The access check reads account status only; a pause can never be consulted there.
      expect(findMany.mock.calls[0][0].select).toEqual({
        id: true,
        accountStatus: true,
      });
    });

    it.each(['SUSPENDED', 'BANNED', 'DELETED'])(
      'should_refuse_send_when_other_participant_is_%s',
      async (accountStatus) => {
        jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
        (prisma as any).user.findMany.mockResolvedValue([
          { id: mockUserId, accountStatus: 'ACTIVE' },
          { id: mockOtherUserId, accountStatus },
        ]);

        await expect(
          service.sendMessage(mockUserId, { conversationId: mockConversationId, content: 'hi' })
        ).rejects.toMatchObject({ response: { code: 'CONVERSATION_UNAVAILABLE' } });
      }
    );

    it('should_carry_a_stable_code_on_refusal', async () => {
      jest
        .spyOn(prisma.conversation, 'findUnique')
        .mockResolvedValue(blockedMatchConversation as any);
      await expect(service.assertCanAccess(mockUserId, mockConversationId)).rejects.toMatchObject({
        response: { code: 'CONVERSATION_UNAVAILABLE' },
      });
    });

    it('should_report_account_active_state', async () => {
      (prisma as any).user.findUnique.mockResolvedValue({ accountStatus: 'BANNED' });
      await expect(service.isAccountActive(mockUserId)).resolves.toBe(false);
      (prisma as any).user.findUnique.mockResolvedValue({ accountStatus: 'ACTIVE' });
      await expect(service.isAccountActive(mockUserId)).resolves.toBe(true);
    });

    it('should_refuse_mark_read_when_blocked', async () => {
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue({
        ...mockMessage,
        conversation: blockedMatchConversation,
      } as any);

      await expect(service.markAsRead(mockOtherUserId, mockMessageId)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  // ============================================
  // PRESENCE AUDIENCE
  // ============================================
  describe('getPresencePeerIds', () => {
    const peers = [
      { user1Id: mockUserId, user2Id: 'peer-a' },
      { user1Id: 'peer-b', user2Id: mockUserId },
      { user1Id: mockUserId, user2Id: 'peer-blocked' },
    ];

    it('should_return_the_other_side_of_each_active_match_minus_blocked_pairs', async () => {
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue(peers as any);
      (prisma as any).block.findMany.mockResolvedValue([
        { blockerUserId: 'peer-blocked', blockedUserId: mockUserId },
      ]);

      await expect(service.getPresencePeerIds(mockUserId)).resolves.toEqual(['peer-a', 'peer-b']);
    });

    it('should_only_query_active_matches_with_active_other_accounts', async () => {
      const findMany = jest.spyOn(prisma.match, 'findMany').mockResolvedValue([]);

      await service.getPresencePeerIds(mockUserId);

      const args = findMany.mock.calls[0]![0] as any;
      expect(args.where.status).toBe('ACTIVE');
      expect(args.where.OR).toEqual([
        { user1Id: mockUserId, user2: { accountStatus: 'ACTIVE', deletedAt: null } },
        { user2Id: mockUserId, user1: { accountStatus: 'ACTIVE', deletedAt: null } },
      ]);
    });

    it('should_bound_the_peer_query_and_prefer_the_most_recent_matches', async () => {
      const findMany = jest.spyOn(prisma.match, 'findMany').mockResolvedValue([]);

      await service.getPresencePeerIds(mockUserId);

      const args = findMany.mock.calls[0]![0] as any;
      expect(args.take).toBe(1000);
      expect(args.orderBy).toEqual([{ matchedAt: 'desc' }, { id: 'desc' }]);
    });
  });
});
