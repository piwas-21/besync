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

/** The story below the hero, split around the Lifestyle, Values and Causes cards (T-218). */
export interface StorySections {
  /** Photo, prompt, photo, prompt...; a prompt with a voice answer is followed by its voice. */
  inline: StoryItem[];
  /** Photos that found no prompt to pair with: they come after the cards. */
  trailing: StoryItem[];
}

/**
 * The body of the story below the hero: a photo, then a prompt, then a photo... so the page never
 * shows two walls of the same kind. Prompts left over after the photos run out follow each other;
 * photos left over after the prompts run out go to `trailing`, after the lifestyle cards.
 */
export function buildStorySections(profile: StoryProfile): StorySections {
  const promptGroups: StoryItem[][] = profile.prompts
    .map((prompt): StoryItem[] => [
      ...(prompt.answer.trim() ? [{ kind: 'prompt' as const, prompt }] : []),
      ...(prompt.voiceUrl ? [{ kind: 'voice' as const, prompt }] : []),
    ])
    .filter((group) => group.length > 0);
  const photoItems: StoryItem[] = profile.photos
    .slice(1)
    .map((photo, i) => ({ kind: 'photo' as const, photo, position: i + 2 }));

  const inline: StoryItem[] = [];
  const pairs = Math.min(promptGroups.length, photoItems.length);
  for (let i = 0; i < pairs; i += 1) inline.push(photoItems[i], ...promptGroups[i]);
  inline.push(...promptGroups.slice(pairs).flat());
  return { inline, trailing: photoItems.slice(pairs) };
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
