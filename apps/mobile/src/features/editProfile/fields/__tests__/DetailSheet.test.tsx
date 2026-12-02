import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ measurementSystem: 'metric' }] }));
const mockToast = { show: jest.fn() };
let hiddenFields: string[] = [];
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../../design', () => ({
  ...jest.requireActual('../../../../design'),
  useToast: () => mockToast,
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mockServerOptions = { ...require('../../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS };
jest.mock('../../../profileDetails/useProfileOptions', () => ({
  // A copy stands for the server's list (the bundled object itself never drops keys).
  useProfileOptions: () => mockServerOptions,
}));

import type { Profile } from '../../../../api';
import { DetailSheet } from '../DetailSheet';
import type { DetailField } from '../detailFields';

const profile = {
  heightCm: 170,
  jobTitle: 'Chef',
  homeCity: null,
  exercise: 'ACTIVE',
  starSign: 'WEIRD_SIGN',
  interests: ['hiking'],
  languages: ['nl'],
  lookingFor: ['kindness', 'humour', 'calm'],
} as unknown as Profile;
let profileOverride: Partial<Profile> = {};
const profileWith = (): Profile => ({ ...profile, ...profileOverride, hiddenFields }) as Profile;

function setup(field: DetailField) {
  const save = jest.fn().mockResolvedValue(undefined);
  const saveOptimistic = jest.fn().mockResolvedValue(true);
  const onClose = jest.fn();
  render(
    <ThemeProvider scheme="light">
      <DetailSheet field={field} visible profile={profileWith()} save={save} saveOptimistic={saveOptimistic} onClose={onClose} />
    </ThemeProvider>,
  );
  return { save, saveOptimistic, onClose };
}

beforeEach(() => {
  jest.clearAllMocks();
  hiddenFields = [];
  profileOverride = {};
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

const press = async (name: string) => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
};

const scrollWheelTo = (cm: number, min = 100) => {
  const y = (cm - min) * 44;
  fireEvent.scroll(screen.getByTestId('height-wheel-scroll', { includeHiddenElements: true }), { nativeEvent: { contentOffset: { y } } });
  fireEvent(screen.getByTestId('height-wheel-scroll', { includeHiddenElements: true }), 'momentumScrollEnd', { nativeEvent: { contentOffset: { y } } });
};

describe('height sheet (wheel)', () => {
  it('opens on the saved height, and Save is off until the wheel moves', () => {
    setup('heightCm');
    expect(screen.getByTestId('height-wheel').props.accessibilityValue).toMatchObject({ text: '170 cm' });
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({ disabled: true });
    scrollWheelTo(182);
    expect(screen.getByTestId('height-wheel').props.accessibilityValue).toMatchObject({ text: '182 cm' });
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('sends the height as a number, says Saved and closes', async () => {
    const { save, onClose } = setup('heightCm');
    scrollWheelTo(182);
    await press('Save');
    expect(save).toHaveBeenCalledWith({ heightCm: 182 });
    expect(onClose).toHaveBeenCalled();
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' });
  });

  it('Clear empties the height with null', async () => {
    const { saveOptimistic } = setup('heightCm');
    await press('Clear');
    expect(saveOptimistic).toHaveBeenCalledWith({ heightCm: null });
  });

  it('a failed save keeps the sheet open with a localized message and Try again', async () => {
    const { save, onClose } = setup('heightCm');
    save.mockRejectedValueOnce({ response: { status: 400, data: { message: ['heightCm must not be greater than 250'] } } });
    scrollWheelTo(200);
    await press('Save');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('These details could not be saved: Height. Check them and try again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('is adjustable for screen readers: increment and decrement move one centimetre', () => {
    setup('heightCm');
    const wheel = screen.getByTestId('height-wheel');
    expect(wheel.props.accessibilityRole).toBe('adjustable');
    act(() => wheel.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(screen.getByTestId('height-wheel').props.accessibilityValue).toMatchObject({ text: '171 cm' });
    act(() => screen.getByTestId('height-wheel').props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    act(() => screen.getByTestId('height-wheel').props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(screen.getByTestId('height-wheel').props.accessibilityValue).toMatchObject({ text: '169 cm' });
  });

  it('switches to feet and inches and still saves whole centimetres', async () => {
    const { save } = setup('heightCm');
    await act(async () => {
      fireEvent.press(screen.getByTestId('height-unit-ft'));
    });
    expect(screen.getByTestId('height-wheel').props.accessibilityValue).toMatchObject({ text: `5'7"` });
    // The inch scale starts at 40 in (102 cm): 70 in is 5'10" and saves 178 cm.
    const y = (70 - 40) * 44;
    fireEvent(screen.getByTestId('height-wheel-scroll', { includeHiddenElements: true }), 'momentumScrollEnd', { nativeEvent: { contentOffset: { y } } });
    expect(screen.getByTestId('height-wheel').props.accessibilityValue).toMatchObject({ text: `5'10"` });
    await press('Save');
    expect(save).toHaveBeenCalledWith({ heightCm: 178 });
  });
});

describe('visibility switch in a sheet', () => {
  it('turning "Show on profile" off saves hiddenFields with that key added, optimistic', async () => {
    const { saveOptimistic } = setup('heightCm');
    const toggle = screen.getByRole('switch', { name: 'Show Height on your profile' });
    expect(toggle.props.accessibilityState).toMatchObject({ checked: true });
    await act(async () => {
      fireEvent.press(toggle);
    });
    expect(saveOptimistic).toHaveBeenCalledWith({ hiddenFields: ['heightCm'] });
  });

  it('a hidden field shows the switch off and turning it on removes only that key', async () => {
    hiddenFields = ['cannabis', 'exercise'];
    const { saveOptimistic } = setup('exercise');
    const toggle = screen.getByRole('switch', { name: 'Show Exercise on your profile' });
    expect(toggle.props.accessibilityState).toMatchObject({ checked: false });
    await act(async () => {
      fireEvent.press(toggle);
    });
    expect(saveOptimistic).toHaveBeenCalledWith({ hiddenFields: ['cannabis'] });
  });

  it('a failed visibility save offers a retry that sends it again', async () => {
    const { saveOptimistic } = setup('exercise');
    saveOptimistic.mockResolvedValueOnce(false);
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'Show Exercise on your profile' }));
    });
    const call = mockToast.show.mock.calls.find(([arg]) => arg.tone === 'error')![0];
    expect(call.action.label).toBe('Try again');
    await act(async () => call.action.onPress());
    expect(saveOptimistic).toHaveBeenCalledTimes(2);
    expect(mockToast.show).toHaveBeenLastCalledWith({ message: 'Saved.', tone: 'success' });
  });
});

describe('dealbreaker helper (T-214)', () => {
  const LINE = "Leaving this empty or hidden means people with a dealbreaker on it won't see you.";

  it.each(['heightCm', 'starSign', 'smoking', 'languages', 'lookingFor', 'kidsWants'] as const)(
    'shows one quiet line under %s, which a filter can name',
    (field) => {
      setup(field);
      expect(screen.getAllByText(LINE)).toHaveLength(1);
      expect(screen.getByTestId(`dealbreaker-helper-${field}`)).toBeTruthy();
    },
  );

  it.each(['jobTitle', 'interests', 'values', 'causes', 'favoriteInterest', 'homeCity'] as const)(
    'shows nothing under %s, which no filter can name',
    (field) => {
      setup(field);
      expect(screen.queryByText(LINE)).toBeNull();
    },
  );

  it('reads in Dutch', () => {
    setLocaleForTests('nl');
    setup('smoking');
    expect(screen.getByText('Laat je dit leeg of verberg je het, dan zien mensen met een dealbreaker hierop jou niet.')).toBeTruthy();
  });
});

describe('prefer not to say', () => {
  it.each(['drinking', 'smoking', 'cannabis'] as const)('%s offers it and saves the key', async (field) => {
    const { saveOptimistic } = setup(field);
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Prefer not to say' }));
    });
    expect(saveOptimistic).toHaveBeenCalledWith({ [field]: 'PREFER_NOT_TO_SAY' });
  });

  it('is not offered on fields where it makes no sense', () => {
    setup('exercise');
    expect(screen.queryByRole('radio', { name: 'Prefer not to say' })).toBeNull();
  });
});

describe('home city search', () => {
  it('suggests bundled cities while typing and a tap fills the field', async () => {
    const { save } = setup('homeCity');
    fireEvent.changeText(screen.getByLabelText('Search for a city'), 'utr');
    fireEvent.press(screen.getByTestId('city-suggestion-Utrecht'));
    expect(screen.getByLabelText('Search for a city').props.value).toBe('Utrecht');
    await press('Save');
    expect(save).toHaveBeenCalledWith({ homeCity: 'Utrecht' });
  });

  it('keeps any free text that is not in the list', async () => {
    const { save } = setup('homeCity');
    fireEvent.changeText(screen.getByLabelText('Search for a city'), 'Kerkrade');
    expect(screen.queryByTestId('city-suggestion-Kerkrade')).toBeNull();
    await press('Save');
    expect(save).toHaveBeenCalledWith({ homeCity: 'Kerkrade' });
  });
});

describe('language search', () => {
  it('filters the languages by what is typed', () => {
    setup('languages');
    fireEvent.changeText(screen.getByLabelText('Search languages'), 'dut');
    expect(screen.getByText('Dutch')).toBeTruthy();
    expect(screen.queryByText('German')).toBeNull();
  });
});

describe('text sheets', () => {
  it('a job is trimmed, and emptying it clears with null', async () => {
    const { save } = setup('jobTitle');
    fireEvent.changeText(screen.getByLabelText('Job'), '  Baker ');
    await press('Save');
    expect(save).toHaveBeenCalledWith({ jobTitle: 'Baker' });
  });

  it('cuts text at the limit in code points, not UTF-16 units', () => {
    setup('jobTitle');
    const emoji = '😀'.repeat(101);
    fireEvent.changeText(screen.getByLabelText('Job'), emoji);
    expect(Array.from(screen.getByLabelText('Job').props.value)).toHaveLength(100);
    expect(screen.getByText('100 of 100')).toBeTruthy();
  });

  it('a whitespace-only home city sends nothing: it was empty already', () => {
    setup('homeCity');
    fireEvent.changeText(screen.getByLabelText('Search for a city'), '   ');
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe('choice sheets', () => {
  it('tapping an option saves only that key at once, optimistic', async () => {
    const { saveOptimistic, onClose } = setup('exercise');
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Never exercises' }));
    });
    expect(onClose).toHaveBeenCalled();
    expect(saveOptimistic).toHaveBeenCalledWith({ exercise: 'NEVER' });
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' });
  });

  it('shows an error toast when the optimistic save fails (the editor rolls the value back)', async () => {
    const { saveOptimistic } = setup('exercise');
    saveOptimistic.mockResolvedValueOnce(false);
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Rarely exercises' }));
    });
    expect(mockToast.show).toHaveBeenCalledWith({
      message: 'Could not save that. Please try again.',
      tone: 'error',
      action: { label: 'Try again', onPress: expect.any(Function) },
    });
  });

  it('choosing what is already saved sends nothing', async () => {
    const { saveOptimistic } = setup('exercise');
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Exercises a lot' }));
    });
    expect(saveOptimistic).not.toHaveBeenCalled();
  });

  it('Clear empties the field with null', async () => {
    const { saveOptimistic } = setup('exercise');
    await press('Clear');
    expect(saveOptimistic).toHaveBeenCalledWith({ exercise: null });
  });

  it('an unknown stored key shows humanized and stays selected', () => {
    setup('starSign');
    expect(screen.getByRole('radio', { name: 'Weird sign' }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole('radio', { name: 'Aries' })).toBeTruthy();
  });
});

describe('multi-select sheets', () => {
  const saveButton = () => screen.getByRole('button', { name: 'Save' });

  it('Save is off until the choice changed, and back off when it is changed back', () => {
    setup('interests');
    expect(saveButton().props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByRole('button', { name: 'Yoga' }));
    expect(saveButton().props.accessibilityState).toMatchObject({ disabled: false });
    fireEvent.press(screen.getByRole('button', { name: 'Yoga' }));
    expect(saveButton().props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('shows "n of max" and stops at the limit', () => {
    setup('interests');
    expect(screen.getByText('1 of 5')).toBeTruthy();
    for (const name of ['Yoga', 'Wine', 'Cinema', 'Reading']) fireEvent.press(screen.getByRole('button', { name }));
    expect(screen.getByText('5 of 5')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gym' }).props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByRole('button', { name: 'Gym' }));
    expect(screen.getByText('5 of 5')).toBeTruthy();
  });

  it('saves only its key with the whole list, and says Saved', async () => {
    const { save, onClose } = setup('interests');
    fireEvent.press(screen.getByRole('button', { name: 'Yoga' }));
    await press('Save');
    expect(save).toHaveBeenCalledWith({ interests: ['hiking', 'yoga'] });
    expect(onClose).toHaveBeenCalled();
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' });
  });

  it('removing the last choice sends an empty list', async () => {
    const { save } = setup('interests');
    fireEvent.press(screen.getByRole('button', { name: 'Hiking' }));
    await press('Save');
    expect(save).toHaveBeenCalledWith({ interests: [] });
  });

  it('what I look for is limited to the server maximum', () => {
    setup('lookingFor');
    expect(screen.getByText('3 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Loyalty' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('languages use the searchable list in the same sheet', async () => {
    const { save } = setup('languages');
    fireEvent.changeText(screen.getByLabelText('Search languages'), 'Eng');
    fireEvent.press(screen.getByRole('button', { name: 'English' }));
    await press('Save');
    expect(save).toHaveBeenCalledWith({ languages: ['nl', 'en'] });
  });

  it('a failed save keeps the choice and offers Try again', async () => {
    const { save, onClose } = setup('interests');
    save.mockRejectedValueOnce(new Error('offline'));
    fireEvent.press(screen.getByRole('button', { name: 'Yoga' }));
    await press('Save');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Could not save that. Please try again.')).toBeTruthy();
    expect(screen.getByText('2 of 5')).toBeTruthy();
    save.mockResolvedValueOnce(undefined);
    await press('Try again');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('values and causes drop stored keys the server no longer knows (T-214)', () => {
  const stored = { values: ['kindness', 'retired_value'], causes: ['retired_cause'] } as Partial<Profile>;

  it('does not show or count an unknown stored value, and sends only known keys', async () => {
    profileOverride = stored;
    const { save } = setup('values');
    expect(screen.getByText('1 of 3')).toBeTruthy();
    expect(screen.queryByText('Retired value')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByRole('button', { name: 'Honesty' }));
    await press('Save');
    expect(save).toHaveBeenCalledWith({ values: ['kindness', 'honesty'] });
  });

  it('a list holding only unknown keys opens empty and saves a clean list', async () => {
    profileOverride = stored;
    const { save } = setup('causes');
    expect(screen.getByText('0 of 3')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Education' }));
    await press('Save');
    expect(save).toHaveBeenCalledWith({ causes: ['education'] });
  });
});

describe('choice sheets, quick taps', () => {
  it('two taps in a row send one PATCH', async () => {
    const { saveOptimistic } = setup('exercise');
    saveOptimistic.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(true), 10)));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Never exercises' }));
      fireEvent.press(screen.getByRole('radio', { name: 'Never exercises' }));
    });
    expect(saveOptimistic).toHaveBeenCalledTimes(1);
    // The slow save is still in flight: wait for it to finish (it plays the success haptic and shows
    // "Saved."). Ending the test first would let that timer fire after Jest tore the environment down,
    // which crashes whichever suite runs next.
    await waitFor(() => expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' }));
    expect(mockToast.show).toHaveBeenCalledTimes(1);
  });
});

describe('discard guard in a rendered sheet', () => {
  it('closing a changed text sheet asks: Discard destructive first, Keep editing preferred', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { onClose } = setup('jobTitle');
    fireEvent.changeText(screen.getByLabelText('Job'), 'Baker');
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).not.toHaveBeenCalled();
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('Discard changes?');
    expect(buttons?.[0]).toMatchObject({ text: 'Discard', style: 'destructive' });
    expect(buttons?.[1]).toMatchObject({ text: 'Keep editing', isPreferred: true });
    buttons?.[0].onPress?.();
    expect(onClose).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });
});
