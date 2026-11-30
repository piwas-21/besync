import { buildFacts, buildStoryItems, genderLabel, orderPhotos, toPublicStoryProfile, toStoryProfile } from '../storyModel';
import { countCodePoints, likeSheetTitle, limitCodePoints, NOTE_MAX, targetContent } from '../likeTarget';
import { whyYouTwo } from '../whyYouTwo';
import { feedProfile, prompt, publicProfile } from './fixtures';

describe('orderPhotos', () => {
  it('puts the primary photo first and sorts the rest by order without mutating', () => {
    const input = [
      { id: 'c', url: 'c', isPrimary: false, order: 2 },
      { id: 'a', url: 'a', isPrimary: false, order: 0 },
      { id: 'b', url: 'b', isPrimary: true, order: 1 },
    ];
    const copy = [...input];
    expect(orderPhotos(input).map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(input).toEqual(copy);
  });

  it('keeps a missing id missing (old servers)', () => {
    expect(orderPhotos([{ url: 'x', isPrimary: true, order: 0 }])).toEqual([{ url: 'x' }]);
  });

  it('returns nothing for no photos', () => {
    expect(orderPhotos([])).toEqual([]);
  });
});

describe('toStoryProfile', () => {
  it('uses the feed card until the public profile has loaded', () => {
    const story = toStoryProfile(feedProfile('1', { bio: 'feed bio' }), null);
    expect(story).toMatchObject({ id: '1', bio: 'feed bio', prompts: [] });
  });

  it('prefers the public profile and sorts its prompts by order', () => {
    const detail = publicProfile('1', {
      bio: 'detail bio',
      prompts: [prompt('late', { order: 2 }), prompt('early', { order: 1 })],
    });
    const story = toStoryProfile(feedProfile('1'), detail);
    expect(story.bio).toBe('detail bio');
    expect(story.prompts.map((p) => p.id)).toEqual(['early', 'late']);
  });

  it('builds the same shape for the public screen', () => {
    expect(toPublicStoryProfile(publicProfile('9')).id).toBe('9');
  });
});

describe('buildStoryItems', () => {
  it('alternates prompt and photo, skipping the hero photo, with voice after its prompt', () => {
    const story = toPublicStoryProfile(
      publicProfile('1', {
        photos: [
          { id: 'h', url: 'h', isPrimary: true, order: 0 },
          { id: 'p2', url: 'p2', isPrimary: false, order: 1 },
          { id: 'p3', url: 'p3', isPrimary: false, order: 2 },
        ],
        prompts: [prompt('a', { voiceUrl: 'v', voiceDuration: 12 }), prompt('b', { order: 1 })],
      }),
    );
    expect(buildStoryItems(story).map((i) => (i.kind === 'photo' ? `photo${i.position}` : `${i.kind}:${i.prompt.id}`))).toEqual([
      'prompt:a',
      'photo2',
      'voice:a',
      'photo3',
      'prompt:b',
    ]);
  });

  it('drops a prompt with a blank answer but keeps its voice', () => {
    const story = toPublicStoryProfile(
      publicProfile('1', { photos: [], prompts: [prompt('a', { answer: '  ', voiceUrl: 'v' })] }),
    );
    expect(buildStoryItems(story).map((i) => i.kind)).toEqual(['voice']);
  });
});

describe('buildFacts', () => {
  it('lists earned badges once, leaving verified to the hero and gender to Basics', () => {
    const story = toPublicStoryProfile(publicProfile('1', { gender: 'WOMAN', badges: ['verified', 'lady', 'lady'] }));
    expect(buildFacts(story)).toEqual(['Lady']);
    expect(genderLabel('WOMAN')).toBe('Woman');
    expect(genderLabel(null)).toBeNull();
  });

  it('is empty without facts', () => {
    expect(buildFacts(toPublicStoryProfile(publicProfile('1')))).toEqual([]);
  });
});

describe('whyYouTwo', () => {
  const them = {
    datingMode: 'LONG_TERM',
    badges: ['verified'],
    prompts: [prompt('a'), prompt('b'), prompt('c')],
  };

  it('is empty when the viewer is unknown', () => {
    expect(whyYouTwo(null, them)).toEqual([]);
  });

  it('is empty when nothing is shared (the card hides)', () => {
    expect(whyYouTwo({ datingMode: 'CASUAL', verified: false, promptQuestionIds: [] }, them)).toEqual([]);
  });

  it('names the shared intention and verification, and leaves out shared prompt questions when something is stronger', () => {
    const reasons = whyYouTwo(
      { datingMode: 'LONG_TERM', verified: true, promptQuestionIds: ['q-a', 'q-b', 'q-c'] },
      them,
    );
    expect(reasons.map((r) => r.text)).toEqual([
      "You're both looking for: Long-term relationship",
      "You're both verified",
    ]);
  });

  it('falls back to one shared prompt question only when nothing else is shared', () => {
    const reasons = whyYouTwo(
      { datingMode: 'CASUAL', verified: false, promptQuestionIds: ['q-b', 'q-c'] },
      them,
    );
    expect(reasons.map((r) => r.text)).toEqual(['You both answered "Question b"']);
  });

  it('does not call someone verified when only one of you is', () => {
    expect(whyYouTwo({ datingMode: null, verified: true, promptQuestionIds: [] }, { ...them, badges: [] })).toEqual([]);
  });
});

describe('like target helpers', () => {
  it('counts and limits by code point, not UTF-16 unit', () => {
    const emojis = '😀'.repeat(NOTE_MAX + 5);
    expect(countCodePoints(emojis)).toBe(NOTE_MAX + 5);
    expect(countCodePoints(limitCodePoints(emojis))).toBe(NOTE_MAX);
    expect(limitCodePoints('short')).toBe('short');
  });

  it('maps a target to the like content', () => {
    expect(targetContent({ kind: 'profile' })).toEqual({});
    expect(targetContent({ kind: 'photo', id: 'x', url: 'u', label: 'l' })).toEqual({ targetType: 'photo', targetId: 'x' });
    expect(targetContent({ kind: 'voice', id: 'v', question: 'q' })).toEqual({ targetType: 'voice', targetId: 'v' });
  });

  it('titles the sheet by what is liked', () => {
    expect(likeSheetTitle({ kind: 'profile' }, 'Mila')).toBe('Like Mila');
    expect(likeSheetTitle({ kind: 'prompt', id: 'p', question: 'q', answer: 'a' }, 'Mila')).toBe('Reply to Mila');
  });
});
