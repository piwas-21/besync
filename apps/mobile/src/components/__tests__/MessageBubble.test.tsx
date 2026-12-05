import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { formatTimeLeft, MessageBubble } from '../chat/MessageBubble';

const msg = {
  id: 'm1',
  conversationId: 'c1',
  senderId: 'me',
  content: 'See you at seven',
  isVoiceNote: false,
  isRead: true,
  expiresAt: '2099-01-01T00:00:00.000Z',
  createdAt: new Date(2026, 10, 29, 18, 5).toISOString(),
};

describe('MessageBubble', () => {
  it('shows the text, the time and the read state on my message', () => {
    render(<MessageBubble message={msg} isMine />);
    expect(screen.getByText('See you at seven')).toBeTruthy();
    expect(screen.getByText(/^18:05 · \d+h left · Read$/)).toBeTruthy();
  });

  it('shows no read state on their message', () => {
    render(<MessageBubble message={{ ...msg, expiresAt: '2000-01-01T00:00:00.000Z' }} isMine={false} />);
    expect(screen.getByText('18:05')).toBeTruthy();
  });

  it('formats the time left', () => {
    const now = Date.parse('2026-11-29T10:00:00.000Z');
    expect(formatTimeLeft('2026-11-29T13:30:00.000Z', now)).toBe('3h left');
    expect(formatTimeLeft('2026-11-29T10:00:20.000Z', now)).toBe('1m left');
    expect(formatTimeLeft('2026-11-29T09:00:00.000Z', now)).toBeNull();
  });
});
