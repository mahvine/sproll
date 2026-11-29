import { describe, expect, it } from 'vitest';
import {
  ALL_ORIENTATIONS,
  RULESET_V1,
  applyAction,
  createInitialState,
  findPlantCandidates,
  type Die,
  type Face,
  type Puzzle,
} from '../../shared/engine/index';
import { CATALOG } from '../../shared/puzzles/index';
import { pickAutoMerge } from './autoMerge';
import { findHint } from './hint';

const o = (t: Face) => ALL_ORIENTATIONS.find((x) => x[0] === t)!;
const die = (id: string, x: number, y: number, t: Face): Die => ({
  id,
  x,
  y,
  orientation: o(t),
});
const puzzle = (dice: Die[]): Puzzle => ({
  id: 'p',
  rulesetVersion: '1',
  width: 5,
  height: 5,
  initialDice: dice,
  blockedCells: [],
  moveBudget: 10,
  objectives: [{ type: 2, count: 1 }],
  wildcardEnabled: false,
});

describe('pickAutoMerge', () => {
  it('only merges groups containing the rolled die', () => {
    const p = puzzle([
      die('a', 0, 0, 2),
      die('b', 1, 0, 2),
      die('c', 3, 3, 2),
      die('d', 3, 4, 2),
    ]);
    const s = createInitialState(p);
    const c = findPlantCandidates(s, p, RULESET_V1);
    expect(pickAutoMerge(s, c, 'c')?.dieIds).toEqual(['c', 'd']);
    expect(pickAutoMerge(s, c, 'zz')).toBeNull();
  });
  it('prefers the most compact subset, deterministically', () => {
    // r is the rolled die in the corner of an L: r-a horizontal, r-b vertical, a-x extends
    const p = puzzle([
      die('r', 1, 1, 3),
      die('a', 2, 1, 3),
      die('b', 1, 2, 3),
      die('x', 3, 1, 3),
    ]);
    const s = createInitialState(p);
    const pick = pickAutoMerge(s, findPlantCandidates(s, p, RULESET_V1), 'r');
    expect(pick?.dieIds).toEqual(['a', 'r', 'x']); // 3x1 bbox (area 3) beats the 2x2 corner (area 4)
  });
});

describe('findHint', () => {
  it('suggests a legal first step on every daily board', () => {
    for (const p of CATALOG) {
      const s = createInitialState(p);
      const h = findHint(s, p, RULESET_V1);
      expect(h.kind).toBe('roll');
      if (h.kind === 'roll')
        expect(
          applyAction(s, p, RULESET_V1, {
            type: 'ROLL',
            dieId: h.dieId,
            direction: h.direction,
          }).ok
        ).toBe(true);
    }
  });
});
