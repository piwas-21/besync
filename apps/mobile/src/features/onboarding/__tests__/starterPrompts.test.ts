import type { Prompt, PromptCategory, PromptCategoryGroup } from '../../../api/prompts';
import { STARTER_MAX, STARTER_PER_CATEGORY, buildStarterPrompts } from '../starterPrompts';

const prompt = (id: string, category: PromptCategory, sortOrder: number, isActive = true): Prompt => ({
  id,
  text: `Question ${id}`,
  category,
  sortOrder,
  isActive,
});

const group = (category: PromptCategory, prompts: Prompt[]): PromptCategoryGroup => ({
  category,
  label: category,
  emoji: '',
  prompts,
});

describe('buildStarterPrompts', () => {
  it('takes the first two active prompts of each category in a fixed order, whatever order the server sends', () => {
    const categories = [
      group('SOUL_WINDOW', [prompt('s1', 'SOUL_WINDOW', 1)]),
      group('LIGHT_FUN', [
        prompt('l3', 'LIGHT_FUN', 3),
        prompt('l1', 'LIGHT_FUN', 1),
        prompt('lx', 'LIGHT_FUN', 0, false),
        prompt('l2', 'LIGHT_FUN', 2),
      ]),
      group('INTENTIONS', [prompt('i1', 'INTENTIONS', 1)]),
    ];
    expect(buildStarterPrompts(categories).map((p) => p.id)).toEqual(['l1', 'l2', 'i1', 's1']);
  });

  it('is short: never more than the cap, so nobody faces a wall of questions', () => {
    const many = (['LIGHT_FUN', 'INTENTIONS', 'VALUES_BELIEFS', 'LIFESTYLE', 'SOUL_WINDOW'] as const).map((c) =>
      group(c, Array.from({ length: 10 }, (_, i) => prompt(`${c}${i}`, c, i))),
    );
    const starters = buildStarterPrompts(many);
    expect(starters).toHaveLength(STARTER_MAX);
    expect(STARTER_PER_CATEGORY).toBe(2);
  });

  it('keeps an unknown category after the known ones and copes with an empty catalogue', () => {
    const other = group('FUTURE' as PromptCategory, [prompt('f1', 'FUTURE' as PromptCategory, 1)]);
    const known = group('LIGHT_FUN', [prompt('l1', 'LIGHT_FUN', 1)]);
    expect(buildStarterPrompts([other, known]).map((p) => p.id)).toEqual(['l1', 'f1']);
    expect(buildStarterPrompts([])).toEqual([]);
  });
});
