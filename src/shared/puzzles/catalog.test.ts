import { describe, expect, it } from 'vitest';
import witnesses from './witnesses.json';
import type { Action } from '../engine/types';
import { RULESET_V1, applyAction, createInitialState } from '../engine/index';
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
  it('level pack: 300 levels ramping easy to hard, ids round-trip', () => {
    expect(LEVELS).toHaveLength(300);
    LEVELS.forEach((p, i) => expect(p.id).toBe(levelId(i + 1)));
    // the first 30 (no ice) and 31–300 (ice) each never get easier
    for (const part of [LEVELS.slice(0, 30), LEVELS.slice(30)]) {
      const tiers = part.map((p) => p.difficulty ?? 0);
      expect([...tiers].sort((a, b) => a - b)).toEqual(tiers);
      expect(tiers[0]).toBe(1);
      expect(tiers.at(-1)).toBe(4);
    }
    expect(parseLevelId(levelId(7))).toBe(7);
    expect(parseLevelId(levelId(300))).toBe(300);
    expect(parseLevelId('daily-2026-11-29')).toBeNull();
  });
  it('special ground: none in dailies #1–8 or levels 1–30; dailies random from #9; levels ice 31–90, mud 91–150, goo 151–210, two kinds 211–300; never three', () => {
    const has = (p: (typeof LEVELS)[number]) => ({
      ice: (p.iceCells?.length ?? 0) > 0,
      mud: (p.mudCells?.length ?? 0) > 0,
      fire: (p.fireCells?.length ?? 0) > 0,
    });
    for (const p of [...CATALOG.slice(0, 8), ...LEVELS.slice(0, 30)])
      expect(has(p)).toEqual({ ice: false, mud: false, fire: false });
    // dailies from #9 (Dec 7): ground picked at random per day; #9 is ice
    // and #11 is mud (so judges meet both early); goo only on medium+ days
    const later = CATALOG.slice(8);
    expect(has(later[0]!)).toEqual({ ice: true, mud: false, fire: false });
    expect(has(later[2]!)).toEqual({ ice: false, mud: true, fire: false });
    for (const p of later)
      if (has(p).fire)
        expect(p.difficulty ?? 0, p.id).toBeGreaterThanOrEqual(2);
    const plain = later.filter((p) => !Object.values(has(p)).some(Boolean));
    expect(plain.length).toBeGreaterThanOrEqual(8); // plenty of plain days
    expect(plain.length).toBeLessThan(later.length / 2);
    for (const kind of ['ice', 'mud', 'fire'] as const)
      expect(
        later.some((p) => has(p)[kind]),
        kind
      ).toBe(true);
    LEVELS.slice(30).forEach((p, k) => {
      const n = k + 31;
      const g = has(p);
      if (n <= 90)
        expect(g, p.id).toEqual({ ice: true, mud: false, fire: false });
      else if (n <= 150) expect([g.mud, g.fire], p.id).toEqual([true, false]);
      else if (n <= 210) expect([g.mud, g.fire], p.id).toEqual([false, true]);
      else expect(Object.values(g).filter(Boolean), p.id).toHaveLength(2);
    });
    // never all three kinds in one puzzle (dailies or levels)
    for (const p of [...CATALOG, ...LEVELS])
      expect(Object.values(has(p)).filter(Boolean).length, p.id).toBeLessThan(
        3
      );
  });
  it('wherever there is ice, the verified solution slides on it; some use fire to clear a die', () => {
    let burners = 0;
    for (const p of LEVELS.slice(30)) {
      let s = createInitialState({ ...p, moveBudget: 999 });
      let slides = 0;
      for (const a of witnessOf(p.id)) {
        const before =
          a.type === 'ROLL' ? s.dice.find((d) => d.id === a.dieId) : undefined;
        const r = applyAction(s, { ...p, moveBudget: 999 }, RULESET_V1, a);
        if (!r.ok) throw new Error(`${p.id}: ${r.error.message}`);
        s = r.value;
        const after = before
          ? s.dice.find((d) => d.id === before.id)
          : undefined;
        if (
          before &&
          after &&
          Math.abs(after.x - before.x) + Math.abs(after.y - before.y) > 1
        )
          slides++;
      }
      if (p.iceCells?.length) expect(slides, p.id).toBeGreaterThan(0);
      // burning is only ever on a fire cell, and the garden still finishes
      for (const b of s.burned ?? [])
        expect(
          p.fireCells?.some((c) => c.x === b.x && c.y === b.y),
          p.id
        ).toBe(true);
      expect(s.status, p.id).toBe('FINISHED');
      if (s.burned?.length) burners++;
    }
    // fire is sometimes a tool (roll a spare die in to clear the way), not only a hazard
    expect(burners).toBeGreaterThan(0);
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
