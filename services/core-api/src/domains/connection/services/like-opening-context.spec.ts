import {
  attachOpeningItems,
  pickOpeningContext,
  type LikeContextRow,
  type OpeningItemSource,
} from './like-opening-context';

const row = (over: Partial<LikeContextRow>): LikeContextRow => ({
  fromUserId: 'a',
  note: null,
  targetType: null,
  targetId: null,
  createdAt: new Date('2026-11-30T09:00:00Z'),
  ...over,
});

const source = (photos: unknown[] = [], prompts: unknown[] = []) =>
  ({
    photo: { findMany: jest.fn().mockResolvedValue(photos) },
    profilePrompt: { findMany: jest.fn().mockResolvedValue(prompts) },
  }) satisfies OpeningItemSource;

describe('pickOpeningContext (T-218)', () => {
  it('gives a like that only pointed at an item an empty note', () => {
    expect(pickOpeningContext([row({ targetType: 'prompt', targetId: 'p1' })])).toEqual({
      fromUserId: 'a',
      note: '',
      target: { type: 'prompt', id: 'p1' },
    });
  });

  it('prefers a like with a note over an earlier like with only an item', () => {
    const ctx = pickOpeningContext([
      row({
        fromUserId: 'a',
        targetType: 'photo',
        targetId: 'x',
        createdAt: new Date('2026-11-30T08:00:00Z'),
      }),
      row({ fromUserId: 'b', note: 'Nice', createdAt: new Date('2026-11-30T10:00:00Z') }),
    ]);
    expect(ctx).toMatchObject({ fromUserId: 'b', note: 'Nice' });
  });

  it('is null when no like has a note or an item', () => {
    expect(pickOpeningContext([row({})])).toBeNull();
  });
});

describe('attachOpeningItems (T-218)', () => {
  const ctx = (type: string, id: string) => ({ fromUserId: 'a', note: 'Hi', target: { type, id } });

  it('adds the liked prompt (question and answer) when it belongs to the liked person', async () => {
    const src = source(
      [],
      [
        {
          id: 'p1',
          answer: 'Sunday hikes',
          prompt: { text: 'A perfect day' },
          profile: { userId: 'b' },
        },
      ]
    );
    const [out] = await attachOpeningItems(src, [
      { context: ctx('prompt', 'p1'), ownerUserId: 'b' },
    ]);
    expect(out?.item).toEqual({
      type: 'prompt',
      question: 'A perfect day',
      answer: 'Sunday hikes',
    });
    expect(out?.note).toBe('Hi');
  });

  it('adds the liked photo url', async () => {
    const src = source([{ id: 'ph1', url: 'https://cdn/x.jpg', profile: { userId: 'b' } }]);
    const [out] = await attachOpeningItems(src, [
      { context: ctx('photo', 'ph1'), ownerUserId: 'b' },
    ]);
    expect(out?.item).toEqual({ type: 'photo', url: 'https://cdn/x.jpg' });
  });

  it('shows only the question for a voice answer, never the audio', async () => {
    const src = source(
      [],
      [{ id: 'v1', answer: 'secret', prompt: { text: 'Say hi' }, profile: { userId: 'b' } }]
    );
    const [out] = await attachOpeningItems(src, [
      { context: ctx('voice', 'v1'), ownerUserId: 'b' },
    ]);
    expect(out?.item).toEqual({ type: 'voice', question: 'Say hi' });
    expect(JSON.stringify(out)).not.toContain('secret');
  });

  it('ignores an item that belongs to somebody else', async () => {
    const src = source([{ id: 'ph1', url: 'https://cdn/x.jpg', profile: { userId: 'other' } }]);
    const [out] = await attachOpeningItems(src, [
      { context: ctx('photo', 'ph1'), ownerUserId: 'b' },
    ]);
    expect(out).not.toHaveProperty('item');
  });

  it('reads once per kind for many conversations and skips reads when nothing is liked', async () => {
    const src = source();
    await attachOpeningItems(src, [
      { context: ctx('photo', 'p1'), ownerUserId: 'b' },
      { context: ctx('photo', 'p2'), ownerUserId: 'c' },
      { context: null, ownerUserId: 'd' },
    ]);
    expect(src.photo.findMany).toHaveBeenCalledTimes(1);
    expect(src.profilePrompt.findMany).not.toHaveBeenCalled();
  });
});
