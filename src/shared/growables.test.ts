import { describe, expect, it } from 'vitest';
import {
  GROWABLES,
  WORDS_MAX,
  cleanEmoji,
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
    expect(commentEmoji('hi', 2)).toBe('🌱');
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
  it('accepts any single emoji the player types, nothing else', () => {
    for (const e of ['🦄', ' 🐙 ', '❤️', '👩🏽‍🌾', '🏳️‍🌈', '🇵🇭', '👍🏿', '#️⃣', '🏴󠁧󠁢󠁳󠁣󠁴󠁿'])
      expect(cleanEmoji(e)).toBe(e.trim());
    for (const e of [
      '',
      'a',
      'hi',
      '5',
      '🦄🦄',
      '🦄 hi',
      ':)',
      'www',
      '🇵',
      undefined,
      7,
    ])
      expect(cleanEmoji(e)).toBeNull();
  });
  it('asks openly about an emoji with no script', () => {
    expect(commentQuestion('🦄', 2, 'k')).toBe(
      "Two 🦄 showed up in your garden! What's their story?"
    );
    expect(commentEmoji('🦄', 2)).toBe('🦄🦄');
  });
});
