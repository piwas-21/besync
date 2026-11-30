import type { DiscoveryProfile } from '../../api/discover';
import type { PublicProfile, PublicProfilePrompt } from '../../api/profile';
import type { PublicProfileDetails } from '../profileDetails/types';

export interface StoryPhotoData {
  /** Needed for a photo like; absent on servers that predate T-069. */
  id?: string;
  url: string;
}

/** What the story shows, whether it came from the feed alone or from the full public profile. */
export interface StoryProfile {
  id: string;
  displayName: string;
  age: number;
  gender: string | null;
  bio: string | null;
  datingMode: string | null;
  badges: readonly string[];
  /** Primary photo first, the rest by order. */
  photos: readonly StoryPhotoData[];
  prompts: readonly PublicProfilePrompt[];
  /** Profile details v1; `{}` on a server that predates them. */
  details: PublicProfileDetails;
  /** Rounded public distance (0 = under 1 km, 100 = 100+); null when the server sent none. */
  distanceKm: number | null;
}

export type StoryItem =
  | { kind: 'photo'; photo: StoryPhotoData; /** 1-based position among all photos. */ position: number }
  | { kind: 'prompt'; prompt: PublicProfilePrompt }
  | { kind: 'voice'; prompt: PublicProfilePrompt };

interface OrderablePhoto {
  id?: string;
  url: string;
  isPrimary: boolean;
  order: number;
}

/** Primary photo first, then the others by their order. Never mutates the input. */
export function orderPhotos(photos: readonly OrderablePhoto[]): StoryPhotoData[] {
  const byOrder = [...photos].sort((a, b) => a.order - b.order);
  const primary = byOrder.find((p) => p.isPrimary) ?? byOrder[0];
  const ordered = primary ? [primary, ...byOrder.filter((p) => p !== primary)] : [];
  return ordered.map((p) => (p.id ? { id: p.id, url: p.url } : { url: p.url }));
}

/** The public profile wins when it has loaded; until then the feed card is enough for the hero. */
export function toStoryProfile(feed: DiscoveryProfile, detail: PublicProfile | null): StoryProfile {
  const source = detail ?? feed;
  return {
    id: feed.id,
    displayName: source.displayName,
    age: source.age,
    gender: source.gender,
    bio: source.bio,
    datingMode: source.datingMode,
    badges: source.badges,
    photos: orderPhotos(source.photos),
    prompts: detail ? [...detail.prompts].sort((a, b) => a.order - b.order) : [],
    details: { ...(source.details ?? feed.details ?? {}) },
    distanceKm: source.distanceKm ?? feed.distanceKm ?? null,
  };
}

export function toPublicStoryProfile(profile: PublicProfile): StoryProfile {
  return {
    id: profile.id,
    displayName: profile.displayName,
    age: profile.age,
    gender: profile.gender,
    bio: profile.bio,
    datingMode: profile.datingMode,
    badges: profile.badges,
    photos: orderPhotos(profile.photos),
    prompts: [...profile.prompts].sort((a, b) => a.order - b.order),
    details: { ...(profile.details ?? {}) },
    distanceKm: profile.distanceKm ?? null,
  };
}

/**
 * The body of the story below the hero: a prompt, then a photo, then a prompt... so the page
 * never shows two walls of the same kind. A prompt with a voice answer is followed by its voice.
 */
export function buildStoryItems(profile: StoryProfile): StoryItem[] {
  const promptItems: StoryItem[] = profile.prompts.flatMap((prompt): StoryItem[] => [
    ...(prompt.answer.trim() ? [{ kind: 'prompt' as const, prompt }] : []),
    ...(prompt.voiceUrl ? [{ kind: 'voice' as const, prompt }] : []),
  ]);
  const photoItems: StoryItem[] = profile.photos
    .slice(1)
    .map((photo, i) => ({ kind: 'photo' as const, photo, position: i + 2 }));

  const out: StoryItem[] = [];
  const longest = Math.max(promptItems.length, photoItems.length);
  for (let i = 0; i < longest; i += 1) {
    if (promptItems[i]) out.push(promptItems[i]);
    if (photoItems[i]) out.push(photoItems[i]);
  }
  return out;
}

const humanize = (value: string): string => {
  const words = value.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** "Woman": the gender as a readable word, or null. It is a Basics chip, never a lone chip. */
export function genderLabel(gender: string | null): string | null {
  return gender ? humanize(gender) : null;
}

/** Earned badges as short facts (verified lives on the hero). */
export function buildFacts(profile: StoryProfile): string[] {
  const facts = profile.badges.filter((b) => b !== 'verified').map(humanize);
  return facts.filter((fact, i) => facts.indexOf(fact) === i);
}
