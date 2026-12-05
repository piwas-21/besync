const mockStore = new Map<string, string>();
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));

import { storage } from '../../../utils/storage';
import {
  clearOnboarding,
  createLatestWriter,
  hasUnfinishedOnboarding,
  loadOnboarding,
  onboardingKeyFor,
  sanitizeDraft,
  saveOnboarding,
} from '../draftStore';
import { EMPTY_DRAFT, type OnboardingDraft } from '../model';

const draft: OnboardingDraft = {
  ...EMPTY_DRAFT,
  displayName: 'Alex',
  birthDay: '12',
  birthMonth: '05',
  birthYear: '1992',
  prompts: [{ promptId: 'p1', text: 'Q1', answer: 'Hello there' }, null, null],
  heightCm: 180,
};

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
});

describe('saved onboarding progress', () => {
  it('saves and loads the step and the draft', async () => {
    await saveOnboarding('u1', { step: 'prompts', draft });
    expect(await loadOnboarding('u1')).toEqual({ step: 'prompts', draft });
  });

  it('keeps one entry per account', async () => {
    await saveOnboarding('u1', { step: 'gender', draft });
    await saveOnboarding('u2', { step: 'photos', draft: { ...draft, displayName: 'Sam' } });
    expect((await loadOnboarding('u1'))?.step).toBe('gender');
    expect((await loadOnboarding('u2'))?.draft.displayName).toBe('Sam');
    expect(onboardingKeyFor('u1')).not.toBe(onboardingKeyFor('u2'));
    await clearOnboarding('u1');
    expect(await loadOnboarding('u1')).toBeNull();
    expect(await loadOnboarding('u2')).not.toBeNull();
  });

  it('knows whether setup was started and not finished', async () => {
    expect(await hasUnfinishedOnboarding('u1')).toBe(false);
    await saveOnboarding('u1', { step: 'about', draft: EMPTY_DRAFT });
    expect(await hasUnfinishedOnboarding('u1')).toBe(true);
    await clearOnboarding('u1');
    expect(await hasUnfinishedOnboarding('u1')).toBe(false);
  });

  it('treats unreadable or foreign data as nothing saved', async () => {
    mockStore.set(onboardingKeyFor('u1'), 'not json');
    expect(await loadOnboarding('u1')).toBeNull();
    mockStore.set(onboardingKeyFor('u1'), JSON.stringify({ step: 'nowhere', draft }));
    expect(await loadOnboarding('u1')).toBeNull();
    mockStore.set(onboardingKeyFor('u1'), JSON.stringify([1, 2]));
    expect(await loadOnboarding('u1')).toBeNull();
  });

  it('never throws when the device store fails', async () => {
    (storage.getItem as jest.Mock).mockRejectedValueOnce(new Error('keychain'));
    expect(await loadOnboarding('u1')).toBeNull();
    (storage.setItem as jest.Mock).mockRejectedValueOnce(new Error('full'));
    await expect(saveOnboarding('u1', { step: 'about', draft })).resolves.toBeUndefined();
    (storage.deleteItem as jest.Mock).mockRejectedValueOnce(new Error('keychain'));
    await expect(clearOnboarding('u1')).resolves.toBeUndefined();
  });

  it('sanitizes a malformed draft field by field', () => {
    const clean = sanitizeDraft({
      displayName: 42,
      birthYear: '19921234',
      heightCm: 'tall',
      photoCount: -4,
      prompts: [{ promptId: '', answer: 'x' }, { promptId: 'p', text: 't', answer: 'a'.repeat(400) }, 'junk'],
      kidsWants: '',
    });
    expect(clean.displayName).toBe('');
    expect(clean.birthYear).toBe('1992');
    expect(clean.heightCm).toBeNull();
    expect(clean.photoCount).toBe(0);
    expect(clean.prompts[0]).toBeNull();
    expect(clean.prompts[1]?.answer).toHaveLength(300);
    expect(clean.prompts[2]).toBeNull();
    expect(clean.kidsWants).toBeNull();
    expect(sanitizeDraft(null)).toEqual(EMPTY_DRAFT);
  });
});

describe('createLatestWriter', () => {
  it('writes the first value, then only the newest of those that arrived meanwhile', async () => {
    const written: number[] = [];
    let release: () => void = () => undefined;
    const write = jest.fn(
      (value: number) =>
        new Promise<void>((resolve) => {
          written.push(value);
          release = resolve;
        }),
    );
    const put = createLatestWriter(write);
    const first = put(1);
    void put(2);
    void put(3);
    release();
    await Promise.resolve();
    await Promise.resolve();
    release();
    await first;
    expect(written).toEqual([1, 3]);
  });

  it('writes a value that arrives right as the previous drain finishes', async () => {
    const write = jest.fn().mockResolvedValue(undefined);
    const put = createLatestWriter<number>(write);
    await put(1).then(() => put(2));
    expect(write.mock.calls).toEqual([[1], [2]]);
  });

  it('keeps going after a failed write', async () => {
    const write = jest.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined);
    const put = createLatestWriter<number>(write);
    await put(1);
    await put(2);
    expect(write).toHaveBeenCalledTimes(2);
  });
});
