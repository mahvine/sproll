import { describe, expect, it } from 'vitest';
import {
  decodeChallenge,
  encodeChallenge,
  pickResultAction,
} from './resultAction';

describe('result card action slot', () => {
  const base = {
    key: 'daily-2026-12-01:200',
    canChallenge: true,
    greatRound: false,
    canSubscribe: true,
    hasPrevious: true,
  };
  it('only picks eligible actions, and is stable for the same result', () => {
    expect(pickResultAction(base)).toBe(pickResultAction(base));
    expect(
      pickResultAction({ ...base, canChallenge: false, canSubscribe: false })
    ).toBe('previous');
    expect(
      pickResultAction({
        ...base,
        canChallenge: false,
        canSubscribe: false,
        hasPrevious: false,
      })
    ).toBeNull();
  });
  it('varies across results and covers all three', () => {
    const seen = new Set(
      Array.from({ length: 60 }, (_, i) =>
        pickResultAction({ ...base, key: `k${i}` })
      )
    );
    expect(seen).toEqual(new Set(['challenge', 'subscribe', 'previous']));
  });
  it('favours the previous garden when there is one', () => {
    const picks = Array.from({ length: 400 }, (_, i) =>
      pickResultAction({ ...base, key: `k${i}`, canComment: true })
    );
    expect(picks.filter((a) => a === 'previous').length).toBeGreaterThan(200);
    expect(picks).toContain('comment');
  });
  it('offers comment, challenge or subscribe once recent gardens are done', () => {
    const seen = new Set(
      Array.from({ length: 60 }, (_, i) =>
        pickResultAction({
          ...base,
          key: `k${i}`,
          hasPrevious: false,
          canComment: true,
        })
      )
    );
    expect(seen).toEqual(new Set(['challenge', 'subscribe', 'comment']));
  });
});

describe('challenge links', () => {
  it('round-trips and only applies to the same puzzle', () => {
    const raw = encodeChallenge({
      by: 'fern',
      score: 295,
      id: 'daily-2026-12-01',
    });
    expect(decodeChallenge(raw, 'daily-2026-12-01')).toEqual({
      by: 'fern',
      score: 295,
      id: 'daily-2026-12-01',
    });
    expect(decodeChallenge(raw, 'daily-2026-12-02')).toBeNull();
    expect(decodeChallenge('not json', 'x')).toBeNull();
    expect(decodeChallenge(undefined, 'x')).toBeNull();
  });
});
