import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('react-native-screens', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return {
    ...jest.requireActual('react-native-screens'),
    FullWindowOverlay: ({ children }: { children: React.ReactNode }) => <MockView>{children}</MockView>,
  };
});
const mockApi = {
  getAllPrompts: jest.fn(),
  getMyPrompts: jest.fn(),
  savePromptAnswer: jest.fn(),
  removePromptAnswer: jest.fn(),
};
jest.mock('../../../api/prompts', () => ({
  promptsApi: {
    getAllPrompts: (...a: unknown[]) => mockApi.getAllPrompts(...a),
    getMyPrompts: (...a: unknown[]) => mockApi.getMyPrompts(...a),
    savePromptAnswer: (...a: unknown[]) => mockApi.savePromptAnswer(...a),
    removePromptAnswer: (...a: unknown[]) => mockApi.removePromptAnswer(...a),
  },
}));

import { EditPromptsScreen } from '../EditPromptsScreen';
import { ThemeProvider, ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const PROMPT = { id: 'pr1', text: 'A perfect Sunday', category: 'lifestyle', sortOrder: 0, isActive: true };
const SAVED = {
  id: 'pp1',
  profileId: 'p1',
  promptId: 'pr2',
  answer: 'Long walks by the canal',
  order: 1,
  prompt: { id: 'pr2', text: 'My happy place', category: 'lifestyle' },
  createdAt: '',
  updatedAt: '',
};

const renderScreen = async () => {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <ToastProvider>
          <EditPromptsScreen />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
};

const openEditor = async () => {
  await renderScreen();
  fireEvent.press(screen.getAllByText('Add a prompt')[0]!);
  fireEvent.press(screen.getByText('A perfect Sunday'));
};

const saveButton = () => screen.getByRole('button', { name: 'Save' });

describe('EditPromptsScreen', () => {
  let alert: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('en');
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockApi.getAllPrompts.mockResolvedValue({
      total: 1,
      categories: [{ category: 'lifestyle', label: 'Lifestyle', emoji: '☀️', prompts: [PROMPT] }],
    });
    mockApi.getMyPrompts.mockResolvedValue([SAVED]);
    mockApi.savePromptAnswer.mockResolvedValue({});
  });
  afterEach(() => {
    alert.mockRestore();
    setLocaleForTests(null);
  });

  it('shows the coach hint under the answer and keeps the 5-character save rule', async () => {
    await openEditor();
    expect(screen.getByText('Add an answer so people can get to know you.')).toBeTruthy();
    expect(saveButton().props.accessibilityState?.disabled).toBe(true);

    fireEvent.changeText(screen.getByLabelText('Your answer'), 'abcd');
    expect(saveButton().props.accessibilityState?.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText('Your answer'), 'abcde');
    expect(saveButton().props.accessibilityState?.disabled).toBe(false);

    await act(async () => {
      fireEvent.press(saveButton());
    });
    expect(mockApi.savePromptAnswer).toHaveBeenCalledWith({ promptId: 'pr1', answer: 'abcde', order: 0 });
  });

  it('the coach never blocks saving: a "generic" answer still saves', async () => {
    await openEditor();
    fireEvent.changeText(screen.getByLabelText('Your answer'), 'I love travel');
    expect(saveButton().props.accessibilityState?.disabled).toBe(false);
    await act(async () => {
      fireEvent.press(saveButton());
    });
    expect(mockApi.savePromptAnswer).toHaveBeenCalledWith(expect.objectContaining({ answer: 'I love travel' }));
  });

  it('a failed save shows a toast, not an Alert', async () => {
    mockApi.savePromptAnswer.mockRejectedValue(new Error('offline'));
    await openEditor();
    fireEvent.changeText(screen.getByLabelText('Your answer'), 'Coffee at sunrise');
    await act(async () => {
      fireEvent.press(saveButton());
    });
    expect(screen.getByTestId('toast')).toBeTruthy();
    expect(screen.getByText('Could not save. Please try again.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });

  it('a failed load shows a toast, not an Alert', async () => {
    mockApi.getAllPrompts.mockRejectedValue(new Error('offline'));
    await renderScreen();
    expect(screen.getByText('Could not load prompts. Please try again.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });

  it('removing a prompt is still confirmed with an Alert', async () => {
    await renderScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Remove prompt: My happy place' }));
    expect(alert).toHaveBeenCalledWith('Remove prompt?', expect.any(String), expect.any(Array));
    expect(mockApi.removePromptAnswer).not.toHaveBeenCalled();
  });
});
