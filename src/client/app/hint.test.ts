import { describe, expect, it } from 'vitest';
import {
  RULESET_V1,
  applyAction,
  createInitialState,
  deriveObjectives,
  findPlantCandidates,
} from '../../shared/engine/index';
import type { Action, GameState, Puzzle } from '../../shared/engine/types';
import { CATALOG, LEVELS } from '../../shared/puzzles/index';
import witnesses from '../../shared/puzzles/witnesses.json';
import { mergesAfterRoll } from './autoMerge';
import { findHint, guidePlantsHere, shouldUndoToPath } from './hint';
import { legalRolls } from '../../shared/engine/index';

const rules = RULESET_V1;
const W = witnesses as Record<string, { witness: Action[] }>;

const step = (s: GameState, p: Puzzle, a: Action): GameState => {
  const r = applyAction(s, p, rules, a);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const finishIfDone = (s: GameState, p: Puzzle) =>
  s.status === 'ACTIVE' && deriveObjectives(s, p).allMet
    ? step(s, p, { type: 'FINISH' })
    : s;

/** Play a puzzle tapping only what 💡 shows, with the game's auto-merge rule. */
const followHints = (p: Puzzle, guide: readonly Action[]): GameState => {
  let s = createInitialState(p);
  for (let i = 0; i < 100 && s.status === 'ACTIVE'; i++) {
    const h = findHint(s, p, rules, 1500, guide);
    if (h.kind === 'plant') {
      const c = findPlantCandidates(s, p, rules).find(
        (k) => k.dieIds.join() === [...h.dieIds].sort().join()
      );
      if (!c) break;
      s = finishIfDone(
        step(s, p, { type: 'PLANT', dieIds: c.dieIds, target: c.target }),
        p
      );
      continue;
    }
    if (h.kind !== 'roll') break;
    expect(h.sure).toBe(true);
    const before = s;
    s = step(s, p, { type: 'ROLL', dieId: h.dieId, direction: h.direction });
    const onPath = guidePlantsHere(s, p, rules, guide);
    for (const g of mergesAfterRoll(before, s, h.dieId).filter(
      (g) => !onPath || onPath.has(g.dieIds.join('+'))
    ))
      s = step(s, p, {
        type: 'PLANT',
        dieIds: [...g.dieIds].sort(),
        target: g.target,
      });
    s = finishIfDone(s, p);
  }
  return s;
};

describe('💡 from the start', () => {
  it.each([...CATALOG, ...LEVELS].map((p) => [p.id, p] as const))(
    'following only the hint finishes %s',
    (_id, p) => {
      const s = followHints(p, W[p.id]!.witness);
      expect(s.status).toBe('FINISHED');
      expect(s.movesUsed).toBeLessThanOrEqual(p.moveBudget);
    }
  );
});

/**
 * A player's own rolls first, then only 💡: when it points at ↶ they undo
 * (one turn at a time) until it points at a move again.
 */
const detourThenHints = (p: Puzzle, guide: readonly Action[], seed: number) => {
  let r = seed;
  const rand = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  let s = createInitialState(p);
  const earlier: GameState[] = [];
  const turn = (
    dieId: string,
    direction: 'N' | 'S' | 'E' | 'W',
    hinted: boolean
  ) => {
    earlier.push(s);
    const before = s;
    s = step(s, p, { type: 'ROLL', dieId, direction });
    const onPath = hinted ? guidePlantsHere(s, p, rules, guide) : null;
    for (const g of mergesAfterRoll(before, s, dieId).filter(
      (g) => !onPath || onPath.has(g.dieIds.join('+'))
    ))
      s = step(s, p, {
        type: 'PLANT',
        dieIds: [...g.dieIds].sort(),
        target: g.target,
      });
    s = finishIfDone(s, p);
  };
  for (let i = 0; i < 2 && s.status === 'ACTIVE'; i++) {
    const opts = s.dice.flatMap((d) =>
      legalRolls(s, p, d.id).map((l) => ({ id: d.id, dir: l.direction }))
    );
    const o = opts[Math.floor(rand() * opts.length)];
    if (o) turn(o.id, o.dir, false);
  }
  for (let i = 0; i < 120 && s.status === 'ACTIVE'; i++) {
    if (shouldUndoToPath(s, earlier, p, rules, guide)) {
      s = earlier.pop()!;
      continue;
    }
    const h = findHint(s, p, rules, 1500, guide);
    if (h.kind === 'plant') {
      const c = findPlantCandidates(s, p, rules).find(
        (k) => k.dieIds.join() === [...h.dieIds].sort().join()
      );
      if (!c) break;
      earlier.push(s);
      s = finishIfDone(
        step(s, p, { type: 'PLANT', dieIds: c.dieIds, target: c.target }),
        p
      );
      continue;
    }
    if (h.kind !== 'roll') break;
    turn(h.dieId, h.direction, true);
  }
  return s;
};

describe('💡 after wandering off', () => {
  it.each([...CATALOG, ...LEVELS].map((p) => [p.id, p] as const))(
    'two own rolls, then hints (undoing when pointed at ↶) finish %s',
    (_id, p) => {
      for (const seed of [11, 29]) {
        const s = detourThenHints(p, W[p.id]!.witness, seed);
        expect(s.status).toBe('FINISHED');
        expect(s.movesUsed).toBeLessThanOrEqual(p.moveBudget);
      }
    }
  );
});
