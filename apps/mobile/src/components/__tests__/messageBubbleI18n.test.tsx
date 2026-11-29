import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { formatTimeLeft, MessageBubble } from '../chat/MessageBubble';
import { dateErrorMessage, cancelReasonLabel } from '../../features/dates/dateCopy';
import { whyYouTwo } from '../../features/discover/whyYouTwo';
import { ErrorBoundary } from '../ErrorBoundary';
import { setLocaleForTests } from '../../i18n';

jest.mock('../../services/monitoring', () => ({ captureMonitoringError: jest.fn() }));

const msg = {
  id: 'm1',
  conversationId: 'c1',
  senderId: 'me',
  content: 'Tot zeven uur',
  isVoiceNote: false,
  isRead: false,
  expiresAt: '2099-01-01T00:00:00.000Z',
  createdAt: new Date(2026, 10, 29, 18, 5).toISOString(),
};

function Boom(): React.ReactElement {
  throw new Error('boom');
}

describe('T-090 copy follows the app language', () => {
  beforeEach(() => setLocaleForTests('nl'));
  afterEach(() => setLocaleForTests(null));

  it('shows the message meta in Dutch', () => {
    render(<MessageBubble message={msg} isMine />);
    expect(screen.getByText(/^18:05 · nog \d+ u · Verzonden$/)).toBeTruthy();
    expect(formatTimeLeft('2026-11-29T10:00:20.000Z', Date.parse('2026-11-29T10:00:00.000Z'))).toBe('nog 1 min');
  });

  it('shows the error boundary fallback in Dutch', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    spy.mockRestore();
    expect(screen.getByText('Er ging iets mis')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Opnieuw proberen' })).toBeTruthy();
  });

  it('translates date errors and cancel reasons', () => {
    expect(dateErrorMessage('plan_not_open')).toBe('Dit plan is ondertussen veranderd. Hier is de laatste stand.');
    expect(dateErrorMessage('unknown')).toBe('Er ging iets mis. Probeer het opnieuw.');
    expect(cancelReasonLabel('reschedule')).toBe('Kunnen we een andere dag kiezen?');
  });

  it('writes the why-you-two reasons in Dutch, with the intention label from the dictionary', () => {
    const reasons = whyYouTwo(
      { datingMode: 'LONG_TERM', verified: true, promptQuestionIds: [] },
      { datingMode: 'LONG_TERM', badges: ['verified'], prompts: [] },
    );
    expect(reasons.map((r) => r.text)).toEqual([
      'Jullie zoeken allebei: Langdurige relatie',
      'Jullie zijn allebei geverifieerd',
    ]);
  });
});

describe('T-090 English default', () => {
  beforeEach(() => setLocaleForTests('en'));
  afterEach(() => setLocaleForTests(null));

  it('keeps the English date copy', () => {
    expect(dateErrorMessage('availability_limit')).toBe('You can change your evenings 3 times a day. Try again tomorrow.');
    expect(cancelReasonLabel('something_came_up')).toBe('Something came up');
    expect(cancelReasonLabel('nope')).toBeUndefined();
  });
});
