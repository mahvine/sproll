import { describe, expect, it } from 'vitest';
import {
  GROWABLES,
  commentLine,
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
  it('writes a playful line with no stats', () => {
    expect(commentLine('🐣', 3, 'k')).toBe(
      '🐣🐣🐣 Three chicks hatched in my garden. What should I grow for them?'
    );
    expect(commentLine('🐸', 1, 'k')).toMatch(/^🐸 One frog hopped in/);
    for (const e of Object.keys(GROWABLES)) {
      const line = commentLine(e, 2, 'k');
      expect(line).toMatch(/\?$/);
      expect(line).not.toMatch(/★|🎲\d|✨\d/);
    }
    expect(commentLine(undefined, 0, 'k')).toMatch(/^🌱 .*\?$/);
    expect(commentLine(undefined, 2, 'k')).toMatch(/^🌱 .*\?$/);
  });
});
