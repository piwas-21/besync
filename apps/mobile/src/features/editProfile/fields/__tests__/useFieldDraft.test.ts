import { act, renderHook } from '@testing-library/react-native';
import { setLocaleForTests } from '../../../../i18n';
import { validateBio, validateDisplayName } from '../../validateProfileForm';
import { useFieldDraft } from '../useFieldDraft';

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

const setup = (over: Partial<Parameters<typeof useFieldDraft>[0]> = {}) => {
  const save = jest.fn().mockResolvedValue(undefined);
  const onSaved = jest.fn();
  const hook = renderHook(() =>
    useFieldDraft({ initial: 'Sam', validate: validateDisplayName, save, onSaved, ...over }),
  );
  return { ...hook, save, onSaved };
};

describe('useFieldDraft', () => {
  it('starts clean and is dirty once the text differs from the saved value', () => {
    const { result } = setup();
    expect(result.current.dirty).toBe(false);
    act(() => result.current.setValue('Sammy'));
    expect(result.current.dirty).toBe(true);
    act(() => result.current.setValue('Sam'));
    expect(result.current.dirty).toBe(false);
  });

  it('saves the draft and reports success', async () => {
    const { result, save, onSaved } = setup();
    act(() => result.current.setValue('Sammy'));
    await act(async () => {
      await result.current.submit();
    });
    expect(save).toHaveBeenCalledWith('Sammy');
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });

  it('does not send an invalid draft and shows the message, which clears when typing', async () => {
    const { result, save } = setup();
    act(() => result.current.setValue('S'));
    await act(async () => {
      await result.current.submit();
    });
    expect(save).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Display name must be at least 2 characters');
    act(() => result.current.setValue('Sa'));
    expect(result.current.error).toBeNull();
  });

  it('on a failed save keeps the draft, shows the server message and offers Try again', async () => {
    const { result, save, onSaved } = setup();
    save.mockRejectedValueOnce({ response: { data: { message: 'Name taken' } } });
    act(() => result.current.setValue('Sammy'));
    await act(async () => {
      await result.current.submit();
    });
    expect(result.current.value).toBe('Sammy');
    expect(result.current.error).toBe('Name taken');
    expect(result.current.failed).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.submit();
    });
    expect(save).toHaveBeenCalledTimes(2);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(result.current.failed).toBe(false);
  });

  it('falls back to a generic message when the server said nothing', async () => {
    const { result, save } = setup();
    save.mockRejectedValueOnce(new Error('offline'));
    act(() => result.current.setValue('Sammy'));
    await act(async () => {
      await result.current.submit();
    });
    expect(result.current.error).toBe('Could not save that. Please try again.');
  });

  it('ignores a second submit while one is in flight', async () => {
    let finish: () => void = () => undefined;
    const slowSave = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { result } = setup({ save: slowSave });
    act(() => result.current.setValue('Sammy'));
    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.submit();
    });
    await act(async () => {
      await result.current.submit();
    });
    await act(async () => {
      finish();
      await first;
    });
    expect(slowSave).toHaveBeenCalledTimes(1);
  });

  it('reset returns to a clean draft', async () => {
    const { result } = setup({ validate: validateBio });
    act(() => result.current.setValue('typed'));
    act(() => result.current.reset('Sam'));
    expect(result.current.value).toBe('Sam');
    expect(result.current.dirty).toBe(false);
  });
});
