/**
 * The onboarding progress on this device, per account: the step the person is on and the draft of
 * their answers. It lets an app kill resume where the person left off, and it is how Discover knows
 * setup is not finished. Best effort: a failed read means "no saved progress", a failed write is
 * ignored (the flow still works from memory). Cleared when the person finishes.
 */

import { storage } from '../../utils/storage';
import {
  EMPTY_DRAFT,
  MAX_ANSWER_LENGTH,
  PROMPT_SLOTS,
  STEPS,
  type OnboardingDraft,
  type PromptDraft,
  type StepKey,
} from './model';

const KEY_PREFIX = 'besync.onboarding.v1.';
export const onboardingKeyFor = (userId: string): string => `${KEY_PREFIX}${userId}`;

export interface SavedOnboarding {
  step: StepKey;
  draft: OnboardingDraft;
}

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '');

function cleanPrompt(raw: unknown): PromptDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const promptId = text(source.promptId, 80);
  if (!promptId) return null;
  return { promptId, text: text(source.text, 300), answer: text(source.answer, MAX_ANSWER_LENGTH) };
}

/** Keeps only well-formed values, so an old or hand-edited entry never breaks a step. */
export function sanitizeDraft(raw: unknown): OnboardingDraft {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_DRAFT;
  const s = raw as Record<string, unknown>;
  const prompts = Array.isArray(s.prompts) ? s.prompts : [];
  const height = typeof s.heightCm === 'number' && Number.isFinite(s.heightCm) ? Math.round(s.heightCm) : null;
  const count = typeof s.photoCount === 'number' && s.photoCount >= 0 ? Math.floor(s.photoCount) : 0;
  return {
    displayName: text(s.displayName, 60),
    birthDay: text(s.birthDay, 2),
    birthMonth: text(s.birthMonth, 2),
    birthYear: text(s.birthYear, 4),
    gender: text(s.gender, 30),
    datingMode: text(s.datingMode, 30),
    photoCount: count,
    prompts: Array.from({ length: PROMPT_SLOTS }, (_, i) => cleanPrompt(prompts[i])),
    heightCm: height,
    homeCity: text(s.homeCity, 80),
    kidsWants: typeof s.kidsWants === 'string' && s.kidsWants ? s.kidsWants.slice(0, 40) : null,
  };
}

const isStepKey = (value: unknown): value is StepKey => STEPS.some((step) => step.key === value);

/** The saved progress of this account, or null (nothing saved, unreadable, or not this format). */
export async function loadOnboarding(userId: string): Promise<SavedOnboarding | null> {
  try {
    const raw = await storage.getItem(onboardingKeyFor(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const { step, draft } = parsed as { step?: unknown; draft?: unknown };
    if (!isStepKey(step)) return null;
    return { step, draft: sanitizeDraft(draft) };
  } catch {
    return null;
  }
}

export async function saveOnboarding(userId: string, saved: SavedOnboarding): Promise<void> {
  try {
    await storage.setItem(onboardingKeyFor(userId), JSON.stringify(saved));
  } catch {
    // Not critical: the flow keeps working from memory.
  }
}

export async function clearOnboarding(userId: string): Promise<void> {
  try {
    await storage.deleteItem(onboardingKeyFor(userId));
  } catch {
    // Not critical.
  }
}

/** True when this account started setup on this device and has not finished it. */
export async function hasUnfinishedOnboarding(userId: string): Promise<boolean> {
  return (await loadOnboarding(userId)) !== null;
}

/**
 * Writes the latest value only: while a write is running newer values replace each other, so fast
 * typing never queues a write per key and an older value never lands after a newer one.
 */
export function createLatestWriter<T>(write: (value: T) => Promise<void>): (value: T) => Promise<void> {
  let running: Promise<void> | null = null;
  let next: { value: T } | null = null;
  // Calls itself for the next value, so writes stay one at a time. `running` is cleared in the same
  // synchronous step that finds nothing left: a value can never arrive in between and be lost.
  const drain = async (): Promise<void> => {
    if (!next) {
      running = null;
      return;
    }
    const { value } = next;
    next = null;
    await write(value).catch(() => undefined);
    return drain();
  };
  return (value: T) => {
    next = { value };
    running ??= drain();
    return running;
  };
}
