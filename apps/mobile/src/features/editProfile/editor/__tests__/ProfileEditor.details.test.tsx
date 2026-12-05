import React from 'react';
import { Modal, ScrollView } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';

jest.mock('../../../../utils/pickImage', () => ({ pickImage: jest.fn(async () => null) }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ measurementSystem: 'metric' }] }));
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
const mockGetMyProfile = jest.fn();
const mockGetProfile = jest.fn();
const mockUpdateProfile = jest.fn();
const mockToast = { show: jest.fn() };

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: mockGoBack,
    navigate: mockNavigate,
    addListener: () => () => undefined,
  }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('../../../../api', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    updateProfile: (...a: unknown[]) => mockUpdateProfile(...a),
  },
}));
const mockPhotosRemove = jest.fn();
jest.mock('../../../../api/photos', () => ({
  MAX_PHOTOS: 6,
  photosApi: {
    list: () =>
      Promise.resolve([
        { id: 'a', url: 'https://cdn/a.jpg', isPrimary: true, isLive: true, order: 0, createdAt: '2026-01-01T00:00:00Z' },
      ]),
    remove: (...a: unknown[]) => mockPhotosRemove(...a),
  },
}));
jest.mock('../../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', photoVerified: false }, refreshUser: jest.fn() }),
}));
jest.mock('../../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../profileDetails/useProfileOptions', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useProfileOptions: () => require('../../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS,
}));
jest.mock('../../../../design', () => ({
  ...jest.requireActual('../../../../design'),
  useToast: () => mockToast,
}));
jest.mock('../../../photos/grid/PhotoGrid', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MockText } = require('react-native');
  return {
    PhotoGrid: (props: { photos: { id: string }[]; onRemove: (id: string) => void }) => (
      <MockText accessibilityRole="button" accessibilityLabel="remove-first" onPress={() => props.onRemove(props.photos[0].id)}>
        photo-grid
      </MockText>
    ),
  };
});

import type { EditProfileParams } from '../anchors';
import { ProfileEditor } from '../ProfileEditor';
import { publicProfile } from '../../../discover/__tests__/fixtures';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const profile = {
  id: 'p1',
  displayName: 'Sam',
  gender: 'woman',
  bio: 'Hello',
  datingMode: 'LONG_TERM',
  prompts: [],
  heightCm: 170,
  jobTitle: 'Chef',
  educationLevel: 'BACHELORS',
  exercise: 'ACTIVE',
  interests: ['hiking', 'yoga', 'wine'],
  languages: ['nl', 'en', 'de'],
  lookingFor: ['kindness'],
};

const tree = (params?: EditProfileParams) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ThemeProvider scheme="light">
      <ProfileEditor params={params} />
    </ThemeProvider>
  </SafeAreaProvider>
);

const renderEditor = async (params?: EditProfileParams) => {
  const view = render(tree(params));
  await act(async () => undefined);
  return view;
};

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockGetMyProfile.mockResolvedValue(profile);
  mockUpdateProfile.mockResolvedValue({});
  mockPhotosRemove.mockResolvedValue(undefined);
  mockGetProfile.mockResolvedValue(publicProfile('u1', { displayName: 'Sam', bio: 'Hello' }));
});
afterEach(() => setLocaleForTests(null));

describe('details rows in the grouped cards', () => {
  it('shows About you, Vitals, Looking for and Private details with formatted values', async () => {
    await renderEditor();
    const headers = screen.getAllByRole('header').map((h) => h.props.children);
    for (const title of ['About you', 'Vitals', 'Looking for', 'Prompts', 'Private details']) {
      expect(headers).toContain(title);
    }
    expect(screen.getByRole('button', { name: 'Interests, 3 interests' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Languages, Dutch, English +1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Star sign, Add' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Height, 170 cm' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Job, Chef' })).toBeTruthy();
    expect(screen.getByRole('button', { name: "Education, Bachelor's degree" })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Home city, Add' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Exercise, Exercises a lot' })).toBeTruthy();
    for (const label of ['Drinking', 'Smoking', 'Has kids', 'Wants kids']) {
      expect(screen.getByRole('button', { name: `${label}, Add` })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: "Qualities I'm looking for, Kindness" })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Religion and politics, Manage' })).toBeTruthy();
  });

  it('puts the rows in the order of the design: the Bio card comes first, then About you with the details', async () => {
    await renderEditor();
    const order = ['row-bio', 'row-name', 'row-gender', 'row-interests', 'row-languages', 'row-starSign'];
    const all = screen.getAllByTestId(/^row-(?!.*-slot$)/).map((n) => n.props.testID as string);
    expect(all.filter((id) => order.includes(id))).toEqual(order);
    expect(all.indexOf('row-heightCm')).toBeGreaterThan(all.indexOf('row-starSign'));
    expect(all.indexOf('row-intention')).toBeGreaterThan(all.indexOf('row-kidsWants'));
    expect(all.indexOf('row-lookingFor')).toBe(all.indexOf('row-intention') + 1);
  });

  it('every row has a button role, a label with its value, and at least 56pt height', async () => {
    await renderEditor();
    const row = screen.getByTestId('row-heightCm');
    expect(row.props.accessibilityRole).toBe('button');
    expect(row.props.accessibilityLabel).toBe('Height, 170 cm');
    const style = typeof row.props.style === 'function' ? row.props.style({ pressed: false }) : row.props.style;
    expect(style.minHeight).toBeGreaterThanOrEqual(56);
  });

  it('the private details row opens the existing sensitive screen and saves nothing', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-private'));
    expect(mockNavigate).toHaveBeenCalledWith('SensitiveDetails');
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });

  it('a choice saves only its key, shows at once and is rolled back with a toast when the server refuses', async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error('500'));
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-exercise'));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Never exercises' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ exercise: 'NEVER' });
    expect(screen.getByRole('button', { name: 'Exercise, Exercises a lot' })).toBeTruthy();
    expect(mockToast.show).toHaveBeenCalledWith({
      message: 'Could not save that. Please try again.',
      tone: 'error',
      action: { label: 'Try again', onPress: expect.any(Function) },
    });
  });

  it('a choice that works stays and says Saved', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-smoking'));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Non-smoker' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ smoking: 'NEVER' });
    expect(screen.getByRole('button', { name: /^Smoking, / })).toBeTruthy();
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' });
  });

  it('the height wheel saves a number and updates the row', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-heightCm'));
    const y = (183 - 100) * 44;
    fireEvent(screen.getByTestId('height-wheel-scroll', { includeHiddenElements: true }), 'momentumScrollEnd', { nativeEvent: { contentOffset: { y } } });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ heightCm: 183 });
    expect(screen.getByRole('button', { name: 'Height, 183 cm' })).toBeTruthy();
  });

  it('a hidden field shows a Hidden tag on its row, and the switch in its sheet turns it on and off', async () => {
    mockGetMyProfile.mockResolvedValue({ ...profile, hiddenFields: ['cannabis', 'heightCm'] });
    await renderEditor();
    expect(screen.getByTestId('row-heightCm-hidden')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Height, 170 cm, hidden from your profile' })).toBeTruthy();
    expect(screen.queryByTestId('row-jobTitle-hidden')).toBeNull();
    fireEvent.press(screen.getByTestId('row-heightCm'));
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'Show Height on your profile' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ hiddenFields: ['cannabis'] });
    expect(screen.queryByTestId('row-heightCm-hidden')).toBeNull();
  });

  it('shows the success haptic path: a saved field plays Saved', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-smoking'));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Prefer not to say' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ smoking: 'PREFER_NOT_TO_SAY' });
    expect(screen.getByRole('button', { name: 'Smoking, Prefer not to say' })).toBeTruthy();
  });

  it('shows the coaching cards, the one next step, and the verification row', async () => {
    await renderEditor();
    expect(screen.getByTestId('coach-category-basics')).toBeTruthy();
    expect(screen.getAllByTestId('coach-card')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Verification, Verify' })).toBeTruthy();
    fireEvent.press(screen.getByTestId('row-verification'));
    expect(mockNavigate).toHaveBeenCalledWith('Verification');
  });

  it('a multi-select saves its list only, and the row shows the new count', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-interests'));
    fireEvent.press(screen.getByRole('button', { name: 'Cinema' }));
    await act(async () => {
      fireEvent.press(openSheet().getByRole('button', { name: 'Save' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ interests: ['hiking', 'yoga', 'wine', 'cinema'] });
    expect(screen.getByRole('button', { name: 'Interests, 4 interests' })).toBeTruthy();
  });

  it('a failed text save keeps the sheet and the draft; the row keeps the old value', async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error('500'));
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-jobTitle'));
    fireEvent.changeText(screen.getByLabelText('Job'), 'Baker');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(screen.getByLabelText('Job').props.value).toBe('Baker');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Job, Chef' })).toBeTruthy();
  });

  it('shows the rows in Dutch', async () => {
    setLocaleForTests('nl');
    await renderEditor();
    expect(screen.getByRole('button', { name: 'Interesses, 3 interesses' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Lengte, 170 cm' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Religie en politiek, Beheren' })).toBeTruthy();
  });
});

describe('Preview tab', () => {
  const openPreview = async () => {
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
    });
  };

  it('loads the own public profile by user id and shows the story under a caption, without a report button', async () => {
    await renderEditor();
    await openPreview();
    expect(mockGetProfile).toHaveBeenCalledWith('u1');
    expect(screen.getByText('This is how others see your profile')).toBeTruthy();
    expect(screen.getByTestId('profile-story')).toBeTruthy();
    expect(screen.queryByTestId('story-overflow')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report or block' })).toBeNull();
    expect(screen.queryByTestId('story-action-bar')).toBeNull();
  });

  it('shows a skeleton while loading', async () => {
    mockGetProfile.mockReturnValue(new Promise(() => undefined));
    await renderEditor();
    await openPreview();
    expect(screen.getByLabelText('Loading your preview')).toBeTruthy();
    expect(screen.queryByTestId('profile-story')).toBeNull();
  });

  it('shows a warm error with Retry, and Retry loads it', async () => {
    mockGetProfile.mockRejectedValueOnce(new Error('offline'));
    await renderEditor();
    await openPreview();
    expect(screen.getByText('We could not load your preview. Please try again.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(mockGetProfile).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('profile-story')).toBeTruthy();
  });

  it('fetches again after a save, and not when nothing changed', async () => {
    await renderEditor();
    await openPreview();
    expect(mockGetProfile).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Edit' }));
    });
    await openPreview();
    expect(mockGetProfile).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Edit' }));
    });
    fireEvent.press(screen.getByTestId('row-jobTitle'));
    fireEvent.changeText(screen.getByLabelText('Job'), 'Baker');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    await openPreview();
    expect(mockGetProfile).toHaveBeenCalledTimes(2);
  });

  it('a failed save does not make the preview stale', async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error('500'));
    await renderEditor();
    await openPreview();
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Edit' }));
    });
    fireEvent.press(screen.getByTestId('row-jobTitle'));
    fireEvent.changeText(screen.getByLabelText('Job'), 'Baker');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    await openPreview();
    expect(mockGetProfile).toHaveBeenCalledTimes(1);
  });
});

describe('Preview and photo removal', () => {
  it('opening Preview inside the Undo window sends the DELETE first, then fetches', async () => {
    await renderEditor();
    fireEvent.press(screen.getByLabelText('remove-first'));
    expect(mockPhotosRemove).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
    });
    expect(mockPhotosRemove).toHaveBeenCalledWith('a');
    expect(mockGetProfile).toHaveBeenCalledTimes(1);
    expect(mockPhotosRemove.mock.invocationCallOrder[0]).toBeLessThan(mockGetProfile.mock.invocationCallOrder[0]);
  });

  it('a slow DELETE does not switch to Preview after a later tap chose Edit', async () => {
    await renderEditor();
    let finishDelete: () => void = () => undefined;
    mockPhotosRemove.mockImplementationOnce(() => new Promise<void>((resolve) => { finishDelete = resolve; }));
    fireEvent.press(screen.getByLabelText('remove-first'));
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Edit' }));
    });
    await act(async () => {
      finishDelete();
    });
    expect(screen.getByRole('tab', { name: 'Edit', selected: true })).toBeTruthy();
    expect(mockGetProfile).not.toHaveBeenCalled();
  });

  it('a removal that commits by its timer makes the next Preview fetch again', async () => {
    jest.useFakeTimers();
    try {
      await renderEditor();
      await act(async () => {
        fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
      });
      await act(async () => {
        fireEvent.press(screen.getByRole('tab', { name: 'Edit' }));
      });
      const before = mockGetProfile.mock.calls.length;
      fireEvent.press(screen.getByLabelText('remove-first'));
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(mockPhotosRemove).toHaveBeenCalledWith('a');
      await act(async () => {
        fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
      });
      expect(mockGetProfile.mock.calls).toHaveLength(before + 1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('a refetch that fails keeps the story on screen and says so in a toast', async () => {
    await renderEditor();
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Edit' }));
    });
    fireEvent.press(screen.getByTestId('row-jobTitle'));
    fireEvent.changeText(screen.getByLabelText('Job'), 'Baker');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    mockToast.show.mockClear();
    mockGetProfile.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
    });
    expect(screen.getByTestId('profile-story')).toBeTruthy();
    expect(mockToast.show).toHaveBeenCalledWith({
      message: 'We could not load your preview. Please try again.',
      tone: 'error',
    });
  });
});

describe('deep link anchors (T-160)', () => {
  it('a focus that arrives before the profile has loaded scrolls once the row exists', async () => {
    let resolveProfile: (p: unknown) => void = () => undefined;
    mockGetMyProfile.mockReturnValue(new Promise((resolve) => (resolveProfile = resolve)));
    render(tree({ mode: 'edit', focus: 'education' }));
    await act(async () => undefined);
    const spy = screen.UNSAFE_getByType(ScrollView).instance.scrollTo as jest.Mock;
    spy.mockClear();
    expect(screen.queryByTestId('row-educationLevel')).toBeNull();
    await act(async () => resolveProfile(profile));
    expect(spy).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent(screen.getByTestId('row-educationLevel-slot'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 500, width: 350, height: 52 } },
      }),
    );
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({ y: 488, animated: false });
  });

  const layout = (testID: string, y: number) =>
    fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y, width: 350, height: 52 } } });
  const scrollSpy = () => screen.UNSAFE_getByType(ScrollView).instance.scrollTo as jest.Mock;
  const flashOf = (rowTestID: string) =>
    within(screen.getByTestId(rowTestID)).getByTestId('highlight-flash', { includeHiddenElements: true }).props.style;
  const opacityOf = (style: unknown) =>
    (Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity)) : (style as object & { opacity?: number })).opacity;


  it('scrolls the anchored row into view once after layout, and flashes it', async () => {
    await renderEditor({ mode: 'edit', focus: 'height' });
    scrollSpy().mockClear();
    await act(async () => layout('row-heightCm-slot', 640));
    expect(scrollSpy()).toHaveBeenCalledTimes(1);
    expect(scrollSpy()).toHaveBeenCalledWith({ y: 628, animated: false });
    expect(opacityOf(flashOf('row-heightCm'))).toBeGreaterThan(0);
    // The same row laid out again at the same place: no second scroll.
    await act(async () => layout('row-heightCm-slot', 640));
    expect(scrollSpy()).toHaveBeenCalledTimes(1);
  });

  it('a new focus param on the mounted editor scrolls again', async () => {
    const view = await renderEditor({ mode: 'edit', focus: 'height' });
    scrollSpy().mockClear();
    await act(async () => layout('row-heightCm-slot', 640));
    await act(async () => layout('row-languages-slot', 300));
    expect(scrollSpy()).toHaveBeenCalledTimes(1);
    view.rerender(tree({ mode: 'edit', focus: 'languages' }));
    await act(async () => undefined);
    expect(scrollSpy()).toHaveBeenCalledTimes(2);
    expect(scrollSpy()).toHaveBeenLastCalledWith({ y: 288, animated: false });
  });

  it('maps lifestyle to Exercise, familyPlans to Wants kids and lookingFor to What I look for', async () => {
    const view = await renderEditor({ mode: 'edit', focus: 'lifestyle' });
    await act(async () => layout('row-exercise-slot', 700));
    expect(scrollSpy()).toHaveBeenLastCalledWith({ y: 688, animated: false });
    await act(async () => layout('row-kidsWants-slot', 900));
    await act(async () => layout('row-lookingFor-slot', 1100));
    view.rerender(tree({ mode: 'edit', focus: 'familyPlans' }));
    await act(async () => undefined);
    expect(scrollSpy()).toHaveBeenLastCalledWith({ y: 888, animated: false });
    view.rerender(tree({ mode: 'edit', focus: 'lookingFor' }));
    await act(async () => undefined);
    expect(scrollSpy()).toHaveBeenLastCalledWith({ y: 1088, animated: false });
  });

  it('every filterable row has its own anchor, so "Add yours first" lands on it (T-214)', async () => {
    const view = await renderEditor({ mode: 'edit', focus: 'starSign' });
    // anchor -> the row that carries it
    const rows = { starSign: 'starSign', kids: 'kidsHas', drinking: 'drinking', smoking: 'smoking', cannabis: 'cannabis', intention: 'intention' } as const;
    const anchors = Object.keys(rows) as Array<keyof typeof rows>;
    const slot = (anchor: keyof typeof rows) => `row-${rows[anchor]}-slot`;
    for (const [index, anchor] of anchors.entries()) await act(async () => layout(slot(anchor), 100 + index * 100));
    for (const [index, anchor] of anchors.entries()) {
      view.rerender(tree({ mode: 'edit', focus: anchor }));
      await act(async () => undefined);
      expect(scrollSpy()).toHaveBeenLastCalledWith({ y: 100 + index * 100 - 12, animated: false });
    }
  });

  it('prompts scroll to the Prompts card and photos to the Photos section', async () => {
    const view = await renderEditor({ mode: 'edit', focus: 'prompts' });
    await act(async () => layout('section-prompts', 1300));
    expect(scrollSpy()).toHaveBeenLastCalledWith({ y: 1288, animated: false });
    await act(async () => layout('section-photos', 24));
    view.rerender(tree({ mode: 'edit', focus: 'photos' }));
    await act(async () => undefined);
    expect(scrollSpy()).toHaveBeenLastCalledWith({ y: 12, animated: false });
  });

  it('does not scroll without a focus', async () => {
    await renderEditor({ mode: 'edit' });
    scrollSpy().mockClear();
    await act(async () => layout('row-heightCm-slot', 640));
    expect(scrollSpy()).not.toHaveBeenCalled();
  });
});

/** The sheet that is open: hidden sheets of other rows stay mounted, so queries are scoped to it. */
const openSheet = () => within(screen.UNSAFE_getAllByType(Modal).filter((m) => m.props.visible)[0]);

describe('profile data v2 (T-206)', () => {
  it('shows the new rows and the What matters to you card', async () => {
    mockGetMyProfile.mockResolvedValue({ ...profile, favoriteInterest: 'yoga', values: ['kindness', 'honesty'] });
    await renderEditor();
    expect(screen.getAllByRole('header').map((h) => h.props.children)).toContain('What matters to you');
    expect(screen.getByRole('button', { name: 'Cannabis, Add' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Favorite interest, Yoga' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Qualities I value, Kindness, Honesty' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Causes I care about, Add' })).toBeTruthy();
  });

  it('cannabis saves only its key', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-cannabis'));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Does not use cannabis' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ cannabis: 'NEVER' });
  });

  it('the favorite interest is picked from the chosen interests only', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-favoriteInterest'));
    expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Hiking', 'Yoga', 'Wine']);
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Wine' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ favoriteInterest: 'wine' });
  });

  it('removing the favorite interest from the interests also clears the favorite', async () => {
    mockGetMyProfile.mockResolvedValue({ ...profile, favoriteInterest: 'wine' });
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-interests'));
    fireEvent.press(openSheet().getByRole('button', { name: /Wine/ }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ interests: ['hiking', 'yoga'], favoriteInterest: null });
  });

  it('values are limited to 3', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('row-values'));
    for (const name of ['Kindness', 'Honesty', 'Humour']) fireEvent.press(openSheet().getByRole('button', { name }));
    expect(openSheet().getByRole('button', { name: 'Ambition' }).props.accessibilityState?.disabled).toBe(true);
    await act(async () => {
      fireEvent.press(openSheet().getByRole('button', { name: 'Save' }));
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ values: ['kindness', 'honesty', 'humour'] });
  });

  it('How we use this opens a plain-language sheet and saves nothing', async () => {
    await renderEditor();
    fireEvent.press(screen.getByTestId('link-how-we-use'));
    expect(screen.getByText('We never use them for ads.')).toBeTruthy();
    expect(screen.getByText('You can remove them at any time.')).toBeTruthy();
    expect(screen.getByText('When you add one, we store a record of your consent.')).toBeTruthy();
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });
});
