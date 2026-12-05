import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockListMyReports = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/safety', () => ({
  safetyApi: { listMyReports: (...args: unknown[]) => mockListMyReports(...args) },
}));

import { setLocaleForTests } from '../../../i18n';
import { HelpSafetyScreen } from '../HelpSafetyScreen';

let openUrl: jest.SpyInstance;

const report = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  createdAt: '2026-11-20T10:00:00.000Z',
  reason: 'HARASSMENT',
  status: 'received',
  reviewedAt: null,
  reportedName: 'Sam',
  ...over,
});
const page = (data: unknown[], total = data.length) => ({ data, meta: { total, page: 1, limit: 20 } });

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockListMyReports.mockResolvedValue(page([]));
  openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  setLocaleForTests(null);
});

const open = (title: string) => fireEvent.press(screen.getByRole('button', { name: title }));

describe('HelpSafetyScreen: Get help', () => {
  it('shows the emergency info first, then popular articles as rows with a subtitle', () => {
    render(<HelpSafetyScreen />);
    expect(screen.getByText('In immediate danger, call 112.')).toBeTruthy();
    for (const title of ['Safety features', 'How verification works', 'Reports and blocks', 'Date check-in']) {
      expect(screen.getByRole('button', { name: title })).toBeTruthy();
    }
    expect(screen.getByText('A private reminder to check in on yourself')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Popular articles' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'More topics' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Safety tips for first dates' })).toBeTruthy();
  });

  it('keeps articles collapsed until opened, and opens one at a time', () => {
    render(<HelpSafetyScreen />);
    expect(screen.queryByTestId('help-article-checkin')).toBeNull();
    open('Date check-in');
    expect(screen.getByText(/optional reminder you set for yourself/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Date check-in' }).props.accessibilityState.expanded).toBe(true);
    open('How verification works');
    expect(screen.queryByTestId('help-article-checkin')).toBeNull();
    expect(screen.getByTestId('help-article-verification')).toBeTruthy();
  });

  it('searches on the device and shows the match count', () => {
    render(<HelpSafetyScreen />);
    fireEvent.changeText(screen.getByLabelText('Search help'), 'selfie');
    expect(screen.getByRole('button', { name: 'How verification works' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Date check-in' })).toBeNull();
    expect(screen.queryByRole('header', { name: 'Popular articles' })).toBeNull();
    expect(screen.getByText(/article.* found/)).toBeTruthy();
  });

  it('search ignores case and accents, and needs every word', () => {
    render(<HelpSafetyScreen />);
    fireEvent.changeText(screen.getByLabelText('Search help'), 'VERIFICATION selfie zzzz');
    expect(screen.queryByRole('button', { name: 'How verification works' })).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Search help'), 'VÉRIFICATION SELFIE');
    expect(screen.getByRole('button', { name: 'How verification works' })).toBeTruthy();
  });

  it('shows a helpful empty result that still offers the contact card, and clears', () => {
    render(<HelpSafetyScreen />);
    fireEvent.changeText(screen.getByLabelText('Search help'), 'zzzz');
    expect(screen.getByText(/No articles match "zzzz"/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Email support' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('header', { name: 'Popular articles' })).toBeTruthy();
  });

  it('has the "Still have a question?" card and no Premium upsell', () => {
    render(<HelpSafetyScreen />);
    expect(screen.getByRole('header', { name: 'Still have a question?' })).toBeTruthy();
    expect(screen.queryByText(/premium/i)).toBeNull();
  });

  it.each([
    ['How verification works', 'Open verification', 'Verification'],
    ['Reports and blocks', 'Blocked users', 'BlockedUsers'],
    ['Privacy and your data', 'Privacy policy', 'Privacy'],
    ['Privacy and your data', 'Terms of service', 'Terms'],
    ['Privacy and your data', 'Open settings', 'Settings'],
  ])('in "%s" the "%s" button opens %s', (topic, label, route) => {
    render(<HelpSafetyScreen />);
    open(topic);
    fireEvent.press(screen.getByRole('button', { name: label }));
    expect(mockNavigate).toHaveBeenCalledWith(route);
  });

  it('"See my reports" switches to Support updates', async () => {
    render(<HelpSafetyScreen />);
    open('Reports and blocks');
    fireEvent.press(screen.getByRole('button', { name: 'See my reports' }));
    expect(await screen.findByText('No updates yet')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('opens a mailto link with an encoded subject', async () => {
    render(<HelpSafetyScreen />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Email support' }));
    });
    expect(openUrl).toHaveBeenCalledWith('mailto:support@besync.app?subject=BeSync%20support');
    expect(screen.queryByText(/could not open your email app/)).toBeNull();
  });

  it('shows the address when opening is rejected', async () => {
    openUrl.mockRejectedValue(new Error('nope'));
    render(<HelpSafetyScreen />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Email support' }));
    });
    expect(screen.getByText(/support@besync\.app/)).toBeTruthy();
  });

  it('renders and searches in Dutch', () => {
    setLocaleForTests('nl');
    render(<HelpSafetyScreen />);
    expect(screen.getByText('Bel 112 bij direct gevaar.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Veiligheidsfuncties' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Nog een vraag?' })).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Zoek in hulp'), 'selfie');
    expect(screen.getByRole('button', { name: 'Hoe verificatie werkt' })).toBeTruthy();
  });
});

describe('HelpSafetyScreen: Support updates', () => {
  const goToUpdates = () => fireEvent.press(screen.getByRole('tab', { name: 'Support updates' }));

  it('has two tabs, Get help selected first', () => {
    render(<HelpSafetyScreen />);
    expect(screen.getByRole('tab', { name: 'Get help' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('tab', { name: 'Support updates' }).props.accessibilityState.selected).toBe(false);
    expect(mockListMyReports).not.toHaveBeenCalled();
  });

  it('shows a warm empty state', async () => {
    render(<HelpSafetyScreen />);
    goToUpdates();
    expect(await screen.findByText("If you report someone, you'll see updates here.")).toBeTruthy();
    expect(mockListMyReports).toHaveBeenCalledWith(1, 20);
  });

  it('lists reports with a status chip and dates, and never says more than the status', async () => {
    mockListMyReports.mockResolvedValue(
      page([
        report(),
        report({ id: 'r2', status: 'action_taken', reviewedAt: '2026-11-25T10:00:00.000Z', reportedName: null, reason: 'SCAM' }),
        report({ id: 'r3', status: 'in_review', reason: 'SPAM' }),
        report({ id: 'r4', status: 'reviewed', reason: 'OTHER' }),
      ])
    );
    render(<HelpSafetyScreen />);
    goToUpdates();
    expect(await screen.findByText('Harassment · Sam')).toBeTruthy();
    expect(screen.getByText('Scam / catfish · Someone')).toBeTruthy();
    for (const status of ['Received', 'In review', 'Reviewed', 'Action taken']) {
      expect(screen.getByText(status)).toBeTruthy();
    }
    expect(screen.getAllByText(/^Reported /)).toHaveLength(4);
    expect(screen.getAllByText(/^Reviewed /)).toHaveLength(1);
    expect(screen.queryByText(/banned|suspended/i)).toBeNull();
  });

  it('shows an error with a retry', async () => {
    mockListMyReports.mockRejectedValueOnce(new Error('offline'));
    render(<HelpSafetyScreen />);
    goToUpdates();
    expect(await screen.findByText('We could not load your reports')).toBeTruthy();
    mockListMyReports.mockResolvedValue(page([report()]));
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Harassment · Sam')).toBeTruthy();
  });

  it('pull to refresh reloads', async () => {
    render(<HelpSafetyScreen />);
    goToUpdates();
    await screen.findByText('No updates yet');
    mockListMyReports.mockResolvedValue(page([report()]));
    const list = screen.getByTestId('support-updates-list');
    await act(async () => {
      list.props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(screen.getByText('Harassment · Sam')).toBeTruthy());
    expect(mockListMyReports).toHaveBeenCalledTimes(2);
  });

  it('loads the next page at the end of the list', async () => {
    mockListMyReports.mockResolvedValueOnce(page([report()], 2));
    render(<HelpSafetyScreen />);
    goToUpdates();
    await screen.findByText('Harassment · Sam');
    mockListMyReports.mockResolvedValueOnce(page([report({ id: 'r9', reason: 'SPAM' })], 2));
    await act(async () => {
      screen.getByTestId('support-updates-list').props.onEndReached();
    });
    expect(await screen.findByText('Spam · Sam')).toBeTruthy();
    expect(mockListMyReports).toHaveBeenLastCalledWith(2, 20);
  });

  it('two quick end-reached events request one page, then the following page', async () => {
    mockListMyReports.mockResolvedValueOnce(page([report()], 3));
    render(<HelpSafetyScreen />);
    goToUpdates();
    await screen.findByText('Harassment · Sam');
    let release: (value: unknown) => void = () => undefined;
    mockListMyReports.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const list = screen.getByTestId('support-updates-list');
    await act(async () => {
      list.props.onEndReached();
      list.props.onEndReached();
    });
    expect(mockListMyReports.mock.calls.map((c) => c[0])).toEqual([1, 2]);
    await act(async () => {
      release(page([report({ id: 'r2', reason: 'SPAM' })], 3));
    });
    mockListMyReports.mockResolvedValueOnce(page([report({ id: 'r3', reason: 'SCAM' })], 3));
    await act(async () => {
      screen.getByTestId('support-updates-list').props.onEndReached();
    });
    expect(mockListMyReports.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('stops asking for pages when one comes back empty', async () => {
    mockListMyReports.mockResolvedValueOnce(page([report()], 5));
    render(<HelpSafetyScreen />);
    goToUpdates();
    await screen.findByText('Harassment · Sam');
    mockListMyReports.mockResolvedValueOnce(page([], 5));
    await act(async () => {
      screen.getByTestId('support-updates-list').props.onEndReached();
    });
    await act(async () => {
      screen.getByTestId('support-updates-list').props.onEndReached();
    });
    expect(mockListMyReports).toHaveBeenCalledTimes(2);
  });

  it('shows an inline error when a refresh fails while reports are listed, and clears it on success', async () => {
    mockListMyReports.mockResolvedValueOnce(page([report()]));
    render(<HelpSafetyScreen />);
    goToUpdates();
    await screen.findByText('Harassment · Sam');
    mockListMyReports.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      screen.getByTestId('support-updates-list').props.refreshControl.props.onRefresh();
    });
    expect(await screen.findByTestId('refresh-failed')).toBeTruthy();
    expect(screen.getByText('Harassment · Sam')).toBeTruthy();
    mockListMyReports.mockResolvedValueOnce(page([report()]));
    await act(async () => {
      screen.getByTestId('support-updates-list').props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(screen.queryByTestId('refresh-failed')).toBeNull());
  });

  it('renders in Dutch', async () => {
    setLocaleForTests('nl');
    mockListMyReports.mockResolvedValue(page([report({ status: 'in_review' })]));
    render(<HelpSafetyScreen />);
    fireEvent.press(screen.getByRole('tab', { name: 'Supportupdates' }));
    expect(await screen.findByText('In behandeling')).toBeTruthy();
    expect(screen.getByText('Intimidatie · Sam')).toBeTruthy();
  });
});
