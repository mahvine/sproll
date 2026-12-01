import { describe, expect, it } from 'vitest';
import {
  GROWABLES,
  WORDS_MAX,
  cleanWords,
  commentEmoji,
  commentQuestion,
  growableChoices,
  isGrowable,
} from './growables';

describe('growables', () => {
  it('offers 8 distinct, valid choices, stable for the same result', () => {
    const a = growableChoices('daily-2026-12-01:180');
    expect(a).toHaveLength(8);
    expect(new Set(a).size).toBe(8);
    for (const e of a) expect(isGrowable(e)).toBe(true);
    expect(growableChoices('daily-2026-12-01:180')).toEqual(a);
    expect(growableChoices('daily-2026-12-02:150')).not.toEqual(a);
  });
  it('only accepts emoji from the list', () => {
    expect(isGrowable('🐣')).toBe(true);
    expect(isGrowable('hello')).toBe(false);
    expect(isGrowable('toString')).toBe(false);
    expect(isGrowable(undefined)).toBe(false);
  });
  it('asks the player a playful question about what grew', () => {
    expect(commentQuestion('🐣', 3, 'k')).toBe(
      'Three chicks hatched! What will you grow for them?'
    );
    expect(commentQuestion('🐸', 1, 'k')).toMatch(/^One frog hopped in!/);
    for (const e of Object.keys(GROWABLES))
      expect(commentQuestion(e, 2, 'k')).toMatch(/\?$/);
    expect(commentQuestion(undefined, 0, 'k')).toMatch(/\?$/);
    expect(commentQuestion(undefined, 2, 'k')).toMatch(/\?$/);
  });
  it('leads the comment with one emoji per leftover die, or a seedling', () => {
    expect(commentEmoji('🐣', 3)).toBe('🐣🐣🐣');
    expect(commentEmoji('🐣', 9)).toBe('🐣'.repeat(6));
    expect(commentEmoji(undefined, 2)).toBe('🌱');
    expect(commentEmoji('🐣', 0)).toBe('🌱');
    expect(commentEmoji('💩', 2)).toBe('🌱');
  });
  it("keeps the player's words tidy and link-free", () => {
    expect(cleanWords('  a corn field, obviously  ')).toBe(
      'a corn field, obviously'
    );
    expect(cleanWords('one\n\n\n\n\ntwo')).toBe('one\n\ntwo');
    expect(cleanWords('')).toBeNull();
    expect(cleanWords('   ')).toBeNull();
    expect(cleanWords(42)).toBeNull();
    expect(cleanWords('x'.repeat(WORDS_MAX + 1))).toBeNull();
    expect(cleanWords('see https://example.com')).toBeNull();
    expect(cleanWords('go to spam.com now')).toBeNull();
    expect(cleanWords('[click](x)')).toBeNull();
    expect(cleanWords('Jam, obviously. Also: frogs.')).toBe(
      'Jam, obviously. Also: frogs.'
    );
  });
});
