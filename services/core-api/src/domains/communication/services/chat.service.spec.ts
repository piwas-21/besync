/**
 * Chat Service - Unit Tests
 *
 * Comprehensive tests for real-time chat functionality
 *
 * @module Communication/Chat
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ChatService } from './chat.service';
import { PrismaService } from '../../../common/prisma/prisma.service';

// Mock data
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
        {
          provide: PrismaService,
          useValue: {
            conversation: {
              findUnique: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            message: {
              findUnique: jest.fn(),
              findMany: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            match: {
              findMany: jest.fn(),
            },
            block: {
              findFirst: jest.fn().mockResolvedValue(null),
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
      await expect(
        service.sendMessage('unknown-user', sendMessageDto),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should_throw_not_found_when_conversation_missing', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(
        service.sendMessage(mockUserId, sendMessageDto),
      ).rejects.toThrow(NotFoundException);
    });

    it('should_update_conversation_timestamp_after_message', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      jest.spyOn(prisma.message, 'create').mockResolvedValue(mockMessage as any);
      const updateSpy = jest.spyOn(prisma.conversation, 'update').mockResolvedValue(mockConversation as any);

      // Act
      await service.sendMessage(mockUserId, sendMessageDto);

      // Assert
      expect(updateSpy).toHaveBeenCalledWith({
        where: { id: mockConversationId },
        data: { updatedAt: expect.any(Date) },
      });
    });

    it('should_support_voice_note_messages', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const createSpy = jest.spyOn(prisma.message, 'create').mockResolvedValue({
        ...mockMessage,
        isVoiceNote: true,
      } as any);
      jest.spyOn(prisma.conversation, 'update').mockResolvedValue(mockConversation as any);

      // Act
      await service.sendMessage(mockUserId, {
        ...sendMessageDto,
        isVoiceNote: true,
      });

      // Assert
      const createCall = createSpy.mock.calls[0]![0] as { data: { isVoiceNote: boolean } };
      expect(createCall.data.isVoiceNote).toBe(true);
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
      await expect(
        service.getMessages('unknown-user', mockConversationId),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should_return_messages_in_descending_order', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const findManySpy = jest.spyOn(prisma.message, 'findMany').mockResolvedValue([]);

      // Act
      await service.getMessages(mockUserId, mockConversationId);

      // Assert
      const findManyCall = findManySpy.mock.calls[0]![0] as { orderBy: { createdAt: string } };
      expect(findManyCall.orderBy.createdAt).toBe('desc');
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
      const updateSpy = jest.spyOn(prisma.message, 'update').mockResolvedValue(mockMessage as any);

      // Act
      await service.markAsRead(mockUserId, mockMessageId);

      // Assert
      expect(updateSpy).toHaveBeenCalledWith({
        where: { id: mockMessageId },
        data: { isRead: true },
      });
    });

    it('should_not_mark_own_message_as_read', async () => {
      // Arrange - sender tries to mark their own message
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue(mockMessage as any);
      const updateSpy = jest.spyOn(prisma.message, 'update');

      // Act
      await service.markAsRead(mockUserId, mockMessageId);

      // Assert - update should not be called
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('should_throw_not_found_when_message_missing', async () => {
      // Arrange
      jest.spyOn(prisma.message, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(
        service.markAsRead(mockUserId, mockMessageId),
      ).rejects.toThrow(NotFoundException);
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
      await expect(
        service.markAsRead(mockUserId, mockMessageId),
      ).rejects.toThrow(ForbiddenException);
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
      user1: { id: mockUserId },
      user2: { id: mockOtherUserId },
    };

    it('should_return_user_conversations', async () => {
      // Arrange
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as any);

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
      jest.spyOn(prisma.match, 'findMany').mockResolvedValue([mockMatchWithConversation] as any);

      // Act
      const result = await service.getUserConversations(mockUserId);

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]!.lastMessage).toBeDefined();
      expect(result[0]!.lastMessage?.content).toBe('Hello!');
    });

    it('should_only_return_active_matches', async () => {
      // Arrange
      const findManySpy = jest.spyOn(prisma.match, 'findMany').mockResolvedValue([]);

      // Act
      await service.getUserConversations(mockUserId);

      // Assert
      const findManyCall = findManySpy.mock.calls[0]![0] as { where: { status: string } };
      expect(findManyCall.where.status).toBe('ACTIVE');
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
    it('should_create_conversation_for_match', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.conversation, 'create').mockResolvedValue(mockConversation as any);

      // Act
      const result = await service.createConversation(mockMatchId);

      // Assert
      expect(result).toBe(mockConversationId);
    });

    it('should_return_existing_conversation_if_exists', async () => {
      // Arrange
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const createSpy = jest.spyOn(prisma.conversation, 'create');

      // Act
      const result = await service.createConversation(mockMatchId);

      // Assert
      expect(result).toBe(mockConversationId);
      expect(createSpy).not.toHaveBeenCalled();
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
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(blockedMatchConversation as any);
      const create = jest.spyOn(prisma.message, 'create');
      create.mockClear();

      await expect(
        service.sendMessage(mockUserId, { conversationId: mockConversationId, content: 'hi' }),
      ).rejects.toThrow(ForbiddenException);
      expect(create).not.toHaveBeenCalled();
    });

    it('should_refuse_read_when_match_is_not_active', async () => {
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(blockedMatchConversation as any);

      await expect(service.getMessages(mockUserId, mockConversationId)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it.each([
      ['participant 1 blocked participant 2', { blockerUserId: mockUserId, blockedUserId: mockOtherUserId }],
      ['participant 2 blocked participant 1', { blockerUserId: mockOtherUserId, blockedUserId: mockUserId }],
    ])('should_refuse_send_and_read_when_%s', async (_label, block) => {
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      (prisma as any).block.findFirst.mockResolvedValue({ id: 'b1', ...block });
      const create = jest.spyOn(prisma.message, 'create');
      create.mockClear();

      await expect(
        service.sendMessage(mockUserId, { conversationId: mockConversationId, content: 'hi' }),
      ).rejects.toThrow(ForbiddenException);
      await expect(service.getMessages(mockOtherUserId, mockConversationId)).rejects.toThrow(
        ForbiddenException,
      );
      expect(create).not.toHaveBeenCalled();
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
          service.sendMessage(mockUserId, { conversationId: mockConversationId, content: 'hi' }),
        ).rejects.toMatchObject({ response: { code: 'CONVERSATION_UNAVAILABLE' } });
      },
    );

    it('should_carry_a_stable_code_on_refusal', async () => {
      jest.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(blockedMatchConversation as any);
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
        ForbiddenException,
      );
    });
  });
});
