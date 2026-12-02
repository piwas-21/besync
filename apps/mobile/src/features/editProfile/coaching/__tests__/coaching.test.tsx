import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { ThemeProvider } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';
import type { Profile } from '../../../../api';

const mockStore: Record<string, string> = {};
jest.mock('../../../../utils/storage', () => ({
  storage: {
    getItem: jest.fn(async (key: string) => mockStore[key] ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore[key] = value;
    }),
  },
}));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()), impactAsync: jest.fn(() => Promise.resolve()) }));

import { buildCoaching, categoryAnchor, ordinal, pickCoachStep } from '../coachingModel';
import { coachFeedbackKey } from '../coachFeedbackStore';
import { CoachingSection } from '../CoachingSection';

const empty = { photos: [], prompts: [] } as unknown as Profile;
const full = {
  bio: 'Hi there',
  heightCm: 170,
  jobTitle: 'Chef',
  educationLevel: 'MASTERS',
  homeCity: 'Utrecht',
  kidsWants: 'OPEN',
  interests: ['hiking'],
  languages: ['nl'],
  lookingFor: ['kindness'],
  values: ['kindness'],
  causes: ['environment'],
  exercise: 'ACTIVE',
  drinking: 'SOCIALLY',
  smoking: 'NEVER',
  photos: [1, 2, 3, 4, 5, 6],
  prompts: [1, 2, 3],
} as unknown as Profile;

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

describe('buildCoaching', () => {
  it('counts the four categories', () => {
    const { categories } = buildCoaching({ profile: { ...empty, bio: 'Hi', heightCm: 170, prompts: [{}] as never }, photoCount: 2 });
    expect(categories).toEqual([
      { id: 'basics', done: 2, total: 6 },
      { id: 'photos', done: 2, total: 6 },
      { id: 'prompts', done: 1, total: 3 },
      { id: 'more', done: 0, total: 8 },
    ]);
  });

  it('puts a 3rd photo and a 2nd prompt first, with ordinals, and each step once', () => {
    const { steps } = buildCoaching({ profile: empty, photoCount: 2 });
    expect(steps[0]).toMatchObject({ id: 'photos', ordinal: '3rd' });
    expect(steps[1]).toMatchObject({ id: 'prompts', ordinal: '1st' });
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
  });

  it('is empty for a complete profile', () => {
    expect(buildCoaching({ profile: full }).steps).toEqual([]);
  });

  it('formats ordinals in both languages', () => {
    expect([1, 2, 3, 4, 11, 12, 21].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '21st']);
    setLocaleForTests('nl');
    expect(ordinal(4)).toBe('4e');
  });

  it('a category card jumps to its first open step, else its section', () => {
    const model = buildCoaching({ profile: { ...full, heightCm: null } });
    expect(categoryAnchor(model, 'basics')).toBe('height');
    expect(categoryAnchor(model, 'photos')).toBe('photos');
  });

  it('skips steps marked not helpful', () => {
    const { steps } = buildCoaching({ profile: empty, photoCount: 0 });
    expect(pickCoachStep(steps, {})?.id).toBe('photos');
    expect(pickCoachStep(steps, { photos: 'not_helpful' })?.id).toBe('prompts');
  });
});

describe('CoachingSection', () => {
  const onJump = jest.fn();
  const render_ = (userId = 'u1', profile = empty, photoCount = 3) =>
    render(
      <ThemeProvider scheme="light">
        <CoachingSection profile={profile} photoCount={photoCount} userId={userId} onJump={onJump} />
      </ThemeProvider>,
    );

  beforeEach(() => onJump.mockClear());

  it('shows the four cards with x/y and jumps on tap', async () => {
    render_();
    await act(async () => undefined);
    expect(screen.getByText('0/6', { exact: false })).toBeTruthy();
    expect(screen.getByText('3/6')).toBeTruthy();
    fireEvent.press(screen.getByTestId('coach-category-photos'));
    expect(onJump).toHaveBeenCalledWith('photos');
    expect(screen.getByTestId('coach-category-prompts').props.accessibilityLabel).toBe('Prompts, 0 of 3. Go to this section.');
  });

  it('shows one next-step card, and Go jumps to it', async () => {
    render_();
    await act(async () => undefined);
    expect(screen.getAllByTestId('coach-card')).toHaveLength(1);
    expect(screen.getByText('Answer a 1st prompt')).toBeTruthy();
    fireEvent.press(screen.getByTestId('coach-go'));
    expect(onJump).toHaveBeenCalledWith('prompts');
  });

  it('is one compact card: icon, title with a one-line why, chevron, and quiet 44pt thumbs with labels', async () => {
    render_();
    await act(async () => undefined);
    const card = screen.getByTestId('coach-card');
    expect(within(card).getByTestId('icon-chat', { includeHiddenElements: true })).toBeTruthy();
    expect(within(card).getByText('Answer a 1st prompt')).toBeTruthy();
    expect(within(card).getByText('Prompts make it easy to start a chat.')).toBeTruthy();
    expect(within(card).getByTestId('icon-chevronRight', { includeHiddenElements: true })).toBeTruthy();
    expect(within(card).queryByText('Go')).toBeNull();
    expect(screen.getByTestId('coach-go').props.accessibilityLabel).toBe('Go to: Answer a 1st prompt');
    const up = screen.getByTestId('coach-helpful');
    const down = screen.getByTestId('coach-not-helpful');
    expect(up.props.accessibilityLabel).toBe('Helpful');
    expect(down.props.accessibilityLabel).toBe('Not helpful');
    expect(up.props.accessibilityRole).toBe('button');
    expect(within(up).getByTestId('icon-thumbsUp', { includeHiddenElements: true })).toBeTruthy();
    expect(within(down).getByTestId('icon-thumbsDown', { includeHiddenElements: true })).toBeTruthy();
    for (const button of [up, down]) {
      const style = StyleSheet.flatten(button.props.style);
      expect(style.width).toBe(44);
      expect(style.height).toBe(44);
    }
  });

  it('stores feedback under the account key and shows no second card this visit', async () => {
    render_('u1');
    await act(async () => undefined);
    await act(async () => {
      fireEvent.press(screen.getByTestId('coach-not-helpful'));
    });
    expect(JSON.parse(mockStore[coachFeedbackKey('u1')]!)).toEqual({ prompts: 'not_helpful' });
    expect(screen.queryByTestId('coach-card')).toBeNull();
    expect(screen.getByTestId('coach-thanks')).toBeTruthy();
  });

  it('does not repeat a step marked not helpful on the next visit, and does not leak between accounts', async () => {
    mockStore[coachFeedbackKey('u1')] = JSON.stringify({ prompts: 'not_helpful' });
    const first = render_('u1');
    await act(async () => undefined);
    expect(screen.queryByText('Answer a 1st prompt')).toBeNull();
    first.unmount();
    render_('u2');
    await act(async () => undefined);
    expect(screen.getByText('Answer a 1st prompt')).toBeTruthy();
  });

  it('says the basics are covered when nothing is left', async () => {
    render_('u1', full, 6);
    await act(async () => undefined);
    expect(screen.getByTestId('coach-all-done')).toBeTruthy();
  });

  it('speaks Dutch', async () => {
    setLocaleForTests('nl');
    render_();
    await act(async () => undefined);
    expect(screen.getByText('Beantwoord een 1e prompt')).toBeTruthy();
    expect(screen.getByText('Met prompts begin je makkelijk een gesprek.')).toBeTruthy();
    expect(screen.getByTestId('coach-helpful').props.accessibilityLabel).toBe('Nuttig');
    expect(screen.getByTestId('coach-not-helpful').props.accessibilityLabel).toBe('Niet nuttig');
  });
});
