import type { DiscoveryProfile } from '../../../api/discover';
import type { PublicProfile, PublicProfilePrompt } from '../../../api/profile';

export const feedProfile = (id: string, over: Partial<DiscoveryProfile> = {}): DiscoveryProfile => ({
  id,
  displayName: `Person ${id}`,
  age: 30,
  gender: null,
  bio: null,
  datingMode: 'LONG_TERM',
  photos: [
    { id: `${id}-p1`, url: `https://img/${id}-1.jpg`, isPrimary: true, order: 0 },
    { id: `${id}-p2`, url: `https://img/${id}-2.jpg`, isPrimary: false, order: 1 },
  ],
  karmaScore: 0,
  badges: [],
  ...over,
});

export const prompt = (id: string, over: Partial<PublicProfilePrompt> = {}): PublicProfilePrompt => ({
  id,
  answer: `Answer ${id}`,
  order: 0,
  voiceUrl: null,
  voiceDuration: null,
  prompt: { id: `q-${id}`, text: `Question ${id}`, category: 'LIGHT_FUN' },
  ...over,
});

export const publicProfile = (id: string, over: Partial<PublicProfile> = {}): PublicProfile => ({
  id,
  displayName: `Person ${id}`,
  age: 30,
  gender: null,
  bio: null,
  datingMode: 'LONG_TERM',
  photos: [
    { id: `${id}-p1`, url: `https://img/${id}-1.jpg`, isPrimary: true, order: 0 },
    { id: `${id}-p2`, url: `https://img/${id}-2.jpg`, isPrimary: false, order: 1 },
  ],
  prompts: [prompt('a')],
  karmaScore: 0,
  badges: [],
  ...over,
});

export const yourTurnError = (count = 6, cap = 6) => ({
  response: { status: 409, data: { code: 'YOUR_TURN_LIMIT', yourTurnCount: count, cap } },
});

export const pausedError = () => ({ response: { status: 409, data: { code: 'PROFILE_PAUSED' } } });
