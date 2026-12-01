import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DiscoverDeck, mockLike } from './deckHarness';
import { ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const dailyLimitError = () => ({
  response: { status: 429, data: { statusCode: 429, code: 'DAILY_LIKES_REACHED', dailyLimit: 10 } },
});

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('a like refused by the daily allowance (T-197)', () => {
  it('shows "That\'s today\'s set" instead of an error, even though the feed said picks were left', async () => {
    mockLike.mockRejectedValueOnce(dailyLimitError());
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    await screen.findByTestId('profile-story');

    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });

    expect(await screen.findByText("That's today's set — new people tomorrow")).toBeTruthy();
    expect(screen.queryByTestId('profile-story')).toBeNull();
    expect(screen.queryByText("Couldn't send your like. Please try again.")).toBeNull();
    expect(mockLike).toHaveBeenCalledTimes(1);
  });
});
