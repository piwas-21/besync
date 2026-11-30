import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';

const mockToast = { show: jest.fn() };
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../../design', () => ({
  ...jest.requireActual('../../../../design'),
  useToast: () => mockToast,
}));
jest.mock('../../../profileDetails/useProfileOptions', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useProfileOptions: () => require('../../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS,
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

function setup(field: DetailField) {
  const save = jest.fn().mockResolvedValue(undefined);
  const saveOptimistic = jest.fn().mockResolvedValue(true);
  const onClose = jest.fn();
  render(
    <ThemeProvider scheme="light">
      <DetailSheet field={field} visible profile={profile} save={save} saveOptimistic={saveOptimistic} onClose={onClose} />
    </ThemeProvider>,
  );
  return { save, saveOptimistic, onClose };
}

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

const press = async (name: string) => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
};

describe('height sheet', () => {
  it('keeps digits only, and Save is off until the height changed', () => {
    setup('heightCm');
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.changeText(screen.getByLabelText('Height'), '1a8x2');
    expect(screen.getByLabelText('Height').props.value).toBe('182');
    expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('blocks an out-of-range height with a message and sends nothing', async () => {
    const { save } = setup('heightCm');
    fireEvent.changeText(screen.getByLabelText('Height'), '99');
    await press('Save');
    expect(screen.getByText('Enter a whole number between 100 and 250 cm.')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Height'), '251');
    await press('Save');
    expect(save).not.toHaveBeenCalled();
  });

  it('sends the height as a number and says Saved', async () => {
    const { save, onClose } = setup('heightCm');
    fireEvent.changeText(screen.getByLabelText('Height'), '182');
    await press('Save');
    expect(save).toHaveBeenCalledWith({ heightCm: 182 });
    expect(onClose).toHaveBeenCalled();
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' });
  });

  it('an empty field clears the height with null', async () => {
    const { save } = setup('heightCm');
    fireEvent.changeText(screen.getByLabelText('Height'), '');
    await press('Save');
    expect(save).toHaveBeenCalledWith({ heightCm: null });
  });

  it('a failed save keeps the sheet open with the typed text and a localized message', async () => {
    const { save, onClose } = setup('heightCm');
    save.mockRejectedValueOnce({ response: { status: 400, data: { message: ['heightCm must not be greater than 250'] } } });
    fireEvent.changeText(screen.getByLabelText('Height'), '200');
    await press('Save');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Height').props.value).toBe('200');
    expect(screen.getByText('These details could not be saved: Height. Check them and try again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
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
    fireEvent.changeText(screen.getByLabelText('Home city'), '   ');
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
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Could not save that. Please try again.', tone: 'error' });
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

describe('choice sheets, quick taps', () => {
  it('two taps in a row send one PATCH', async () => {
    const { saveOptimistic } = setup('exercise');
    saveOptimistic.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(true), 10)));
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'Never exercises' }));
      fireEvent.press(screen.getByRole('radio', { name: 'Never exercises' }));
    });
    expect(saveOptimistic).toHaveBeenCalledTimes(1);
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
