import { describe, expect, it } from 'vitest';
import {
  ALL_ORIENTATIONS,
  RULESET_V1,
  applyAction,
  createInitialState,
  rotate,
  type Die,
  type Face,
  type Puzzle,
} from '../../shared/engine/index';
import { CATALOG } from '../../shared/puzzles/index';
import { exactGroups, newlyExact } from './autoMerge';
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

const roll = (
  s: ReturnType<typeof createInitialState>,
  p: Puzzle,
  dieId: string,
  direction: 'N' | 'S' | 'E' | 'W'
) => {
  const r = applyAction(s, p, RULESET_V1, { type: 'ROLL', dieId, direction });
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe('auto-merge (exact-size clusters only)', () => {
  it('finds clusters of exactly N dice showing N; oversized clusters are ignored', () => {
    const p = puzzle([
      die('a', 0, 0, 2),
      die('b', 1, 0, 2),
      die('c', 3, 3, 2),
      die('d', 3, 4, 2),
      die('e', 4, 3, 2),
    ]);
    const groups = exactGroups(createInitialState(p));
    expect(groups).toEqual([{ target: 2, dieIds: ['a', 'b'] }]); // c-d-e is three 2s: ambiguous
  });
  it('merges only groups the roll made exact, not ones already on the board', () => {
    // y rolls in next to z, but z also touches the a-b pair: one cluster of four 2s
    const y = { id: 'y', x: 4, y: 0, orientation: rotate(o(2), 'E') }; // rolling W shows 2
    const p = puzzle([
      die('a', 0, 0, 2),
      die('b', 1, 0, 2),
      y,
      die('z', 2, 0, 2),
    ]);
    const s0 = createInitialState(p);
    const s1 = roll(s0, p, 'y', 'W');
    expect(newlyExact(s0, s1)).toEqual([]); // oversized and ambiguous: nothing merges
  });
  it('rolling an extra die away leaves an exact group that then merges', () => {
    const p = puzzle([die('a', 0, 0, 2), die('b', 1, 0, 2), die('c', 2, 0, 2)]);
    const s0 = createInitialState(p);
    const s1 = roll(s0, p, 'c', 'S');
    const merged = newlyExact(s0, s1);
    expect(merged).toEqual([{ target: 2, dieIds: ['a', 'b'] }]);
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
  }, 60_000);
});
