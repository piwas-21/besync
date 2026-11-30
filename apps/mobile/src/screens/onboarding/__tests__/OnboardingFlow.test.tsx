import React from 'react';
import { Animated, BackHandler } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

const mockRefreshUser = jest.fn();
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ refreshUser: mockRefreshUser, user: { id: 'u1' } }),
}));

const mockGetMyProfile = jest.fn();
const mockCreateProfile = jest.fn();
const mockUpdateProfile = jest.fn();
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
    createProfile: (...a: unknown[]) => mockCreateProfile(...a),
    updateProfile: (...a: unknown[]) => mockUpdateProfile(...a),
    // Offline options: the steps use the bundled lists.
    getOptions: () => Promise.reject(new Error('offline')),
  },
}));
// The photo grid has its own tests; here the step only needs "one photo is uploaded".
jest.mock('../../../hooks/usePhotoManager', () => ({
  usePhotoManager: () => ({ photos: [{ id: 'ph1', url: 'https://cdn/ph1.jpg' }], isBusy: false }),
}));
jest.mock('../../../components/PhotoManager', () => ({ PhotoManager: () => null }));

const mockInitiateSelfie = jest.fn();
const mockUploadSelfie = jest.fn();
jest.mock('../../../api/verification', () => ({
  verificationApi: {
    initiateSelfie: (...a: unknown[]) => mockInitiateSelfie(...a),
    uploadSelfie: (...a: unknown[]) => mockUploadSelfie(...a),
  },
}));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file://selfie.jpg' }] })),
  CameraType: { front: 'front' },
}));
jest.mock('../../../utils/imageUpload', () => ({
  prepareImageForUpload: jest.fn(async () => 'file://selfie-small.jpg'),
}));

import { OnboardingFlow } from '../OnboardingFlow';
import { resetDetailsQueueForTests } from '../../../features/profileDetails/edit/detailsQueue';
import { setDetailsQueueOwner } from '../../../features/profileDetails/edit/detailsQueueOwner';
import { ThemeContext } from '../../../design/ThemeContext';
import { createTheme } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { track } from '../../../services/analytics';

const reset = jest.fn();
type FlowProps = React.ComponentProps<typeof OnboardingFlow>;
const props = { navigation: { reset }, route: { key: 'Onboarding', name: 'Onboarding' } } as unknown as FlowProps;

const BACK = 'Back';
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

/** Answers the required questions up to (and including) the photo step. `details` runs on the three optional detail steps (default: skip them all). */
async function answerUpToSelfie(details: () => void = skipDetailSteps) {
  fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
  press('Continue');
  fireEvent.changeText(screen.getByLabelText('Day of birth'), '12');
  fireEvent.changeText(screen.getByLabelText('Month of birth'), '5');
  fireEvent.changeText(screen.getByLabelText('Year of birth'), '1992');
  press('Continue');
  fireEvent.press(screen.getByRole('radio', { name: 'Woman' }));
  press('Continue');
  fireEvent.press(screen.getByRole('radio', { name: /^Long-term relationship/ }));
  press('Continue');
  expect(screen.getByText('Tell us about you')).toBeTruthy();
  press('Skip for now');
  details();
  expect(screen.getByText('Add a photo')).toBeTruthy();
  press('Continue');
  await screen.findByText('Show it is really you');
}

function skipDetailSteps() {
  expect(screen.getByText('What are you into?')).toBeTruthy();
  press('Skip for now');
  expect(screen.getByText(/Honest answers save everyone time/)).toBeTruthy();
  press('Skip for now');
  expect(screen.getByText('Which languages do you speak?')).toBeTruthy();
  press('Skip for now');
}

function answerDetailSteps() {
  fireEvent.press(screen.getByRole('button', { name: 'Hiking' }));
  fireEvent.press(screen.getByRole('button', { name: 'Cooking' }));
  press('Continue');
  fireEvent.press(screen.getByRole('button', { name: 'Open to kids' }));
  press('Continue');
  press('Continue without languages');
}

describe('OnboardingFlow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDetailsQueueForTests();
    setDetailsQueueOwner('u1');
    setLocaleForTests('en');
    mockGetMyProfile.mockRejectedValue({ response: { status: 404 } });
    mockCreateProfile.mockResolvedValue({ id: 'p1' });
    mockRefreshUser.mockResolvedValue(undefined);
    mockInitiateSelfie.mockResolvedValue({ id: 'req-1' });
    mockUploadSelfie.mockResolvedValue({ id: 'req-1', status: 'APPROVED', verified: true });
  });
  afterEach(() => setLocaleForTests(null));

  it('walks every step; "Verify later" reaches the end with no verification call', async () => {
    render(<OnboardingFlow {...props} />);
    expect(screen.getByLabelText('Step 1 of 10')).toBeTruthy();
    await answerUpToSelfie();
    expect(mockCreateProfile).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: 'Alex', dateOfBirth: '1992-05-12', gender: 'woman', datingMode: 'LONG_TERM' }),
    );

    press('Verify later');
    expect(screen.getByText('Welcome to BeSync')).toBeTruthy();
    expect(screen.getByText('Good to have you, Alex.')).toBeTruthy();
    expect(mockInitiateSelfie).not.toHaveBeenCalled();
    expect(mockUploadSelfie).not.toHaveBeenCalled();
    expect(mockRefreshUser).not.toHaveBeenCalled();

    press('Explore BeSync');
    expect(track).toHaveBeenCalledWith('onboarding_completed');
    expect(reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'Main' }] });
  });

  it('a selfie runs initiate, then upload, then refreshUser, and moves on', async () => {
    const order: string[] = [];
    mockInitiateSelfie.mockImplementation(async () => {
      order.push('initiate');
      return { id: 'req-1' };
    });
    mockUploadSelfie.mockImplementation(async (id: string) => {
      order.push(`upload:${id}`);
      return { id, status: 'APPROVED', verified: true };
    });
    mockRefreshUser.mockImplementation(async () => {
      order.push('refreshUser');
    });
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie();

    press('Take selfie');
    await screen.findByText('Welcome to BeSync');
    expect(order).toEqual(['initiate', 'upload:req-1', 'refreshUser']);
    expect(track).toHaveBeenCalledWith('verification_submitted', { method: 'selfie' });
  });

  it('a failed user refresh after the selfie never blocks onboarding', async () => {
    mockRefreshUser.mockRejectedValue(new Error('offline'));
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie();
    press('Take selfie');
    expect(await screen.findByText('Welcome to BeSync')).toBeTruthy();
  });

  it('sends the optional details in one PATCH after the profile exists', async () => {
    mockUpdateProfile.mockResolvedValue({});
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie(answerDetailSteps);
    expect(mockCreateProfile).toHaveBeenCalledTimes(1);
    expect(mockCreateProfile.mock.calls[0][0]).not.toHaveProperty('interests');
    expect(mockUpdateProfile).toHaveBeenCalledWith({ interests: ['hiking', 'cooking'], kidsWants: 'OPEN' });
  });

  it('sends nothing for the details when every optional step is skipped', async () => {
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie();
    expect(mockCreateProfile).toHaveBeenCalledTimes(1);
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });

  it('skipping a step after going back drops the picks made on it', async () => {
    mockUpdateProfile.mockResolvedValue({});
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie(() => {
      fireEvent.press(screen.getByRole('button', { name: 'Hiking' }));
      press('Continue');
      press(BACK);
      expect(screen.getByText('What are you into?')).toBeTruthy();
      press('Skip for now');
      press('Skip for now');
      press('Skip for now');
    });
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });

  it('a details PATCH that never answers does not hold the photo step', async () => {
    mockUpdateProfile.mockReturnValue(new Promise(() => undefined));
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie(answerDetailSteps);
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
  });

  it('family and languages: skipping after going back drops those picks too', async () => {
    mockUpdateProfile.mockResolvedValue({});
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie(() => {
      press('Skip for now');
      fireEvent.press(screen.getByRole('button', { name: 'Open to kids' }));
      press('Continue');
      press(BACK);
      press('Skip for now');
      press('Skip for now');
    });
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });

  it('going back from the selfie and skipping clears on the server what was sent before', async () => {
    mockUpdateProfile.mockResolvedValue({});
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie(answerDetailSteps);
    expect(mockUpdateProfile).toHaveBeenLastCalledWith({ interests: ['hiking', 'cooking'], kidsWants: 'OPEN' });
    press(BACK); // selfie -> photo
    press(BACK); // photo -> languages
    press(BACK); // languages -> family
    press(BACK); // family -> interests
    press('Skip for now');
    press('Skip for now');
    press('Skip for now');
    press('Continue');
    await screen.findByText('Show it is really you');
    await act(async () => undefined);
    expect(mockUpdateProfile).toHaveBeenLastCalledWith({ interests: [], languages: [], kidsWants: null, kidsHas: null });
  });

  it('sends the details PATCHes in order: a newer one waits for the slower earlier one', async () => {
    let releaseFirst: () => void = () => undefined;
    mockUpdateProfile
      .mockImplementationOnce(() => new Promise<void>((resolve) => (releaseFirst = resolve)))
      .mockResolvedValue({});
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie(answerDetailSteps);
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    press(BACK);
    press('Continue');
    await screen.findByText('Show it is really you');
    await act(async () => undefined);
    expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
    await act(async () => releaseFirst());
    expect(mockUpdateProfile).toHaveBeenCalledTimes(2);
  });

  it('a failed details PATCH never blocks the flow', async () => {
    mockUpdateProfile.mockRejectedValue({ response: { status: 400 } });
    render(<OnboardingFlow {...props} />);
    await answerUpToSelfie(answerDetailSteps);
    expect(mockUpdateProfile).toHaveBeenCalled();
    press('Verify later');
    expect(screen.getByText('Welcome to BeSync')).toBeTruthy();
  });

  it('offers no skip on the required steps', async () => {
    render(<OnboardingFlow {...props} />);
    expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState?.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText('Display name'), 'A');
    press('Continue');
    expect(screen.getByText('Please enter at least 2 characters.')).toBeTruthy();
  });

  it('refuses an under-18 birthday', () => {
    render(<OnboardingFlow {...props} />);
    fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
    press('Continue');
    const year = String(new Date().getFullYear() - 10);
    fireEvent.changeText(screen.getByLabelText('Day of birth'), '1');
    fireEvent.changeText(screen.getByLabelText('Month of birth'), '1');
    fireEvent.changeText(screen.getByLabelText('Year of birth'), year);
    press('Continue');
    expect(screen.getByText('You must be 18 or older to use BeSync.')).toBeTruthy();
    expect(screen.queryByText('How do you identify?')).toBeNull();
  });

  it('shows Dutch copy on a Dutch device', () => {
    setLocaleForTests('nl');
    render(<OnboardingFlow {...props} />);
    expect(screen.getByText('Hoe mogen mensen je noemen?')).toBeTruthy();
    expect(screen.getByLabelText('Stap 1 van 10')).toBeTruthy();
  });

  it('slides between steps normally, and not at all under Reduce Motion', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    const goNext = () => {
      fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
      press('Continue');
    };

    const view = render(
      <ThemeContext.Provider value={createTheme('light', true)}>
        <OnboardingFlow {...props} />
      </ThemeContext.Provider>,
    );
    goNext();
    expect(screen.getByText("When's your birthday?")).toBeTruthy();
    expect(timing).not.toHaveBeenCalled();
    view.unmount();

    render(
      <ThemeContext.Provider value={createTheme('light', false)}>
        <OnboardingFlow {...props} />
      </ThemeContext.Provider>,
    );
    goNext();
    await waitFor(() => expect(timing).toHaveBeenCalled());
    await act(async () => undefined);
    timing.mockRestore();
  });

  it('Android hardware back steps back inside the flow and never leaves onboarding', () => {
    const remove = jest.fn();
    const spy = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const { unmount } = render(<OnboardingFlow {...props} />);
    const handler = spy.mock.calls.find(([name]) => name === 'hardwareBackPress')?.[1] as () => boolean;
    expect(handler).toBeDefined();
    // Step 0: swallowed, stays here.
    expect(handler()).toBe(true);
    expect(screen.getByLabelText('Step 1 of 10')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Display name'), 'Alex');
    press('Continue');
    expect(screen.getByLabelText('Step 2 of 10')).toBeTruthy();
    const latest = spy.mock.calls.filter(([name]) => name === 'hardwareBackPress').pop()?.[1] as () => boolean;
    act(() => {
      expect(latest()).toBe(true);
    });
    expect(screen.getByLabelText('Step 1 of 10')).toBeTruthy();
    expect(reset).not.toHaveBeenCalled();

    unmount();
    expect(remove).toHaveBeenCalled();
    spy.mockRestore();
  });
});
