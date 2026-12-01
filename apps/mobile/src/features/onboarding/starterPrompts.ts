import type { Prompt, PromptCategoryGroup } from '../../api/prompts';

/** Categories in the order their starter prompts are offered: light first, then what matters. */
const CATEGORY_ORDER = ['LIGHT_FUN', 'INTENTIONS', 'VALUES_BELIEFS', 'LIFESTYLE', 'SOUL_WINDOW'] as const;

export const STARTER_PER_CATEGORY = 2;
export const STARTER_MAX = 9;

/**
 * A short starter list from the prompt catalogue: the first two active prompts of each category in a
 * fixed order, so nobody faces a wall of 50 questions. The full catalogue stays in the profile editor.
 */
export function buildStarterPrompts(categories: readonly PromptCategoryGroup[]): Prompt[] {
  const byCategory = new Map(categories.map((group) => [group.category, group]));
  const ordered = [
    ...CATEGORY_ORDER.flatMap((key) => (byCategory.has(key) ? [byCategory.get(key)!] : [])),
    ...categories.filter((group) => !(CATEGORY_ORDER as readonly string[]).includes(group.category)),
  ];
  return ordered
    .flatMap((group) =>
      group.prompts
        .filter((prompt) => prompt.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .slice(0, STARTER_PER_CATEGORY),
    )
    .slice(0, STARTER_MAX);
}
