import { describe, expect, it } from 'vitest';
import witnesses from '../../../tools/witnesses.json';
import type { Action } from '../engine/types';
import { pickDaily } from './daily';
import { CATALOG } from './index';
import { checkWitness, validatePuzzle } from './validate';
import { SLACK } from '../../../tools/scripts/budget';

const w = witnesses as Record<string, { witness: Action[] }>;
const witnessOf = (id: string): Action[] => w[id]!.witness;

describe('published puzzles', () => {
  for (const p of CATALOG) {
    it(`${p.id} is valid and its witness completes within budget`, () => {
      expect(validatePuzzle(p)).toEqual([]);
      const c = checkWitness(p, w[p.id]!.witness);
      expect(c.ok).toBe(true);
    });
  }
  it('budgets are tight: slack over the reference path matches the difficulty tier', () => {
    for (const p of CATALOG) {
      const rolls = witnessOf(p.id).filter((a) => a.type === 'ROLL').length;
      expect(p.moveBudget - rolls, p.id).toBe(SLACK[p.difficulty ?? 1]);
    }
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
