import { describe, expect, it } from 'vitest';
import { nextStreak } from './streak';

describe('play streak', () => {
  it('starts at 1, grows on consecutive days, holds on the same day, resets after a gap', () => {
    let s = nextStreak(null, '2026-12-01');
    expect(s.count).toBe(1);
    s = nextStreak(s, '2026-12-02');
    expect(s.count).toBe(2);
    s = nextStreak(s, '2026-12-02');
    expect(s.count).toBe(2);
    s = nextStreak(s, '2026-12-03');
    expect(s.count).toBe(3);
    s = nextStreak(s, '2026-12-05');
    expect(s.count).toBe(1);
    expect(
      nextStreak({ last: '2026-12-31', count: 4 }, '2027-01-01').count
    ).toBe(5); // across a year boundary
  });
});
