import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import type { CompletenessData, CompletenessKey } from '../../../api/profile';
import { ThemeProvider } from '../../../design';
import { CompletenessRing } from '../CompletenessRing';
import { CompletenessNudge } from '../NudgeCard';
import { ChecklistRow } from '../ChecklistRow';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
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

describe('CompletenessNudge', () => {
  it('shows the family plans copy and opens the details editor on Add', async () => {
    wrap(<CompletenessNudge completeness={data(['familyPlans', 'interests'])} />);
    expect(await screen.findByText('Add your family plans so we can show you people on the same page.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(mockNavigate).toHaveBeenCalledWith('DetailsEdit', { section: 'family' });
  });

  it('"Not now" hides it and stores the dismissal', async () => {
    wrap(<CompletenessNudge completeness={data(['languages'])} />);
    fireEvent.press(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByTestId('completeness-nudge')).toBeNull());
    expect(mockStore.size).toBe(1);
  });

  it('stays hidden for a recently dismissed item', async () => {
    mockStore.set('besync.completeness.nudgeDismissed', JSON.stringify({ languages: Date.now() - 1000 }));
    wrap(<CompletenessNudge completeness={data(['languages'])} />);
    await waitFor(() => expect(require('../../../utils/storage').storage.getItem).toHaveBeenCalled());
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
  });

  it('renders nothing without data or without a missing key field', async () => {
    wrap(<CompletenessNudge completeness={null} />);
    wrap(<CompletenessNudge completeness={data(['photos', 'height'])} />);
    await waitFor(() => expect(require('../../../utils/storage').storage.getItem).toHaveBeenCalled());
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
  });
});
