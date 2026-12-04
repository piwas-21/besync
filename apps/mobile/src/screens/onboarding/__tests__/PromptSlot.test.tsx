import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

import type { Prompt } from '../../../api/prompts';
import { setLocaleForTests } from '../../../i18n';
import type { PromptDraft } from '../../../features/onboarding/model';
import { PromptSlot } from '../steps/PromptSlot';

const choice = (id: string, text: string): Prompt => ({ id, text, category: 'LIGHT_FUN', sortOrder: 1, isActive: true });
const CHOICES = [choice('p1', 'My ideal Sunday'), choice('p2', 'I geek out on')];

const handlers = () => ({
  onOpen: jest.fn(),
  onPick: jest.fn(),
  onChangeQuestion: jest.fn(),
  onAnswer: jest.fn(),
  onRetry: jest.fn(),
});

type Options = {
  prompt?: PromptDraft | null;
  active?: boolean;
  catalogueState?: 'loading' | 'ready' | 'failed';
};

const show = ({ prompt = null, active = true, catalogueState = 'ready' }: Options = {}) => {
  const h = handlers();
  render(
    <PromptSlot index={1} prompt={prompt} active={active} choices={CHOICES} catalogueState={catalogueState} {...h} />,
  );
  return h;
};

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('PromptSlot: collapsed', () => {
  it('shows an empty slot as a button that opens it', () => {
    const h = show({ active: false });
    expect(screen.getByText('Question 2 of 3')).toBeTruthy();
    expect(screen.getByText('Pick a question')).toBeTruthy();
    expect(screen.getByText('Not answered yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Edit question 2' }));
    expect(h.onOpen).toHaveBeenCalledTimes(1);
  });

  it('shows the question and the answer of an answered slot', () => {
    show({ active: false, prompt: { promptId: 'p1', text: 'My ideal Sunday', answer: 'Long walks by the sea' } });
    expect(screen.getByTestId('prompt-slot-1')).toBeTruthy();
    expect(screen.getByText('My ideal Sunday')).toBeTruthy();
    expect(screen.getByText('Long walks by the sea')).toBeTruthy();
    expect(screen.queryByText('Not answered yet')).toBeNull();
  });
});

describe('PromptSlot: open', () => {
  it('lists the starter questions to pick from while no question is chosen', () => {
    const h = show();
    expect(screen.getByText('Pick a question')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'I geek out on' }));
    expect(h.onPick).toHaveBeenCalledWith(CHOICES[1]);
  });

  it('says the questions are loading', () => {
    show({ catalogueState: 'loading' });
    expect(screen.getByText('Getting your setup ready')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('says loading failed and retries', () => {
    const h = show({ catalogueState: 'failed' });
    expect(screen.getByText("We couldn't load the questions.")).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(h.onRetry).toHaveBeenCalledTimes(1);
  });

  it('edits the answer of the chosen question, with a counter and a change-question action', () => {
    const h = show({ prompt: { promptId: 'p1', text: 'My ideal Sunday', answer: 'Long walks' }, catalogueState: 'failed' });
    expect(screen.getByText('My ideal Sunday')).toBeTruthy();
    expect(screen.getByText('10/300')).toBeTruthy();
    expect(screen.queryByText("We couldn't load the questions.")).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Your answer'), 'Long walks by the sea');
    expect(h.onAnswer).toHaveBeenCalledWith('Long walks by the sea');
    fireEvent.press(screen.getByRole('button', { name: 'Change question' }));
    expect(h.onChangeQuestion).toHaveBeenCalledTimes(1);
  });

  it('asks for a longer answer once something short is typed, but not before', () => {
    show({ prompt: { promptId: 'p1', text: 'My ideal Sunday', answer: ' ab ' } });
    expect(screen.getByText('Write at least 5 characters.')).toBeTruthy();
    screen.unmount();
    show({ prompt: { promptId: 'p1', text: 'My ideal Sunday', answer: '' } });
    expect(screen.getByText('0/300')).toBeTruthy();
    expect(screen.queryByText('Write at least 5 characters.')).toBeNull();
  });
});
