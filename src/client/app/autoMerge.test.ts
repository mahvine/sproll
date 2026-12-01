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
import { exactGroups, mergesAfterRoll, newlyExact } from './autoMerge';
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

describe('auto-merge', () => {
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
  it('an oversized cluster merges N dice including the one just rolled; the extra stays', () => {
    // y rolls in next to z, joining the a-b pair: four 2s touch, only 2 are needed
    const y = { id: 'y', x: 4, y: 0, orientation: rotate(o(2), 'E') }; // rolling W shows 2
    const p = puzzle([
      die('a', 0, 0, 2),
      die('b', 1, 0, 2),
      y,
      die('z', 2, 0, 2),
    ]);
    const s0 = createInitialState(p);
    const s1 = roll(s0, p, 'y', 'W');
    expect(mergesAfterRoll(s0, s1, 'y')).toEqual([
      { target: 2, dieIds: ['y', 'z'] },
    ]);
  });
  it('seven sixes in a lump grow a cherry grove and leave the loosest die', () => {
    // a 2x3 block of sixes plus one hanging off the end; the rolled die is in the block
    const six = (id: string, x: number, yy: number) => die(id, x, yy, 6);
    const p = puzzle([
      six('a', 0, 0),
      six('b', 1, 0),
      six('c', 2, 0),
      six('d', 0, 1),
      six('e', 1, 1),
      six('f', 2, 1),
      six('g', 3, 1),
    ]);
    const s = createInitialState(p);
    const none = createInitialState({ ...p, initialDice: [] });
    const m = mergesAfterRoll(none, s, 'e');
    expect(m).toHaveLength(1);
    expect(m[0]!.target).toBe(6);
    expect(m[0]!.dieIds).toEqual(['a', 'b', 'c', 'd', 'e', 'f']); // the compact 2x3, leaving g
  });
  it('clusters the roll did not touch are left alone', () => {
    const p = puzzle([die('a', 0, 0, 2), die('b', 1, 0, 2), die('x', 4, 4, 5)]);
    const s0 = createInitialState(p);
    const s1 = roll(s0, p, 'x', 'N');
    expect(mergesAfterRoll(s0, s1, 'x')).toEqual([]);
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

describe('undoTurn', () => {
  const p3 = (): Puzzle => ({
    ...puzzle([
      die('a', 0, 0, 3),
      die('b', 1, 0, 3),
      { id: 'c', x: 3, y: 0, orientation: rotate(o(3), 'E') },
    ]),
    objectives: [
      { type: 3, count: 1 },
      { type: 2, count: 1 },
    ],
  });
  it('takes back an automatic merge together with the roll that caused it', async () => {
    const { newSession, dispatch, current } =
      await import('../../shared/engine/index');
    const { undoTurn } = await import('./autoMerge');
    const p = p3();
    let s = newSession(p, RULESET_V1);
    const before = current(s);
    // c rolls west next to a-b and shows 3: a tree grove forms and auto-merges
    const r = dispatch(s, { type: 'ROLL', dieId: 'c', direction: 'W' });
    if (!r.ok) throw new Error(r.error.message);
    s = r.value;
    const group = newlyExact(before, current(s));
    expect(group).toHaveLength(1);
    const m = dispatch(s, {
      type: 'PLANT',
      dieIds: group[0]!.dieIds,
      target: group[0]!.target,
    });
    if (!m.ok) throw new Error(m.error.message);
    s = m.value;
    expect(current(s).movesUsed).toBe(1);
    const u = undoTurn(s);
    expect(u.actions).toHaveLength(0);
    expect(current(u)).toEqual(before); // roll refunded, dice back where they were
  });
  it('undoes only the last action when it was not an automatic merge', async () => {
    const { newSession, dispatch, current } =
      await import('../../shared/engine/index');
    const { undoTurn } = await import('./autoMerge');
    const p = p3();
    let s = newSession(p, RULESET_V1);
    const r = dispatch(s, { type: 'ROLL', dieId: 'c', direction: 'S' });
    if (!r.ok) throw new Error(r.error.message);
    s = r.value;
    // a plain roll with no merge: undo takes back just that roll
    const u = undoTurn(s);
    expect(u.actions).toHaveLength(0);
    expect(current(u).movesUsed).toBe(0);
  });
  it('a merge that the last roll did not cause (e.g. via the hint) undoes on its own', async () => {
    const { newSession, dispatch, current } =
      await import('../../shared/engine/index');
    const { undoTurn } = await import('./autoMerge');
    // a-b already form an exact pair of 2s; x rolls somewhere unrelated, then the pair is planted
    const p: Puzzle = {
      ...puzzle([die('a', 0, 0, 2), die('b', 1, 0, 2), die('x', 4, 4, 5)]),
      objectives: [
        { type: 2, count: 1 },
        { type: 3, count: 1 },
      ],
    };
    let s = newSession(p, RULESET_V1);
    const r = dispatch(s, { type: 'ROLL', dieId: 'x', direction: 'N' });
    if (!r.ok) throw new Error(r.error.message);
    s = r.value;
    const afterRoll = current(s);
    const m = dispatch(s, { type: 'PLANT', dieIds: ['a', 'b'], target: 2 });
    if (!m.ok) throw new Error(m.error.message);
    s = m.value;
    const u = undoTurn(s);
    expect(u.actions).toHaveLength(1);
    expect(current(u)).toEqual(afterRoll);
  });
});
