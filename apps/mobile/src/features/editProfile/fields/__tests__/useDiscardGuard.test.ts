import { Alert } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import { setLocaleForTests } from '../../../../i18n';
import { useDiscardGuard } from '../useDiscardGuard';

let alert: jest.SpyInstance;
beforeEach(() => {
  setLocaleForTests('en');
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  alert.mockRestore();
  setLocaleForTests(null);
});

describe('useDiscardGuard', () => {
  it('closes at once when nothing changed', () => {
    const close = jest.fn();
    const { result } = renderHook(() => useDiscardGuard(false, close));
    result.current.requestClose();
    expect(close).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
  });

  it('asks first when there are unsaved changes: Discard destructive, Keep editing preferred (T-198)', () => {
    const close = jest.fn();
    const { result } = renderHook(() => useDiscardGuard(true, close));
    result.current.requestClose();
    expect(close).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alert.mock.calls[0];
    expect(title).toBe('Discard changes?');
    expect(message).toBe("Your changes won't be saved.");
    expect(buttons[0]).toMatchObject({ text: 'Discard', style: 'destructive' });
    expect(buttons[1]).toMatchObject({ text: 'Keep editing', isPreferred: true });
  });

  it('closes only after Discard; Keep editing leaves the editor open', () => {
    const close = jest.fn();
    const { result } = renderHook(() => useDiscardGuard(true, close));
    result.current.requestClose();
    const buttons = alert.mock.calls[0][2];
    buttons[1].onPress?.();
    expect(close).not.toHaveBeenCalled();
    buttons[0].onPress();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('is the only discard guard: the T-198 navigation guard and its strings are gone', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { en } = require('../../../../i18n/dictionary');
    expect(en['detailsEdit.discard.title']).toBeUndefined();
    expect(en['editProfile.discard.title']).toBe('Discard changes?');
  });
});
