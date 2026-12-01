import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import type { CompletenessData, CompletenessKey } from '../../../api/profile';
import { ThemeProvider } from '../../../design';
import { CompletenessRing } from '../CompletenessRing';
import { CompletenessNudge } from '../NudgeCard';
import { useNudgeDismissals } from '../useNudgeDismissals';
import { ChecklistRow } from '../ChecklistRow';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
let mockUserId: string | undefined = 'u1';
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUserId === undefined ? null : { id: mockUserId } }),
}));

const mockStore = new Map<string, string>();
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));

const ORDER: CompletenessKey[] = [
  'photos', 'prompts', 'bio', 'familyPlans', 'interests', 'lookingFor', 'languages', 'height', 'job', 'education', 'lifestyle',
];
const KEY_FIELDS = ['familyPlans', 'interests', 'lookingFor', 'languages'];
const data = (missing: CompletenessKey[], score = 65): CompletenessData => ({
  score,
  items: ORDER.map((key) => ({ key, done: !missing.includes(key), weight: 5, keyField: KEY_FIELDS.includes(key) })),
});
const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);

beforeEach(() => {
  mockStore.clear();
  mockNavigate.mockClear();
  mockUserId = 'u1';
});

describe('CompletenessRing', () => {
  it('labels the percentage for screen readers', () => {
    wrap(
      <CompletenessRing size={96} completeness={data(['bio'], 65)}>
        <Text>A</Text>
      </CompletenessRing>,
    );
    expect(screen.getByLabelText('Profile 65% complete')).toBeTruthy();
  });

  it('says complete at 100', () => {
    wrap(
      <CompletenessRing size={96} completeness={data([], 100)}>
        <Text>A</Text>
      </CompletenessRing>,
    );
    expect(screen.getByLabelText('Profile complete')).toBeTruthy();
  });

  it('is hidden without data and still shows the avatar', () => {
    wrap(
      <CompletenessRing size={96} completeness={undefined}>
        <Text>A</Text>
      </CompletenessRing>,
    );
    expect(screen.queryByTestId('completeness-ring')).toBeNull();
    expect(screen.getByText('A')).toBeTruthy();
  });
});

describe('ChecklistRow', () => {
  it('reads label and state and fires on press', () => {
    const onPress = jest.fn();
    wrap(<ChecklistRow item={{ key: 'interests', done: false, weight: 10, keyField: true }} onPress={onPress} />);
    fireEvent.press(screen.getByLabelText('Interests, not added yet'));
    expect(onPress).toHaveBeenCalled();
  });

  it('marks a done item as done', () => {
    wrap(<ChecklistRow item={{ key: 'bio', done: true, weight: 10, keyField: false }} onPress={jest.fn()} />);
    expect(screen.getByLabelText('Bio, done')).toBeTruthy();
  });
});

/** The nudge as the deck mounts it: dismissals owned by the parent. */
function Nudge({ completeness }: { completeness: CompletenessData | null }) {
  const dismissals = useNudgeDismissals();
  return <CompletenessNudge completeness={completeness} {...dismissals} />;
}

describe('CompletenessNudge', () => {
  it('shows the family plans copy and opens the editor at the Wants kids row on Add', async () => {
    wrap(<Nudge completeness={data(['familyPlans', 'interests'])} />);
    expect(await screen.findByText('Add your family plans so we can show you people on the same page.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(mockNavigate).toHaveBeenCalledWith('EditProfile', { mode: 'edit', focus: 'familyPlans' });
  });

  it('is one compact card with Add and Not now side by side, sized for the Profile tab', async () => {
    wrap(<Nudge completeness={data(['languages'])} />);
    const card = await screen.findByTestId('completeness-nudge');
    expect(screen.getAllByTestId('completeness-nudge')).toHaveLength(1);
    // No extra gutter or ground of its own: the Profile tab places it.
    expect(card.props.style).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy();
  });

  it('"Not now" hides it and stores the dismissal', async () => {
    wrap(<Nudge completeness={data(['languages'])} />);
    fireEvent.press(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByTestId('completeness-nudge')).toBeNull());
    expect(mockStore.size).toBe(1);
  });

  it('stays hidden for a recently dismissed item', async () => {
    mockStore.set('besync.completeness.nudgeDismissed.u1', JSON.stringify({ languages: Date.now() - 1000 }));
    wrap(<Nudge completeness={data(['languages'])} />);
    await waitFor(() => expect(require('../../../utils/storage').storage.getItem).toHaveBeenCalled());
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
  });

  it('renders nothing without data or without a missing key field', async () => {
    wrap(<Nudge completeness={null} />);
    wrap(<Nudge completeness={data(['photos', 'height'])} />);
    await waitFor(() => expect(require('../../../utils/storage').storage.getItem).toHaveBeenCalled());
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
  });

  it('reads storage once across several cards and keeps a dismissal when the card changes', async () => {
    const getItem = require('../../../utils/storage').storage.getItem as jest.Mock;
    getItem.mockClear();
    const Deck = ({ card }: { card: number }) => {
      const dismissals = useNudgeDismissals();
      return (
        <View key={card}>
          <CompletenessNudge completeness={data(['languages'])} {...dismissals} />
        </View>
      );
    };
    const view = wrap(<Deck card={1} />);
    fireEvent.press(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByTestId('completeness-nudge')).toBeNull());
    view.rerender(
      <ThemeProvider>
        <Deck card={2} />
      </ThemeProvider>,
    );
    view.rerender(
      <ThemeProvider>
        <Deck card={3} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
    expect(getItem).toHaveBeenCalledTimes(1);
    expect(mockStore.size).toBe(1);
  });
});
