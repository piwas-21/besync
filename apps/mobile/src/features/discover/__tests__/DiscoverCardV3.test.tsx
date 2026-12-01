import React from 'react';
import { AccessibilityInfo, Modal, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { FadeIn, SlideInRight } from 'react-native-reanimated';

const mockGetRemaining = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Soft: 'soft' },
}));
jest.mock('../../../api/syncSignal', () => ({
  syncSignalApi: { getRemaining: (...a: unknown[]) => mockGetRemaining(...a) },
}));

import { ThemeProvider, contrastRatio, springs } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { OpeningContextCard } from '../../chat/OpeningContextCard';
import { LikeSheet } from '../LikeSheet';
import { MatchMoment } from '../MatchMoment';
import { ProfileStory } from '../ProfileStory';
import { StoryHero } from '../StoryHero';
import { VitalsRow } from '../VitalsRow';
import { cardEntering } from '../cardTransition';
import { HERO_HEIGHT_RATIO } from '../layout';
import { IDENTITY_ESTIMATE, SCRIM_TOP_PAD, scrimHeight, scrimOpacityAt, scrimStops } from '../heroScrim';
import type { LikeTarget } from '../likeTarget';
import { buildOpener } from '../likeTarget';
import { formatResetTime, nextDayStart, resetCopy } from '../resetTime';
import { toPublicStoryProfile } from '../storyModel';
import { SKELETON_DELAY_MS, useAfterDelay } from '../useAfterDelay';
import { buildVitals } from '../vitalsModel';
import { whyYouTwo } from '../whyYouTwo';
import { prompt, publicProfile } from './fixtures';
import type { PublicProfile } from '../../../api/profile';
import type { PublicProfileDetails } from '../../profileDetails/types';
import type { MatchInfo } from '../useDiscoverDeck';

const DETAILS: PublicProfileDetails = {
  heightCm: 178,
  kidsWants: 'WANTS',
  kidsHas: 'NONE',
  homeCity: 'Utrecht',
  languages: ['nl', 'en'],
  educationLevel: 'BACHELORS',
  exercise: 'ACTIVE',
};

const story = (over: Partial<PublicProfile> = {}) => toPublicStoryProfile(publicProfile('1', over));

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockGetRemaining.mockResolvedValue({ remaining: 2, dailyLimit: 5, isPremium: false });
});
afterEach(() => {
  jest.restoreAllMocks();
  setLocaleForTests(null);
});

describe('hero: scrim, badge and shape', () => {
  const verified = story({ displayName: 'Mila', age: 31, badges: ['verified'], datingMode: 'LONG_TERM' });

  /** White text over a pure white photo with the scrim at `alpha` on top: the worst case for contrast. */
  const worstCase = (alpha: number): number => {
    const mix = (photo: number, scrim: number) => Math.round(photo * (1 - alpha) + scrim * alpha);
    const backdrop = `#${[mix(255, 11), mix(255, 12), mix(255, 22)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
    return contrastRatio('#FFFFFF', backdrop);
  };

  it('keeps white text at 4.5:1 or better over a white photo, at the top of the measured name block, for any block height', () => {
    // 667 pt is the smallest phone; the hero is 69 percent of it. 300 and 400 are the name block at the
    // largest font scale (two name lines plus a wrapped badge row), well above the old 160 guess.
    const hero = Math.round(667 * HERO_HEIGHT_RATIO);
    for (const block of [120, 160, 220, 300, 400]) {
      const stops = scrimStops(hero, block);
      const total = scrimHeight(hero, block);
      // The scrim reaches past the block by the padding, and is at its floor by the block's top edge.
      expect(total).toBeGreaterThanOrEqual(block + SCRIM_TOP_PAD);
      const blockTop = 1 - block / total;
      expect(worstCase(scrimOpacityAt(stops, blockTop))).toBeGreaterThanOrEqual(4.5);
      // Every line of the block sits below its top edge, where the scrim only gets stronger.
      expect(worstCase(scrimOpacityAt(stops, 1))).toBeGreaterThan(worstCase(scrimOpacityAt(stops, blockTop)));
    }
    expect(scrimOpacityAt(scrimStops(hero, 160), 0)).toBe(0);
  });

  it('sizes the scrim from the measured name block, so a tall block at max font scale on a 667 pt phone stays readable', () => {
    const hero = Math.round(667 * HERO_HEIGHT_RATIO);
    render(<StoryHero profile={verified} height={hero} />);
    // Before measuring, the estimate applies and the 62 percent minimum wins.
    expect(StyleSheet.flatten(screen.getByTestId('hero-scrim').props.style).height).toBe(
      scrimHeight(hero, IDENTITY_ESTIMATE),
    );
    // At the largest font scale the block is 320 pt tall (plus the 20 pt gutter).
    act(() => {
      fireEvent(screen.getByTestId('hero-identity'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 320 } },
      });
    });
    const height = StyleSheet.flatten(screen.getByTestId('hero-scrim').props.style).height as number;
    expect(height).toBe(scrimHeight(hero, 340));
    expect(height).toBeGreaterThanOrEqual(340 + SCRIM_TOP_PAD);
    const stops = scrimStops(hero, 340);
    expect(worstCase(scrimOpacityAt(stops, 1 - 340 / height))).toBeGreaterThanOrEqual(4.5);
  });

  it('caps how far the name grows with the font scale', () => {
    render(<StoryHero profile={verified} height={460} />);
    expect(screen.getByText('Mila, 31').props.maxFontSizeMultiplier).toBe(1.3);
  });

  it('shows the scrim, the name and age as a header, the verified seal and the intention under it', () => {
    render(<StoryHero profile={verified} height={500} />);
    expect(screen.getByTestId('hero-scrim')).toBeTruthy();
    expect(screen.getByText('Mila, 31').props.accessibilityRole).toBe('header');
    const identity = within(screen.getByTestId('hero-identity'));
    expect(identity.getByText('Verified')).toBeTruthy();
    expect(identity.getByTestId('icon-verified', { includeHiddenElements: true })).toBeTruthy();
    expect(identity.getByText('Long-term relationship')).toBeTruthy();
  });

  it('rounds the bottom of the photo by 24 and keeps nothing else on it', () => {
    render(<StoryHero profile={verified} height={500} />);
    const photoStyle = StyleSheet.flatten(screen.getByTestId('story-hero').props.style);
    expect(photoStyle).toMatchObject({ height: 500, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByTestId('shared-chip')).toBeNull();
  });
});

describe('vitals row', () => {
  it('lists family plans, kids, height, place, languages, education and exercise, in that order', () => {
    const profile = story({ datingMode: 'LONG_TERM', details: DETAILS, distanceKm: 12 } as Partial<PublicProfile>);
    const vitals = buildVitals(profile.details, 12);
    expect(vitals.map((v) => v.key)).toEqual([
      'kidsWants',
      'kidsHas',
      'heightCm',
      'location',
      'languages',
      'educationLevel',
      'exercise',
    ]);
    expect(vitals.map((v) => v.icon)).toEqual([
      'familyPlans',
      'kids',
      'height',
      'location',
      'languages',
      'education',
      'exercise',
    ]);
  });

  it('is a list whose items read as "Height, 1 metre 78"', () => {
    const vitals = buildVitals(DETAILS, 12);
    render(<VitalsRow name="Mila" vitals={vitals} />);
    expect(screen.getByTestId('vitals-row').props.accessibilityRole).toBe('list');
    expect(screen.getByTestId('vitals-row').props.horizontal).toBe(true);
    const labels = screen.getAllByTestId('vital').map((node) => node.props.accessibilityLabel);
    expect(labels).toEqual([
      'Family plans, Wants kids',
      'Kids, No kids',
      'Height, 1 metre 78',
      'Location, Utrecht · 12 km away',
      'Languages, Dutch, English',
      'Education, Bachelor\'s degree',
      'Exercise, Exercises a lot',
    ]);
    expect(screen.getByText('178 cm')).toBeTruthy();
  });

  it('speaks a round height in metres and a short one in centimetres, and reads Dutch', () => {
    expect(buildVitals({ heightCm: 200 }, null)[0].a11y).toBe('Height, 2 metres');
    expect(buildVitals({ heightCm: 95 }, null)[0].a11y).toBe('Height, 95 centimetres');
    setLocaleForTests('nl');
    expect(buildVitals({ heightCm: 178 }, null)[0].a11y).toBe('Lengte, 1 meter 78');
  });

  it('shortens a long language list on screen but reads all of it, and hides private values', () => {
    const [languages] = buildVitals({ languages: ['nl', 'en', 'de', 'fr'] }, null);
    expect(languages.value).toBe('Dutch, English +2');
    expect(languages.a11y).toBe('Languages, Dutch, English, German, French');
    expect(buildVitals({ exercise: 'PREFER_NOT_TO_SAY' }, null)).toEqual([]);
  });

  it.each([
    [0, 'Less than 1 km away'],
    [12, '12 km away'],
    [250, '100+ km away'],
  ])('puts the city and a rounded distance of %s km in one item: %s', (km, text) => {
    expect(buildVitals({ homeCity: 'Utrecht' }, km)[0].value).toBe(`Utrecht · ${text}`);
    expect(buildVitals({}, km)[0].value).toBe(text);
  });

  it('has no location item without a city and with a missing or broken distance, and never an intention item', () => {
    expect(buildVitals({}, null)).toEqual([]);
    expect(buildVitals({}, -3)).toEqual([]);
    expect(buildVitals({ homeCity: 'Gent' }, null)[0].value).toBe('Gent');
    expect(buildVitals({ kidsWants: 'WANTS' }, 5).map((v) => v.key)).not.toContain('intention');
  });

  it('renders nothing without facts', () => {
    render(<VitalsRow name="Mila" vitals={[]} />);
    expect(screen.queryByTestId('vitals-row')).toBeNull();
  });
});

describe('the card order', () => {
  const full = story({
    displayName: 'Mila',
    datingMode: 'LONG_TERM',
    bio: 'Hello there',
    photos: [1, 2, 3, 4, 5].map((n) => ({ id: `p${n}`, url: `https://img/${n}.jpg`, isPrimary: n === 1, order: n })),
    prompts: [prompt('a'), prompt('b', { order: 1 })],
    details: { ...DETAILS, interests: ['hiking'], values: ['kindness'], smoking: 'NEVER', jobTitle: 'Nurse' },
  });

  it('runs hero, vitals, strip, photo, prompt, photo, prompt, the cards, the leftover photos, then location', () => {
    const shared: PublicProfileDetails = { interests: ['hiking'], kidsWants: 'WANTS', languages: ['nl'] };
    render(
      <ProfileStory
        profile={full}
        reasons={whyYouTwo(
          { datingMode: null, verified: false, promptQuestionIds: [], details: shared },
          { datingMode: null, badges: [], prompts: [], details: shared },
        )}
        onLikeTarget={jest.fn()}
        safety={{ onMore: jest.fn(), onReport: jest.fn(), onBlock: jest.fn() }}
      />,
    );
    const json = JSON.stringify(screen.toJSON());
    const at = (needle: string) => json.indexOf(needle);
    const sequence = [
      at('hero-scrim'),
      at('vitals-row'),
      at('you-two'),
      at('Mila photo 2'),
      at('Question a'),
      at('Mila photo 3'),
      at('Question b'),
      at('Lifestyle'),
      at('Interests'),
      at('Mila photo 4'),
      at('Mila photo 5'),
      at('profile-end-actions'),
    ];
    expect(sequence.every((i) => i > -1)).toBe(true);
    expect([...sequence].sort((x, y) => x - y)).toEqual(sequence);
  });

  it('does not repeat in the cards what the vitals row shows', () => {
    render(<ProfileStory profile={full} reasons={[]} />);
    // Height, languages, education, exercise and kids live in the row only; smoking and job stay in cards.
    expect(screen.getAllByText('Exercises a lot')).toHaveLength(1);
    expect(screen.getAllByText("Bachelor's degree")).toHaveLength(1);
    expect(screen.getAllByText('178 cm')).toHaveLength(1);
    expect(screen.getByText('Nurse')).toBeTruthy();
    expect(screen.getByText('Non-smoker')).toBeTruthy();
  });

  it('gives photos and sections their own rounded warm cards', () => {
    render(<ProfileStory profile={full} reasons={[]} />);
    const card = StyleSheet.flatten(screen.getAllByTestId('story-card')[0].props.style);
    expect(card).toMatchObject({ borderRadius: 24, padding: 8 });
    expect(screen.getAllByTestId('detail-card').length).toBeGreaterThanOrEqual(2);
  });

  it('opens the like sheet from the like on a photo and on a prompt, with the photo position', () => {
    const onLikeTarget = jest.fn();
    render(<ProfileStory profile={full} reasons={[]} onLikeTarget={onLikeTarget} />);
    fireEvent.press(screen.getByRole('button', { name: 'Like photo 2 of 5' }));
    expect(onLikeTarget).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'photo', id: 'p2', position: 2 }));
    fireEvent.press(screen.getByRole('button', { name: 'Like the answer to: Question a' }));
    expect(onLikeTarget).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'prompt', question: 'Question a' }));
  });
});

describe('like sheet', () => {
  const photoTarget: LikeTarget = { kind: 'photo', id: 'p3', url: 'https://img/3.jpg', label: 'Mila photo 3', position: 3 };
  const promptTarget: LikeTarget = { kind: 'prompt', id: 'a', question: 'A perfect Sunday', answer: 'Long walks' };

  const renderSheet = (target: LikeTarget, over: Partial<React.ComponentProps<typeof LikeSheet>> = {}) => {
    const props = {
      visible: true,
      target,
      name: 'Mila',
      onClose: jest.fn(),
      onSubmit: jest.fn().mockResolvedValue(null),
      onSubmitSignal: jest.fn().mockResolvedValue(null),
      ...over,
    };
    render(<LikeSheet {...props} />);
    return props;
  };

  it('shows the photo enlarged with an opener built from its position, and fills the comment from it', async () => {
    renderSheet(photoTarget);
    expect(screen.getByTestId('like-item-photo').props.accessibilityLabel).toBe('Mila photo 3');
    expect(within(screen.getByTestId('like-opener')).getByText('Where was photo 3 taken?')).toBeTruthy();
    await act(async () => {});
    fireEvent.press(screen.getByRole('button', { name: 'Use this opener' }));
    expect(screen.getByLabelText('Note to Mila').props.value).toBe('Where was photo 3 taken?');
    // Once it is the comment, the suggestion goes away.
    expect(screen.queryByTestId('like-opener')).toBeNull();
  });

  it('shows the prompt enlarged with an opener built from its text, never from anywhere else', async () => {
    renderSheet(promptTarget);
    expect(within(screen.getByTestId('like-item-prompt')).getByText('Long walks')).toBeTruthy();
    expect(buildOpener(promptTarget, 'Mila')).toBe(
      'Your answer to “A perfect Sunday” made me smile. How did you get there?',
    );
    expect(within(screen.getByTestId('like-opener')).getByText(/A perfect Sunday/)).toBeTruthy();
    await act(async () => {});
  });

  it('shortens a very long question in the opener', () => {
    const long: LikeTarget = { kind: 'prompt', id: 'a', question: 'x'.repeat(150), answer: 'y' };
    expect(Array.from(buildOpener(long, 'Mila')).length).toBeLessThan(130);
    expect(buildOpener(long, 'Mila')).toContain('…');
  });

  it('sends the item and the comment (300 characters at most) with a light haptic', async () => {
    const props = renderSheet(photoTarget);
    await act(async () => {});
    fireEvent.changeText(screen.getByLabelText('Note to Mila'), 'a'.repeat(320));
    expect(screen.getByLabelText('Note to Mila').props.value).toHaveLength(300);
    expect(screen.getByText('300/300')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Note to Mila'), 'Where is this?');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(props.onSubmit).toHaveBeenCalledWith({ targetType: 'photo', targetId: 'p3', note: 'Where is this?' });
    expect(props.onSubmitSignal).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  });

  it('sends once when Send like is pressed twice before the first send finishes', async () => {
    let finish: (value: string | null) => void = () => undefined;
    const onSubmit = jest.fn().mockReturnValue(new Promise<string | null>((resolve) => (finish = resolve)));
    renderSheet(photoTarget, { onSubmit });
    await act(async () => {});
    const button = screen.getByRole('button', { name: 'Send like' });
    // Both presses land before React re-renders with the busy state.
    act(() => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await act(async () => {
      finish(null);
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('sends without a comment, and shows the error when sending fails', async () => {
    const props = renderSheet(promptTarget, { onSubmit: jest.fn().mockResolvedValue("Couldn't send your like. Please try again.") });
    await act(async () => {});
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(props.onSubmit).toHaveBeenCalledWith({ targetType: 'prompt', targetId: 'a' });
    expect(screen.getByText("Couldn't send your like. Please try again.")).toBeTruthy();
  });

  it('turns the comment into a Sync Signal with the switch, and asks for a real note first', async () => {
    const props = renderSheet(promptTarget);
    await act(async () => {});
    expect(screen.getByText('Needs a note of at least 10 characters. 2 of 5 left today.')).toBeTruthy();
    fireEvent(screen.getByRole('switch', { name: 'Send as a Sync Signal' }), 'valueChange', true);
    expect(screen.queryByLabelText('Private note, only you see this')).toBeNull();

    fireEvent.changeText(screen.getByLabelText('Note to Mila'), 'short');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
    expect(screen.getByText('Write a note of at least 10 characters to send a Sync Signal.')).toBeTruthy();
    expect(props.onSubmitSignal).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Note to Mila'), 'I loved your Sunday answer');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
    expect(props.onSubmitSignal).toHaveBeenCalledWith('I loved your Sunday answer', { targetType: 'prompt', targetId: 'a' });
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('keeps the switch off and says so when today\'s Sync Signals are used up', async () => {
    mockGetRemaining.mockResolvedValue({ remaining: 0, dailyLimit: 1, isPremium: false });
    const props = renderSheet(promptTarget);
    await act(async () => {});
    expect(screen.getByText("You've used today's Sync Signals. They refresh tomorrow.")).toBeTruthy();
    const toggle = screen.getByRole('switch', { name: 'Send as a Sync Signal' });
    expect(toggle.props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(props.onSubmit).toHaveBeenCalled();
  });

  it('still works when the allowance cannot be read', async () => {
    mockGetRemaining.mockRejectedValue(new Error('offline'));
    renderSheet(promptTarget);
    await act(async () => {});
    expect(screen.getByText('Needs a note of at least 10 characters.')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Send as a Sync Signal' }).props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });
});

describe('match moment', () => {
  const match: MatchInfo = {
    userId: 'u2',
    name: 'Mila',
    photoUrl: 'https://img/mila.jpg',
    matchId: 'm-1',
    openingContext: {
      fromUserId: 'me',
      note: 'Love this one',
      target: { type: 'prompt', id: 'a' },
      item: { type: 'prompt', question: 'A perfect Sunday', answer: 'Long walks' },
    },
  };
  const renderMatch = (over: Partial<React.ComponentProps<typeof MatchMoment>> = {}) => {
    const props = {
      match,
      meId: 'me',
      myPhotoUrl: 'https://img/me.jpg',
      onSayHi: jest.fn(),
      onKeepLooking: jest.fn(),
      ...over,
    };
    render(
      <ThemeProvider scheme="light">
        <MatchMoment {...props} />
      </ThemeProvider>,
    );
    return props;
  };

  it('shows both photos, the liked item and the comment, and the two buttons', async () => {
    const props = renderMatch();
    await act(async () => {});
    expect(screen.getByText('You and Mila like each other').props.accessibilityRole).toBe('header');
    expect(screen.getByLabelText('Your photo')).toBeTruthy();
    expect(screen.getByLabelText('Mila photo 1')).toBeTruthy();
    const story = within(screen.getByTestId('match-story'));
    expect(story.getByText('You liked this')).toBeTruthy();
    expect(story.getByText('A perfect Sunday')).toBeTruthy();
    expect(story.getByText('Long walks')).toBeTruthy();
    expect(story.getByText('“Love this one”')).toBeTruthy();
    expect(story.getByText('Your note')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Say hi' }));
    expect(props.onSayHi).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole('button', { name: 'Keep looking' }));
    expect(props.onKeepLooking).toHaveBeenCalledTimes(1);
  });

  it("credits the other person's like and comment to them", async () => {
    renderMatch({ meId: 'someone-else' });
    await act(async () => {});
    expect(screen.getByText('Mila liked this')).toBeTruthy();
    expect(screen.getByText("Mila's note")).toBeTruthy();
  });

  it('shows a match that carried no item or comment as just the two photos', async () => {
    renderMatch({ match: { userId: 'u2', name: 'Mila', photoUrl: null } });
    await act(async () => {});
    expect(screen.queryByTestId('match-story')).toBeNull();
    expect(screen.getByRole('button', { name: 'Say hi' })).toBeTruthy();
  });

  it('is not shown without a match', async () => {
    renderMatch({ match: null });
    await act(async () => {});
    expect(screen.queryByTestId('match-moment')).toBeNull();
  });

  it('slides in normally and cross-fades under Reduce Motion, without confetti either way', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    renderMatch();
    await act(async () => {});
    expect(screen.UNSAFE_getByType(Modal).props.animationType).toBe('slide');
    screen.unmount();

    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    renderMatch();
    await act(async () => {});
    expect(screen.UNSAFE_getByType(Modal).props.animationType).toBe('fade');
  });
});

describe('opening card of the chat', () => {
  it('shows the liked prompt and the comment as the first thing in the thread', () => {
    render(
      <OpeningContextCard
        me="me"
        otherName="Mila"
        context={{
          fromUserId: 'me',
          note: 'Love this one',
          target: { type: 'prompt', id: 'a' },
          item: { type: 'prompt', question: 'A perfect Sunday', answer: 'Long walks' },
        }}
      />,
    );
    const card = within(screen.getByTestId('opening-context'));
    expect(card.getByText('A perfect Sunday')).toBeTruthy();
    expect(card.getByText('Long walks')).toBeTruthy();
    expect(card.getByText('“Love this one”')).toBeTruthy();
  });

  it('shows a liked photo with no comment', () => {
    render(
      <OpeningContextCard
        me="me"
        otherName="Mila"
        context={{ fromUserId: 'u2', note: '', target: { type: 'photo', id: 'p' }, item: { type: 'photo', url: 'https://img/p.jpg' } }}
      />,
    );
    expect(screen.getByTestId('opening-item-photo')).toBeTruthy();
    expect(screen.queryByText(/“/)).toBeNull();
  });
});

describe('motion', () => {
  it('springs the next profile in with damping inside 18 to 22, and cross-fades under Reduce Motion', () => {
    const spring = cardEntering(false);
    expect(spring).toBeInstanceOf(SlideInRight);
    const damping = (spring as unknown as { dampingV: number }).dampingV;
    expect(damping).toBeGreaterThanOrEqual(18);
    expect(damping).toBeLessThanOrEqual(22);
    expect(damping).toBe(springs.gentle.damping);

    const fade = cardEntering(true);
    expect(fade).toBeInstanceOf(FadeIn);
    expect(fade).not.toBeInstanceOf(SlideInRight);
  });
});

describe('skeleton delay', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('turns on only after 300 ms of loading', () => {
    expect(SKELETON_DELAY_MS).toBe(300);
    const { result, rerender } = renderHook(({ active }: { active: boolean }) => useAfterDelay(active), { initialProps: { active: true } });
    expect(result.current).toBe(false);
    act(() => jest.advanceTimersByTime(299));
    expect(result.current).toBe(false);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current).toBe(true);
    rerender({ active: false });
    expect(result.current).toBe(false);
  });

  it('never shows for a load that finishes sooner', () => {
    const { result, rerender } = renderHook(({ active }: { active: boolean }) => useAfterDelay(active), { initialProps: { active: true } });
    act(() => jest.advanceTimersByTime(200));
    rerender({ active: false });
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current).toBe(false);
  });
});

describe('all caught up', () => {
  it('finds the next local midnight, also across a 25 hour day', () => {
    // 2026-11-30 20:00 UTC is 21:00 in Amsterdam: the next day starts at 23:00 UTC.
    expect(nextDayStart(new Date('2026-11-30T20:00:00Z'), 'Europe/Amsterdam').toISOString()).toBe('2026-11-30T23:00:00.000Z');
    // The clocks go back in Amsterdam on 2026-10-25: the day after is 25 hours long.
    expect(nextDayStart(new Date('2026-10-24T23:30:00Z'), 'Europe/Amsterdam').toISOString()).toBe('2026-10-25T23:00:00.000Z');
    // No zone stored: UTC, like the server.
    expect(nextDayStart(new Date('2026-11-30T20:00:00Z'), null).toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('says "midnight" when the day resets at the clock\'s midnight, in both languages', () => {
    const now = new Date('2026-11-30T20:00:00Z');
    expect(resetCopy(now, 'Europe/Amsterdam', 'Europe/Amsterdam')).toBe('New people at midnight');
    expect(resetCopy(now, null, 'UTC')).toBe('New people at midnight');
    setLocaleForTests('nl');
    expect(resetCopy(now, 'Europe/Amsterdam', 'Europe/Amsterdam')).toBe('Nieuwe mensen om middernacht');
  });

  it('falls back to the time when the reset is not at local midnight', () => {
    // Resets at Tokyo midnight (15:00 UTC) but the person is in Amsterdam, where it is 16:00.
    const now = new Date('2026-11-30T10:00:00Z');
    expect(resetCopy(now, 'Asia/Tokyo', 'Europe/Amsterdam')).toBe('New people at 4:00 PM');
    setLocaleForTests('nl');
    expect(resetCopy(now, 'Asia/Tokyo', 'Europe/Amsterdam')).toBe('Nieuwe mensen om 16:00');
  });

  it('formats that moment in the zone the person is in, in the app language', () => {
    const now = new Date('2026-11-30T20:00:00Z');
    expect(formatResetTime(now, 'Europe/Amsterdam', 'Europe/Amsterdam')).toBe('12:00 AM');
    // A day that resets in Tokyo (15:00 UTC), seen from Amsterdam at 16:00.
    expect(formatResetTime(new Date('2026-11-30T10:00:00Z'), 'Asia/Tokyo', 'Europe/Amsterdam')).toBe('4:00 PM');
    setLocaleForTests('nl');
    expect(formatResetTime(new Date('2026-11-30T10:00:00Z'), 'Asia/Tokyo', 'Europe/Amsterdam')).toBe('16:00');
  });
});
