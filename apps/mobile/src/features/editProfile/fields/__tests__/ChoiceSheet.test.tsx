import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../../design';
import { GENDER_OPTIONS } from '../../../../constants/gender';
import { setLocaleForTests, t } from '../../../../i18n';
import { ChoiceSheet } from '../ChoiceSheet';
import { IntentionOptionList, intentionChoices } from '../IntentionOptionList';

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

const wrap = (node: React.ReactElement) => render(<ThemeProvider scheme="light">{node}</ThemeProvider>);

const genderOptions = () => GENDER_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }));

describe('ChoiceSheet', () => {
  it('lists the four genders as a radio group with the stored one checked', () => {
    wrap(
      <ChoiceSheet visible title="Gender" options={genderOptions()} selected="non-binary" onSelect={jest.fn()} onClose={jest.fn()} />,
    );
    expect(screen.getByText('Gender')).toBeTruthy();
    for (const label of ['Man', 'Woman', 'Non-binary', 'Prefer not to say']) {
      expect(screen.getByRole('radio', { name: label })).toBeTruthy();
    }
    expect(screen.getByRole('radio', { name: 'Non-binary' }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole('radio', { name: 'Man' }).props.accessibilityState).toMatchObject({ checked: false });
  });

  it('keeps an unknown stored value visible and selected', () => {
    wrap(
      <ChoiceSheet
        visible
        title="Gender"
        options={[{ value: 'genderfluid', label: 'Genderfluid' }, ...genderOptions()]}
        selected="genderfluid"
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Genderfluid' }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it('tapping an option reports its value; the close button closes', () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    wrap(<ChoiceSheet visible title="Gender" options={genderOptions()} selected={null} onSelect={onSelect} onClose={onClose} />);
    fireEvent.press(screen.getByRole('radio', { name: 'Woman' }));
    expect(onSelect).toHaveBeenCalledWith('woman');
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders nothing while closed', () => {
    wrap(<ChoiceSheet visible={false} title="Gender" options={genderOptions()} selected={null} onSelect={jest.fn()} onClose={jest.fn()} />);
    expect(screen.queryByText('Man')).toBeNull();
  });

  it('shows an intention with its one-line description and no emoji', () => {
    wrap(
      <ChoiceSheet visible title="Intention" options={intentionChoices()} selected="LONG_TERM" onSelect={jest.fn()} onClose={jest.fn()} />,
    );
    expect(screen.getByText('Life partner')).toBeTruthy();
    expect(screen.getByText('Ready for your forever person')).toBeTruthy();
    expect(screen.queryByText(/💍|💜|💙|⚡|🌊|🔮/u)).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(6);
  });

  it('speaks Dutch', () => {
    setLocaleForTests('nl');
    wrap(<ChoiceSheet visible title="Gender" options={genderOptions()} selected={null} onSelect={jest.fn()} onClose={jest.fn()} />);
    expect(screen.getByRole('radio', { name: 'Vrouw' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sluiten' })).toBeTruthy();
  });
});

describe('IntentionOptionList', () => {
  it('is the inline list of the create form: choose a mode', () => {
    const onChange = jest.fn();
    wrap(<IntentionOptionList value="OPEN_TO_EITHER" onChange={onChange} />);
    fireEvent.press(screen.getByRole('radio', { name: /Fun, casual dates/ }));
    expect(onChange).toHaveBeenCalledWith('CASUAL');
  });
});
