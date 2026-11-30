import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThreadComposer } from '../ThreadComposer';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

const setup = (extra: Partial<React.ComponentProps<typeof ThreadComposer>> = {}) => {
  const onSend = jest.fn(async () => true);
  const onTyping = jest.fn();
  const onSendVoice = jest.fn(async () => true);
  render(
    <ThreadComposer
      conversationId="c1"
      online
      error={null}
      starters={[]}
      onTyping={onTyping}
      onSend={onSend}
      onSendVoice={onSendVoice}
      {...extra}
    />
  );
  return { onSend, onTyping, onSendVoice };
};

const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Message'), text);
const pressSend = async () => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Send message' }));
  });
};

describe('ThreadComposer', () => {
  it('sends a kind message straight away and clears the draft', async () => {
    const { onSend, onTyping } = setup();
    type('How was your weekend?');
    expect(onTyping).toHaveBeenCalledWith(true);
    await pressSend();
    expect(onSend).toHaveBeenCalledWith('How was your weekend?');
    expect(screen.getByLabelText('Message').props.value).toBe('');
    expect(screen.queryByTestId('kindness-nudge')).toBeNull();
  });

  it('asks "Are you sure?" on a hurtful message and still sends it with "Send anyway"', async () => {
    const { onSend } = setup();
    type('you idiot');
    await pressSend();
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByText(/Are you sure\?/)).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send anyway' }));
    });
    expect(onSend).toHaveBeenCalledWith('you idiot');
    expect(screen.queryByTestId('kindness-nudge')).toBeNull();
  });

  it('hides the nudge when the message is edited', async () => {
    setup();
    type('you idiot');
    await pressSend();
    fireEvent.press(screen.getByRole('button', { name: 'Edit message' }));
    expect(screen.queryByTestId('kindness-nudge')).toBeNull();
    type('you are lovely');
    expect(screen.queryByTestId('kindness-nudge')).toBeNull();
  });

  it('keeps the draft when sending fails and blocks sending offline', async () => {
    const onSend = jest.fn(async () => false);
    setup({ onSend });
    type('Hi there');
    await pressSend();
    expect(screen.getByLabelText('Message').props.value).toBe('Hi there');

    screen.unmount();
    const offline = setup({ online: false });
    type('Hi there');
    await pressSend();
    expect(offline.onSend).not.toHaveBeenCalled();
  });

  it('puts a starter into the draft (never sends it) and shows the error', () => {
    const { onSend } = setup({ starters: ['Where was that photo taken?'], error: 'Failed to send message' });
    fireEvent.press(screen.getByRole('button', { name: 'Where was that photo taken?' }));
    expect(screen.getByLabelText('Message').props.value).toBe('Where was that photo taken?');
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.queryByTestId('starters')).toBeNull();
    expect(screen.getByText('Failed to send message')).toBeTruthy();
  });
});
