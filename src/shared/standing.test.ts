import { describe, expect, it } from 'vitest';
import { standing } from './standing';

describe('standing (percentile view)', () => {
  it('20 people tied at the top of 1000 are each Top 2%, not Top 0.1%', () => {
    const scores = [
      ...Array(20).fill(300),
      ...Array.from({ length: 980 }, (_, i) => 100 + (i % 150)),
    ];
    const s = standing(scores, 300);
    expect(s.total).toBe(1000);
    expect(s.topPct).toBe(2);
    expect(s.beatPct).toBe(98);
    expect(s.tiedWithYou).toBe(19);
    expect(s.bins.at(-1)!.mine).toBe(true);
    expect(s.bins.reduce((n, b) => n + b.count, 0)).toBe(1000);
  });
  it('lowest score: beat 0%, Top 100%; everyone tied: one bin', () => {
    expect(standing([10, 20, 30], 10)).toMatchObject({
      beatPct: 0,
      topPct: 100,
    });
    const all = standing(Array(40).fill(150), 150);
    expect(all).toMatchObject({ topPct: 100, beatPct: 0, tiedWithYou: 39 });
    expect(all.bins).toHaveLength(1);
  });
});
