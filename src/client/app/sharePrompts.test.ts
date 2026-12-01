import { describe, expect, it } from 'vitest';
import { ALL_PROMPTS, pickPrompt } from './sharePrompts';

describe('share prompts', () => {
  it('has 50 yes/no questions, all distinct', () => {
    expect(ALL_PROMPTS).toHaveLength(50);
    expect(new Set(ALL_PROMPTS).size).toBe(50);
    for (const p of ALL_PROMPTS)
      expect(p.trim().endsWith('?') || p.includes('?'), p).toBe(true);
  });
  it('is stable for the same result and fits the mood', () => {
    const base = {
      key: 'daily-2026-12-01:200',
      improved: false,
      rank: null,
      synergy: 0,
      belowAverage: false,
    };
    expect(pickPrompt(base)).toBe(pickPrompt(base));
    expect(pickPrompt({ ...base, improved: true })).toMatch(
      /best|record|outgrew|high score|Nothing has grown/i
    );
  });
});
