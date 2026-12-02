import React from 'react';
import { Alert, BackHandler } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
const mockTrack = jest.fn();
jest.mock('../../../services/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }));

// The progress is saved on the device: an in-memory store stands in for it and survives a remount.
const mockStore = new Map<string, string>();
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: async (key: string) => mockStore.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      mockStore.set(key, value);
    },
    deleteItem: async (key: string) => {
      mockStore.delete(key);
    },
  },
}));

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ refreshUser: jest.fn().mockResolvedValue(undefined), user: { id: 'u1', photoVerified: false } }),
}));

const mockGetMyProfile = jest.fn();
const mockCreateProfile = jest.fn();
const mockUpdateProfile = jest.fn();
const mockGetProfile = jest.fn();
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
    createProfile: (...a: unknown[]) => mockCreateProfile(...a),
    updateProfile: (...a: unknown[]) => mockUpdateProfile(...a),
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    // Offline options: the steps use the bundled lists.
    getOptions: () => Promise.reject(new Error('offline')),
  },
}));
jest.mock('../../../api', () => ({
  profileApi: {
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
  },
}));

const mockGetAllPrompts = jest.fn();
const mockSavePromptAnswer = jest.fn();
jest.mock('../../../api/prompts', () => ({
  promptsApi: {
    getAllPrompts: (...a: unknown[]) => mockGetAllPrompts(...a),
    getMyPrompts: jest.fn(async () => []),
    removePromptAnswer: jest.fn(async () => undefined),
    savePromptAnswer: (...a: unknown[]) => mockSavePromptAnswer(...a),
  },
}));

const mockPhotosList = jest.fn();
jest.mock('../../../api/photos', () => ({
  MAX_PHOTOS: 6,
  photosApi: {
    list: (...a: unknown[]) => mockPhotosList(...a),
    upload: jest.fn(),
    remove: jest.fn(),
    reorder: jest.fn(),
    setPrimary: jest.fn(),
  },
}));
jest.mock('../../../utils/pickImage', () => ({ pickImage: jest.fn() }));

// The real grid needs the UI thread; a stand-in renders the slots.
jest.mock('react-native-sortables', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, View } = require('react-native');
  const Grid = (props: {
    data: { key: string }[];
    renderItem: (info: { item: { key: string }; index: number }) => React.ReactNode;
  }) => (
    <View testID="sortable-grid">
      {props.data.map((item, index) => (
        <View key={item.key}>{props.renderItem({ item, index })}</View>
      ))}
    </View>
  );
  const Touchable = ({ onTap, children, ...rest }: { onTap?: () => void; children: React.ReactNode }) => (
    <Pressable onPress={onTap} {...rest}>
      {children}
    </Pressable>
  );
  const Handle = ({ children }: { children: React.ReactNode }) => <View>{children}</View>;
  return { __esModule: true, default: { Grid, Touchable, Handle } };
});

// The own card is the Discover story component; a stand-in records what it was given.
const mockStoryProps: { current: Record<string, unknown> | null } = { current: null };
jest.mock('../../../features/discover/ProfileStory', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: MockText } = require('react-native');
  return {
    ProfileStory: (props: { profile: { displayName: string } }) => {
      mockStoryProps.current = props as unknown as Record<string, unknown>;
      return <MockText>{`story:${props.profile.displayName}`}</MockText>;
    },
  };
});

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', measurementSystem: 'metric' }],
}));
jest.mock('../../../services/location', () => ({ askForLocation: jest.fn() }));
const mockRequestPushPermission = jest.fn();
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: (...a: unknown[]) => mockRequestPushPermission(...a),
  getPermissionsAsync: jest.fn(async () => ({ status: 'undetermined' })),
  setNotificationHandler: jest.fn(),
}));

const mockInitiateSelfie = jest.fn();
jest.mock('../../../api/verification', () => ({
  verificationApi: { initiateSelfie: (...a: unknown[]) => mockInitiateSelfie(...a), uploadSelfie: jest.fn() },
}));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(),
  CameraType: { front: 'front' },
}));
jest.mock('../../../utils/imageUpload', () => ({ prepareImageForUpload: jest.fn() }));

import { OnboardingFlow } from '../OnboardingFlow';
import { askForLocation } from '../../../services/location';
import { onboardingKeyFor, saveOnboarding } from '../../../features/onboarding/draftStore';
import { EMPTY_DRAFT, type OnboardingDraft, type StepKey } from '../../../features/onboarding/model';
import { setLocaleForTests } from '../../../i18n';

const reset = jest.fn();
type FlowProps = React.ComponentProps<typeof OnboardingFlow>;
const props = { navigation: { reset }, route: { key: 'Onboarding', name: 'Onboarding' } } as unknown as FlowProps;

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const flush = () => act(async () => undefined);
const photoRecords = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `ph${i}`,
    url: `https://cdn/ph${i}.jpg`,
    isPrimary: i === 0,
    isLive: true,
    order: i,
    createdAt: '2026-01-01T00:00:00Z',
  }));

const CATALOGUE = {
  total: 6,
  categories: [
    {
      category: 'LIGHT_FUN',
      label: 'Light and fun',
      emoji: '',
      prompts: [
        { id: 'q1', text: 'A perfect Sunday is', category: 'LIGHT_FUN', sortOrder: 1, isActive: true },
        { id: 'q2', text: 'My most useless talent', category: 'LIGHT_FUN', sortOrder: 2, isActive: true },
      ],
    },
    {
      category: 'INTENTIONS',
      label: 'Intentions',
      emoji: '',
      prompts: [
        { id: 'q3', text: 'What I am looking for', category: 'INTENTIONS', sortOrder: 1, isActive: true },
        { id: 'q4', text: 'Together we could', category: 'INTENTIONS', sortOrder: 2, isActive: true },
      ],
    },
  ],
};

const COMPLETE: OnboardingDraft = {
  displayName: 'Alex',
  birthDay: '12',
  birthMonth: '5',
  birthYear: '1992',
  gender: 'woman',
  datingMode: 'LONG_TERM',
  photoCount: 3,
  prompts: [
    { promptId: 'q1', text: 'A perfect Sunday is', answer: 'Slow mornings and long walks' },
    { promptId: 'q3', text: 'What I am looking for', answer: 'Someone kind who laughs a lot' },
    { promptId: 'q4', text: 'Together we could', answer: 'Cook something new each week' },
  ],
  heightCm: 172,
  homeCity: 'Utrecht',
  kidsWants: 'OPEN',
};

const seed = async (step: StepKey, draft: OnboardingDraft = COMPLETE) => saveOnboarding('u1', { step, draft });
const savedStep = () => JSON.parse(mockStore.get(onboardingKeyFor('u1')) ?? 'null')?.step;

const renderFlow = async () => {
  const view = render(<OnboardingFlow {...props} />);
  await flush();
  await flush();
  return view;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  setLocaleForTests('en');
  mockStoryProps.current = null;
  mockGetMyProfile.mockRejectedValue({ response: { status: 404 } });
  mockCreateProfile.mockResolvedValue({ id: 'p1' });
  mockUpdateProfile.mockResolvedValue({});
  mockGetAllPrompts.mockResolvedValue(CATALOGUE);
  mockSavePromptAnswer.mockResolvedValue({});
  mockPhotosList.mockResolvedValue(photoRecords(3));
  mockGetProfile.mockResolvedValue({
    id: 'u1',
    displayName: 'Alex',
    age: 33,
    gender: 'woman',
    bio: null,
    datingMode: 'LONG_TERM',
    photos: [{ url: 'https://cdn/ph0.jpg', isPrimary: true, order: 0 }],
    prompts: [],
    karmaScore: 0,
    badges: [],
  });
});
afterEach(() => setLocaleForTests(null));

describe('OnboardingFlow: order and required gating', () => {
  it('walks the nine questions in order, saves along the way and ends on the own card', async () => {
    await renderFlow();

    // 1. About you
    expect(screen.getByText("What's your name and birthday?")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState?.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
    fireEvent.changeText(screen.getByLabelText('Day of birth'), '12');
    fireEvent.changeText(screen.getByLabelText('Month of birth'), '5');
    fireEvent.changeText(screen.getByLabelText('Year of birth'), '1992');
    press('Continue');

    // 2. Gender, 3. Intention
    expect(screen.getByText('How do you identify?')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Woman' }));
    press('Continue');
    expect(screen.getByText('What brings you to BeSync?')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: /^Long-term relationship/ }));
    press('Continue');
    await flush();

    // 4. Photos: the profile is created from the first answers when Continue is pressed.
    expect(screen.getByText('Which photos show the real you?')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState?.disabled).toBeFalsy());
    await act(async () => {
      press('Continue');
    });
    expect(mockCreateProfile).toHaveBeenCalledWith({
      displayName: 'Alex',
      dateOfBirth: '1992-05-12',
      gender: 'woman',
      datingMode: 'LONG_TERM',
    });

    // 5. Prompts
    expect(screen.getByText('What should people know about you?')).toBeTruthy();
    const slots: [string, string][] = [
      ['A perfect Sunday is', 'Slow mornings and long walks'],
      ['What I am looking for', 'Someone kind who laughs a lot'],
      ['Together we could', 'Cook something new each week'],
    ];
    for (const [index, [question, text]] of slots.entries()) {
      if (index > 0) fireEvent.press(screen.getByRole('button', { name: `Edit question ${index + 1}` }));
      fireEvent.press(await screen.findByRole('radio', { name: question }));
      fireEvent.changeText(screen.getByLabelText('Your answer'), text);
    }
    await act(async () => {
      press('Continue');
    });
    expect(mockSavePromptAnswer.mock.calls.map(([body]) => body)).toEqual([
      { promptId: 'q1', answer: 'Slow mornings and long walks', order: 0 },
      { promptId: 'q3', answer: 'Someone kind who laughs a lot', order: 1 },
      { promptId: 'q4', answer: 'Cook something new each week', order: 2 },
    ]);

    // 6. Height (the shown value is the saved one), 7. City and family plans
    expect(screen.getByText('How tall are you?')).toBeTruthy();
    expect(screen.getByText(/Your height: 170/)).toBeTruthy();
    await act(async () => {
      press('Continue');
    });
    expect(mockUpdateProfile).toHaveBeenLastCalledWith({ heightCm: 170 });

    expect(screen.getByText('Where do you call home?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState?.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText('Search for a city'), 'Utrecht');
    fireEvent.press(screen.getByRole('button', { name: 'Open to kids' }));
    await act(async () => {
      press('Continue');
    });
    expect(mockUpdateProfile).toHaveBeenLastCalledWith({ heightCm: 170, homeCity: 'Utrecht', kidsWants: 'OPEN' });

    // 8. Location (skippable), 9. Selfie (skippable)
    expect(screen.getByText('Want to meet people near you?')).toBeTruthy();
    press('Not now');
    expect(screen.getByText('Want a verified badge?')).toBeTruthy();
    press('Verify later');
    expect(mockInitiateSelfie).not.toHaveBeenCalled();

    // The own card, then Discover.
    await screen.findByText('story:Alex');
    expect(screen.getByText('Here is how you look to others')).toBeTruthy();
    // Permission asks are never part of onboarding except the location step the person chose to skip.
    expect(mockRequestPushPermission).not.toHaveBeenCalled();
    expect(askForLocation).not.toHaveBeenCalled();

    await act(async () => {
      press('Looks good');
    });
    expect(mockTrack).toHaveBeenCalledWith('onboarding_completed');
    expect(reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'Main' }] });
    expect(mockStore.has(onboardingKeyFor('u1'))).toBe(false);
  });

  it('keeps Continue off until each required answer is there', async () => {
    await renderFlow();
    const continueButton = () => screen.getByRole('button', { name: 'Continue' });
    expect(continueButton().props.accessibilityState?.disabled).toBe(true);

    fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
    fireEvent.changeText(screen.getByLabelText('Day of birth'), '12');
    fireEvent.changeText(screen.getByLabelText('Month of birth'), '5');
    expect(continueButton().props.accessibilityState?.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText('Year of birth'), '1992');
    expect(continueButton().props.accessibilityState?.disabled).toBeFalsy();
    press('Continue');

    expect(continueButton().props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(screen.getByRole('radio', { name: 'Man' }));
    expect(continueButton().props.accessibilityState?.disabled).toBeFalsy();
    press('Continue');

    expect(continueButton().props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(screen.getByRole('radio', { name: /^Fun, casual dates/ }));
    expect(continueButton().props.accessibilityState?.disabled).toBeFalsy();
  });

  it('refuses someone under 18 with a message and does not move on', async () => {
    await renderFlow();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Kid');
    fireEvent.changeText(screen.getByLabelText('Day of birth'), '1');
    fireEvent.changeText(screen.getByLabelText('Month of birth'), '1');
    fireEvent.changeText(screen.getByLabelText('Year of birth'), String(new Date().getFullYear() - 15));
    press('Continue');
    expect(screen.getByText('You must be 18 or older to use BeSync.')).toBeTruthy();
    expect(screen.getByText("What's your name and birthday?")).toBeTruthy();
  });

  it('offers the three prompts only once all are answered with at least 5 characters', async () => {
    await seed('prompts', { ...COMPLETE, prompts: [null, null, null] });
    await renderFlow();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(await screen.findByRole('radio', { name: 'A perfect Sunday is' }));
    fireEvent.changeText(screen.getByLabelText('Your answer'), 'abc');
    expect(screen.getByText('Write at least 5 characters.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState?.disabled).toBe(true);
  });
});

describe('OnboardingFlow: segmented progress', () => {
  it('names the section and fills the bar by section', async () => {
    await seed('photos');
    await renderFlow();
    expect(screen.getByRole('progressbar', { name: 'Photos. Question 4 of 9' })).toBeTruthy();
    expect(screen.getByTestId('progress-about')).toBeTruthy();
    expect(screen.getByTestId('progress-verify')).toBeTruthy();
    // About you is done (3 of 3), Photos is current (1 of 1), the rest has not started.
    const fill = (section: string) => screen.getByTestId(`progress-${section}`).children[0] as unknown as { props: { style: { width: string } } };
    expect(fill('about').props.style.width).toBe('100%');
    expect(fill('photos').props.style.width).toBe('100%');
    expect(fill('prompts').props.style.width).toBe('0%');
  });
});

describe('OnboardingFlow: back keeps input', () => {
  it('shows the earlier answers again after going back, even with a half-typed field', async () => {
    await renderFlow();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
    fireEvent.changeText(screen.getByLabelText('Day of birth'), '12');
    fireEvent.changeText(screen.getByLabelText('Month of birth'), '5');
    fireEvent.changeText(screen.getByLabelText('Year of birth'), '1992');
    press('Continue');
    fireEvent.press(screen.getByRole('radio', { name: 'Non-binary' }));

    fireEvent.press(screen.getByTestId('onboarding-back'));
    expect(screen.getByLabelText('Display name').props.value).toBe('Alex');
    expect(screen.getByLabelText('Day of birth').props.value).toBe('12');
    expect(screen.getByLabelText('Month of birth').props.value).toBe('5');
    expect(screen.getByLabelText('Year of birth').props.value).toBe('1992');
  });

  it('keeps the gender pick after going forward and back', async () => {
    await renderFlow();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
    fireEvent.changeText(screen.getByLabelText('Day of birth'), '12');
    fireEvent.changeText(screen.getByLabelText('Month of birth'), '5');
    fireEvent.changeText(screen.getByLabelText('Year of birth'), '1992');
    press('Continue');
    fireEvent.press(screen.getByRole('radio', { name: 'Non-binary' }));
    press('Continue');
    fireEvent.press(screen.getByTestId('onboarding-back'));
    expect(screen.getByRole('radio', { name: 'Non-binary' }).props.accessibilityState.selected).toBe(true);
  });

  it('the Android back button steps back inside the flow, and on the first question leaves it to the system', async () => {
    const handlers: (() => boolean)[] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_: string, cb: () => boolean) => {
      handlers.push(cb);
      return { remove: jest.fn() };
    }) as never);
    await seed('gender');
    await renderFlow();
    expect(screen.getByText('How do you identify?')).toBeTruthy();
    const handle = handlers[handlers.length - 1]!;
    let handled = false;
    act(() => {
      handled = handle();
    });
    expect(handled).toBe(true);
    expect(screen.getByText("What's your name and birthday?")).toBeTruthy();
    const onFirst = handlers[handlers.length - 1]!;
    act(() => {
      expect(onFirst()).toBe(false);
    });
    expect(screen.getByText("What's your name and birthday?")).toBeTruthy();
    expect(reset).not.toHaveBeenCalled();
  });
});

describe('OnboardingFlow: progress survives an app kill', () => {
  it('saves the step and the draft per account while the person moves', async () => {
    await renderFlow();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
    fireEvent.changeText(screen.getByLabelText('Day of birth'), '12');
    fireEvent.changeText(screen.getByLabelText('Month of birth'), '5');
    fireEvent.changeText(screen.getByLabelText('Year of birth'), '1992');
    press('Continue');
    await flush();
    const saved = JSON.parse(mockStore.get(onboardingKeyFor('u1'))!);
    expect(saved.step).toBe('gender');
    expect(saved.draft).toMatchObject({ displayName: 'Alex', birthDay: '12', birthMonth: '5', birthYear: '1992' });
    expect(mockStore.has(onboardingKeyFor('someone-else'))).toBe(false);
  });

  it('resumes on the saved step with the answers when the app is opened again', async () => {
    const first = await renderFlow();
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
    fireEvent.changeText(screen.getByLabelText('Day of birth'), '12');
    fireEvent.changeText(screen.getByLabelText('Month of birth'), '5');
    fireEvent.changeText(screen.getByLabelText('Year of birth'), '1992');
    press('Continue');
    fireEvent.press(screen.getByRole('radio', { name: 'Woman' }));
    await flush();
    first.unmount(); // the app is killed

    await renderFlow();
    expect(screen.getByText('How do you identify?')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Woman' }).props.accessibilityState.selected).toBe(true);
    fireEvent.press(screen.getByTestId('onboarding-back'));
    expect(screen.getByLabelText('Display name').props.value).toBe('Alex');
  });

  it('never resumes past a required step that is still open', async () => {
    await seed('selfie', { ...COMPLETE, prompts: [null, null, null] });
    await renderFlow();
    expect(screen.getByText('What should people know about you?')).toBeTruthy();
  });

  it('pins "Take selfie" as the main action of the selfie step and opens the front camera from it', async () => {
    const picker = jest.requireMock('expo-image-picker') as { launchCameraAsync: jest.Mock };
    picker.launchCameraAsync.mockResolvedValueOnce({ canceled: true, assets: [] });
    await seed('selfie', COMPLETE);
    await renderFlow();
    expect(screen.getByText('Want a verified badge?')).toBeTruthy();
    await act(async () => {
      press('Take selfie');
    });
    expect(picker.launchCameraAsync).toHaveBeenCalledWith(expect.objectContaining({ cameraType: 'front' }));
    // A cancelled shot keeps the person on the step, with no upload.
    expect(mockInitiateSelfie).not.toHaveBeenCalled();
    expect(screen.getByText('Want a verified badge?')).toBeTruthy();
  });

  it('shows a calm loading state until the saved progress is read, not the first question', async () => {
    await seed('height');
    const view = render(<OnboardingFlow {...props} />);
    expect(screen.queryByText("What's your name and birthday?")).toBeNull();
    expect(screen.getByLabelText('Getting your setup ready')).toBeTruthy();
    await flush();
    await flush();
    expect(screen.getByText('How tall are you?')).toBeTruthy();
    view.unmount();
  });

  it('removes the saved progress when the person finishes, so setup does not reopen', async () => {
    await seed('preview');
    await renderFlow();
    await screen.findByText('story:Alex');
    expect(savedStep()).toBe('preview');
    await act(async () => {
      press('Looks good');
    });
    expect(mockStore.has(onboardingKeyFor('u1'))).toBe(false);
  });
});

describe('OnboardingFlow: photos', () => {
  it('shows the editor photo grid, and asks for 3 photos before Continue works', async () => {
    mockPhotosList.mockResolvedValue(photoRecords(2));
    await seed('photos', { ...COMPLETE, photoCount: 0 });
    await renderFlow();
    expect(screen.getByTestId('sortable-grid')).toBeTruthy();
    expect(screen.getByTestId('photo-tile-0')).toBeTruthy();
    expect(screen.getByTestId('photo-tile-1')).toBeTruthy();
    expect(screen.getByText('Add 1 more photo to continue.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState?.disabled).toBe(true);
  });

  it('opens Continue at three photos', async () => {
    await seed('photos', { ...COMPLETE, photoCount: 0 });
    await renderFlow();
    expect(screen.getByTestId('photo-tile-2')).toBeTruthy();
    expect(screen.queryByText(/more photo/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState?.disabled).toBeFalsy();
  });
});

describe('OnboardingFlow: location', () => {
  it('says what the location is for before the system prompt, and only asks when the person agrees', async () => {
    await seed('location');
    await renderFlow();
    expect(screen.getByText('Want to meet people near you?')).toBeTruthy();
    expect(
      screen.getByText(
        'BeSync uses your location to show people close to you. Others only see a distance, never where you are.',
      ),
    ).toBeTruthy();
    expect(askForLocation).not.toHaveBeenCalled();

    (askForLocation as jest.Mock).mockResolvedValue({ status: 'granted', latitude: 52.09, longitude: 5.12 });
    await act(async () => {
      press('Use my location');
    });
    expect(askForLocation).toHaveBeenCalledTimes(1);
    expect(mockUpdateProfile).toHaveBeenCalledWith({ latitude: 52.09, longitude: 5.12 });
    expect(screen.getByText('Want a verified badge?')).toBeTruthy();
  });

  it('is skippable, and a refusal falls back to the city without blocking', async () => {
    (askForLocation as jest.Mock).mockResolvedValue({ status: 'denied' });
    await seed('location');
    await renderFlow();
    await act(async () => {
      press('Use my location');
    });
    expect(screen.getByText(/We'll use your city instead/)).toBeTruthy();
    expect(mockUpdateProfile).not.toHaveBeenCalled();
    press('Continue');
    expect(screen.getByText('Want a verified badge?')).toBeTruthy();
  });

  it('speaks Dutch with the same order of benefit first', async () => {
    setLocaleForTests('nl');
    await seed('location');
    await renderFlow();
    expect(screen.getByText('Mensen bij jou in de buurt ontmoeten?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mijn locatie gebruiken' })).toBeTruthy();
    expect(askForLocation).not.toHaveBeenCalled();
  });
});

describe('OnboardingFlow: notifications are deferred', () => {
  it('never asks for push permission in onboarding, from the first question to the own card', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    for (const step of ['about', 'height', 'location', 'selfie', 'preview'] as StepKey[]) {
      await seed(step, step === 'about' ? EMPTY_DRAFT : COMPLETE);
      const view = await renderFlow();
      view.unmount();
    }
    expect(mockRequestPushPermission).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

describe('OnboardingFlow: own card before Discover', () => {
  it('shows the Discover story in preview mode: no like targets, no actions, no report or block', async () => {
    await seed('preview');
    await renderFlow();
    await screen.findByText('story:Alex');
    expect(mockGetProfile).toHaveBeenCalledWith('u1');
    const given = Object.keys(mockStoryProps.current ?? {}).sort();
    expect(given).toEqual(['profile', 'reasons']);
    expect(screen.getByRole('button', { name: 'Looks good' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit my profile' })).toBeTruthy();
  });

  it('Looks good opens Discover', async () => {
    await seed('preview');
    await renderFlow();
    await act(async () => {
      press('Looks good');
    });
    expect(reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'Main' }] });
  });

  it('Edit opens the profile editor on top of Discover', async () => {
    await seed('preview');
    await renderFlow();
    await act(async () => {
      press('Edit my profile');
    });
    expect(reset).toHaveBeenCalledWith({
      index: 1,
      routes: [{ name: 'Main' }, { name: 'EditProfile', params: { mode: 'edit' } }],
    });
  });

  it('says so when the card cannot load, and still lets the person continue', async () => {
    mockGetProfile.mockRejectedValue(new Error('offline'));
    await seed('preview');
    await renderFlow();
    expect(await screen.findByText("We couldn't load your card. You can still continue.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Looks good' })).toBeTruthy();
  });
});

describe('OnboardingFlow: failures never lose the answers', () => {
  it('stays on prompts with a toast-free retry when saving fails, then moves on', async () => {
    mockSavePromptAnswer.mockRejectedValueOnce(new Error('offline'));
    await seed('prompts');
    await renderFlow();
    await act(async () => {
      press('Continue');
    });
    expect(screen.getByText('What should people know about you?')).toBeTruthy();
    await act(async () => {
      press('Continue');
    });
    expect(screen.getByText('How tall are you?')).toBeTruthy();
  });
});

// The step order is also guarded by a name check, so a renamed route key fails loudly.
describe('OnboardingFlow: storage key', () => {
  it('uses one key per account', () => {
    expect(onboardingKeyFor('u1')).toBe('besync.onboarding.v1.u1');
  });
});
