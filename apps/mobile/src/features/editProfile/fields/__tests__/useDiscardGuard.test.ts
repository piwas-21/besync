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

  it('asks first when there are unsaved changes, with Keep editing as the cancel-style choice', () => {
    const close = jest.fn();
    const { result } = renderHook(() => useDiscardGuard(true, close));
    result.current.requestClose();
    expect(close).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('Discard changes?');
    expect(buttons[0]).toMatchObject({ text: 'Keep editing', style: 'cancel' });
    expect(buttons[1]).toMatchObject({ text: 'Discard', style: 'destructive' });
  });

  it('closes only after Discard', () => {
    const close = jest.fn();
    const { result } = renderHook(() => useDiscardGuard(true, close));
    result.current.requestClose();
    const buttons = alert.mock.calls[0][2];
    buttons[0].onPress?.();
    expect(close).not.toHaveBeenCalled();
    buttons[1].onPress();
    expect(close).toHaveBeenCalledTimes(1);
  });
});
