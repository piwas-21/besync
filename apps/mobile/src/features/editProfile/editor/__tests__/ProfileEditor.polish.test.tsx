import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, lightColors } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';
import { DETAIL_SPECS } from '../../fields/detailFields';

jest.mock('../../../../utils/pickImage', () => ({ pickImage: jest.fn(async () => null) }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ measurementSystem: 'metric' }] }));
const mockGetMyProfile = jest.fn();
const mockGetProfile = jest.fn();
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: mockNavigate, addListener: () => () => undefined }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../../../../api', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    updateProfile: jest.fn().mockResolvedValue({}),
  },
}));
jest.mock('../../../../api/photos', () => ({ MAX_PHOTOS: 6, photosApi: { list: jest.fn().mockResolvedValue([]) } }));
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
  useToast: () => ({ show: jest.fn() }),
}));
jest.mock('../../../photos/grid/PhotoGrid', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MockText } = require('react-native');
  return { PhotoGrid: () => <MockText>photo-grid</MockText> };
});

import { BioCard, bioNeedsMore } from '../BioCard';
import { ProfileEditor } from '../ProfileEditor';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const profile = {
  id: 'p1',
  displayName: 'Sam',
  gender: 'woman',
  bio: 'Hello there',
  datingMode: 'LONG_TERM',
  prompts: [],
  heightCm: 170,
  jobTitle: 'Chef',
  kidsHas: 'NONE',
  kidsWants: 'WANTS',
};

const renderEditor = async () => {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <ProfileEditor />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
};

const flat = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(typeof node.props.style === 'function' ? node.props.style({ pressed: false }) : node.props.style) ?? {};

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockGetMyProfile.mockResolvedValue(profile);
  mockGetProfile.mockReturnValue(new Promise(() => undefined));
});
afterEach(() => setLocaleForTests(null));

/** Every row of the editor and the literal attribute icon it leads with (design/icons.ts keys). */
const ROW_ICONS: ReadonlyArray<readonly [string, string]> = [
  ['row-name', 'profile'],
  ['row-gender', 'gender'],
  ['row-interests', 'interests'],
  ['row-favoriteInterest', 'star'],
  ['row-languages', 'languages'],
  ['row-starSign', 'starSign'],
  ['row-heightCm', 'height'],
  ['row-jobTitle', 'work'],
  ['row-educationLevel', 'education'],
  ['row-homeCity', 'location'],
  ['row-exercise', 'exercise'],
  ['row-drinking', 'drinking'],
  ['row-smoking', 'smoking'],
  ['row-cannabis', 'cannabis'],
  ['row-kidsHas', 'kids'],
  ['row-kidsWants', 'familyPlans'],
  ['row-intention', 'intention'],
  ['row-lookingFor', 'lookingFor'],
  ['row-values', 'values'],
  ['row-causes', 'causes'],
  ['row-written-prompts', 'chat'],
  ['row-voice-prompt', 'microphone'],
  ['row-verification', 'verified'],
  ['row-private', 'lock'],
];

describe('T-224 icons and row layout', () => {
  it.each(ROW_ICONS)('%s leads with the %s icon and ends with a chevron', async (testID, icon) => {
    await renderEditor();
    const row = screen.getByTestId(testID);
    expect(within(row).getByTestId(`icon-${icon}`, { includeHiddenElements: true })).toBeTruthy();
    expect(within(row).getByTestId('icon-chevronRight', { includeHiddenElements: true })).toBeTruthy();
  });

  it('every detail field of the editor has an icon key that exists', () => {
    for (const spec of Object.values(DETAIL_SPECS)) expect(spec.icon).toBeTruthy();
  });

  it('rows are at least 56pt tall with 16pt side padding', async () => {
    await renderEditor();
    for (const [testID] of ROW_ICONS) {
      const style = flat(screen.getByTestId(testID));
      expect(style.minHeight).toBeGreaterThanOrEqual(56);
      expect(style.paddingHorizontal).toBe(16);
      expect(style.alignItems).toBe('center');
    }
  });

  it('a set value is primary text colour, an empty value is muted, and neither is bold', async () => {
    await renderEditor();
    const set = flat(screen.getByText('Chef'));
    expect(set.color).toBe(lightColors.text);
    expect(set.fontWeight === undefined || Number(set.fontWeight) < 600 || set.fontWeight === 'normal').toBe(true);
    const row = screen.getByTestId('row-starSign');
    const empty = flat(within(row).getByText('Add'));
    expect(empty.color).toBe(lightColors.textMuted);
  });
});

describe('T-224 section headers', () => {
  it('every section header and title sits on the card edge in one type style, 8pt above its card', async () => {
    await renderEditor();
    const titles = ['Your profile', 'Bio', 'About you', 'Vitals', 'Looking for', 'What matters to you', 'Prompts', 'Verification', 'Private details'];
    const styles = titles.map((title) => flat(screen.getByRole('header', { name: title })));
    for (const style of styles) {
      expect(style.marginLeft).toBeUndefined();
      expect(style.marginBottom).toBe(8);
      expect(style.fontSize).toBe(17);
    }
    // The photos title uses the same size on the same edge.
    const photos = flat(screen.getByText('Photos · 0 of 6'));
    expect(photos.marginLeft).toBeUndefined();
    expect(photos.fontSize).toBe(17);
  });

  it('puts 24pt above every section', async () => {
    await renderEditor();
    for (const id of ['section-bio', 'section-aboutYou', 'section-vitals', 'section-matters', 'section-prompts']) {
      expect(flat(screen.getByTestId(id)).marginTop).toBe(24);
    }
  });
});

describe('T-224 bio card', () => {
  it('shows the bio in its own card under a Bio header, outside the row list', async () => {
    await renderEditor();
    expect(screen.getByRole('header', { name: 'Bio' })).toBeTruthy();
    expect(screen.queryByTestId('row-bio-slot')).toBeNull();
    expect(screen.getByTestId('bio-text').props.numberOfLines).toBe(4);
    expect(screen.getByText('Hello there')).toBeTruthy();
    expect(screen.queryByTestId('bio-more')).toBeNull();
    expect(screen.getByTestId('row-bio').props.accessibilityLabel).toBe('Bio, Hello there');
  });

  it('shows "more" when the text is longer than four lines', async () => {
    mockGetMyProfile.mockResolvedValue({ ...profile, bio: 'One\nTwo\nThree\nFour\nFive' });
    await renderEditor();
    expect(screen.getByTestId('bio-more')).toBeTruthy();
    expect(screen.getByText('more')).toBeTruthy();
  });

  it('an empty bio shows a warm placeholder with an icon and still opens the editor', async () => {
    mockGetMyProfile.mockResolvedValue({ ...profile, bio: '' });
    await renderEditor();
    const card = screen.getByTestId('row-bio');
    expect(within(card).getByText('Share a few warm lines about yourself')).toBeTruthy();
    expect(within(card).getByTestId('icon-edit', { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(card);
    expect(screen.getByLabelText('Bio')).toBeTruthy();
  });

  it('says "meer" in Dutch', async () => {
    setLocaleForTests('nl');
    mockGetMyProfile.mockResolvedValue({ ...profile, bio: 'Een\nTwee\nDrie\nVier\nVijf' });
    await renderEditor();
    expect(screen.getByText('meer')).toBeTruthy();
  });

  it('bioNeedsMore counts line breaks and long lines', () => {
    expect(bioNeedsMore('short')).toBe(false);
    expect(bioNeedsMore('a\nb\nc\nd')).toBe(false);
    expect(bioNeedsMore('a\nb\nc\nd\ne')).toBe(true);
    expect(bioNeedsMore('x'.repeat(200))).toBe(true);
  });

  it('BioCard renders on its own and calls onPress', () => {
    const onPress = jest.fn();
    render(
      <ThemeProvider scheme="light">
        <BioCard bio="Hi" onPress={onPress} />
      </ThemeProvider>,
    );
    fireEvent.press(screen.getByTestId('row-bio'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('T-224 kids grouping and Looking for labels', () => {
  it('groups Has kids and Wants kids under one Kids sub-header, after the lifestyle rows', async () => {
    await renderEditor();
    const order = screen.getAllByTestId(/^(row-|group-)(?!.*-slot$)/).map((n) => n.props.testID as string);
    expect(order.indexOf('group-kids')).toBe(order.indexOf('row-kidsHas') - 1);
    expect(order.indexOf('row-kidsWants')).toBe(order.indexOf('row-kidsHas') + 1);
    expect(order.indexOf('group-kids')).toBeGreaterThan(order.indexOf('row-cannabis'));
    expect(within(screen.getByTestId('group-kids')).getByText('Kids')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Has kids, No kids' })).toBeTruthy();
  });

  it('renames the Looking for rows in English and Dutch, keeping the keys', async () => {
    await renderEditor();
    expect(screen.getByTestId('row-intention').props.accessibilityLabel).toBe('Relationship goal, Long-term relationship');
    expect(screen.getByTestId('row-lookingFor').props.accessibilityLabel).toBe("Qualities I'm looking for, Add");
    expect(screen.queryByText('Intention')).toBeNull();
    expect(screen.queryByText('What I look for')).toBeNull();
  });

  it('uses Relatiedoel and Eigenschappen die ik zoek in Dutch', async () => {
    setLocaleForTests('nl');
    await renderEditor();
    expect(screen.getByTestId('row-intention').props.accessibilityLabel).toMatch(/^Relatiedoel, /);
    expect(screen.getByTestId('row-lookingFor').props.accessibilityLabel).toMatch(/^Eigenschappen die ik zoek, /);
  });
});

describe('T-224 header and tabs', () => {
  it('uses the shared SegmentedControl for Edit and Preview, with no custom pill', async () => {
    await renderEditor();
    expect(screen.getByTestId('editor-tabs')).toBeTruthy();
    expect(screen.getByTestId('editor-tabs-thumb')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Edit' }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it('centres the close circle and the title on one 44pt axis', async () => {
    await renderEditor();
    const close = flat(screen.getByRole('button', { name: 'Close' }));
    expect(close.height).toBe(44);
    expect(close.width).toBe(44);
    const wrapper = flat(screen.getByTestId('editor-title-axis'));
    expect(wrapper).toMatchObject({ position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' });
  });
});
