import { describe, expect, it } from 'vitest';
import witnesses from '../../shared/puzzles/witnesses.json';
import type { Action } from '../../shared/engine/types';
import { CATALOG } from '../../shared/puzzles/index';
import { pickDaily } from '../../shared/puzzles/daily';
import { verifySubmission } from './verify';

const daily = pickDaily(CATALOG, '2026-11-29');
const witness = (witnesses as Record<string, { witness: Action[] }>)[
  CATALOG[0]!.id
]!.witness;

describe('verifySubmission', () => {
  it('accepts a valid finished log and derives score server-side', () => {
    const r = verifySubmission(
      daily.puzzle,
      {
        dailyId: daily.dailyId,
        rulesetVersion: '1',
        actions: witness,
        score: 99999,
      },
      { requireFinished: true }
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.score).toBeLessThan(99999);
      expect(r.value.firstCompletionMoves).toBeGreaterThan(0);
    }
  });
  it('rejects tampering, wrong puzzle/ruleset, unfinished and trailing actions', () => {
    const base = { dailyId: daily.dailyId, rulesetVersion: '1' };
    const bad = (body: unknown) =>
      verifySubmission(daily.puzzle, body, { requireFinished: true }).ok;
    expect(bad({ ...base, actions: witness.slice(0, -1) })).toBe(false);
    expect(bad({ ...base, actions: [...witness, { type: 'FINISH' }] })).toBe(
      false
    );
    expect(
      bad({ ...base, dailyId: 'daily-2026-11-30', actions: witness })
    ).toBe(false);
    expect(bad({ ...base, rulesetVersion: '0', actions: witness })).toBe(false);
    expect(bad({ ...base, actions: 'nope' })).toBe(false);
    expect(
      bad({ ...base, actions: [{ type: 'ROLL', dieId: 'zz', direction: 'N' }] })
    ).toBe(false);
    expect(bad(null)).toBe(false);
    // drafts may be unfinished
    expect(
      verifySubmission(
        daily.puzzle,
        { ...base, actions: witness.slice(0, 3) },
        { requireFinished: false }
      ).ok
    ).toBe(true);
  });
});

describe('💡 hint penalty', () => {
  const p = daily.puzzle;
  const log = witness;
  const base = (() => {
    const v = verifySubmission(
      p,
      { dailyId: daily.dailyId, rulesetVersion: '1', actions: log },
      { requireFinished: true }
    );
    if (!v.ok) throw new Error(v.error.message);
    return v.value.score;
  })();
  it('takes 10 points per hint and records how many', () => {
    const v = verifySubmission(
      p,
      { dailyId: daily.dailyId, rulesetVersion: '1', actions: log, hints: 3 },
      { requireFinished: true }
    );
    expect(v.ok && v.value.score).toBe(base - 30);
    expect(v.ok && v.value.hints).toBe(3);
  });
  it('no hints, or a bad value, costs nothing', () => {
    for (const hints of [undefined, 0, -2, 1.5, 'x', 5000]) {
      const v = verifySubmission(
        p,
        { dailyId: daily.dailyId, rulesetVersion: '1', actions: log, hints },
        { requireFinished: true }
      );
      expect(v.ok && v.value.score).toBe(base);
      expect(v.ok && v.value.hints).toBe(0);
    }
  });
  it('never goes below zero', () => {
    const v = verifySubmission(
      p,
      { dailyId: daily.dailyId, rulesetVersion: '1', actions: log, hints: 999 },
      { requireFinished: true }
    );
    expect(v.ok && v.value.score).toBe(0);
  });
});
