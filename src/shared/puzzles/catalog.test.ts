import { describe, expect, it } from 'vitest';
import witnesses from '../../../tools/witnesses.json';
import type { Action } from '../engine/types';
import { pickDaily } from './daily';
import { CATALOG } from './index';
import { checkWitness, validatePuzzle } from './validate';
import { playWithHints } from '../../../tools/scripts/budget';

const w = witnesses as Record<string, { witness: Action[] }>;

describe('published puzzles', () => {
  for (const p of CATALOG) {
    it(`${p.id} is valid and its witness completes within budget`, () => {
      expect(validatePuzzle(p)).toEqual([]);
      const c = checkWitness(p, w[p.id]!.witness);
      expect(c.ok).toBe(true);
    });
  }
  it('following the in-game hint finishes every board within its real budget', () => {
    for (const p of CATALOG) {
      const log = playWithHints(p, p.moveBudget, true);
      expect(log, p.id).not.toBeNull();
      expect(checkWitness(p, log!).ok, p.id).toBe(true);
    }
  });
  it('daily pick is deterministic, cycles, and flags repeats', () => {
    const a = pickDaily(CATALOG, '2026-11-29');
    expect(a.number).toBe(1);
    expect(a.repeat).toBe(false);
    expect(a.puzzle.id).toBe('daily-2026-11-29');
    const later = pickDaily(CATALOG, '2026-12-13');
    expect(later.number).toBe(15);
    expect(later.repeat).toBe(true);
    expect(later.puzzle.initialDice).toEqual(a.puzzle.initialDice);
  });
});
