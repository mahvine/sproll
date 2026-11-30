import { describe, expect, it } from 'vitest';
import witnesses from './witnesses.json';
import type { Action } from '../engine/types';
import { pickDaily } from './daily';
import { CATALOG, LEVELS } from './index';
import { levelId, parseLevelId } from './daily';
import { checkWitness, validatePuzzle } from './validate';
import { SLACK, playWithHints } from '../../../tools/scripts/budget';

const w = witnesses as Record<string, { witness: Action[] }>;
const witnessOf = (id: string): Action[] => w[id]!.witness;

describe('published puzzles', () => {
  for (const p of [...CATALOG, ...LEVELS]) {
    it(`${p.id} is valid and its witness completes within budget`, () => {
      expect(validatePuzzle(p)).toEqual([]);
      const c = checkWitness(p, w[p.id]!.witness);
      expect(c.ok).toBe(true);
    });
  }
  it('budgets are tight: exactly the tier slack over the reference path', () => {
    for (const p of [...CATALOG, ...LEVELS]) {
      const rolls = witnessOf(p.id).filter((a) => a.type === 'ROLL').length;
      expect(p.moveBudget - rolls, p.id).toBe(SLACK[p.difficulty ?? 1]);
    }
  });
  it('following the in-game 💡 hint from the start finishes every board within its budget', () => {
    // the hint follows the verified solution, exactly as the server sends it to the client
    for (const p of [...CATALOG, ...LEVELS])
      expect(
        playWithHints(p, p.moveBudget, true, 1500, witnessOf(p.id)),
        p.id
      ).not.toBeNull();
  }, 300_000);
  it('level pack: 30 levels ramping easy to hard, ids round-trip', () => {
    expect(LEVELS).toHaveLength(30);
    const tiers = LEVELS.map((p) => p.difficulty ?? 0);
    expect([...tiers].sort((a, b) => a - b)).toEqual(tiers); // never gets easier
    expect(tiers[0]).toBe(1);
    expect(tiers[29]).toBe(4);
    expect(parseLevelId(levelId(7))).toBe(7);
    expect(parseLevelId('daily-2026-11-29')).toBeNull();
  });
  it('daily pick is deterministic, cycles, and flags repeats', () => {
    const a = pickDaily(CATALOG, '2026-11-29');
    expect(a.number).toBe(1);
    expect(a.repeat).toBe(false);
    expect(a.puzzle.id).toBe('daily-2026-11-29');
    // 49 puzzles = seven whole weeks: day 50 is the first repeat, on the same weekday
    const later = pickDaily(CATALOG, '2027-01-17');
    expect(later.number).toBe(50);
    expect(later.repeat).toBe(true);
    expect(later.puzzle.initialDice).toEqual(a.puzzle.initialDice);
  });
});
