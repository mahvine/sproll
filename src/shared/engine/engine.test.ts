import { describe, expect, it } from 'vitest';
import {
  ALL_ORIENTATIONS,
  CANONICAL,
  DIRECTIONS,
  OPPOSITE,
  RULESET_V1,
  applyAction,
  calculateScore,
  createInitialState,
  current,
  dispatch,
  findPlantCandidates,
  isValidOrientation,
  legalRolls,
  newSession,
  previewTop,
  replay,
  restart,
  rotate,
  undo,
  type Action,
  type Die,
  type Face,
  type GameState,
  type Orientation,
  type Puzzle,
} from './index';

const R = RULESET_V1;
const withTop = (t: Face): Orientation =>
  ALL_ORIENTATIONS.find((o) => o[0] === t)!;
const die = (id: string, x: number, y: number, t: Face): Die => ({
  id,
  x,
  y,
  orientation: withTop(t),
});
const puzzle = (over: Partial<Puzzle> = {}): Puzzle => ({
  id: 'p',
  rulesetVersion: '1',
  width: 5,
  height: 6,
  initialDice: [],
  blockedCells: [],
  moveBudget: 10,
  objectives: [{ type: 2, count: 1 }],
  wildcardEnabled: false,
  ...over,
});
const must = <T>(
  r: { ok: true; value: T } | { ok: false; error: { message: string } }
): T => {
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe('orientation', () => {
  it('generates exactly 24 proper rotations', () => {
    expect(ALL_ORIENTATIONS).toHaveLength(24);
    expect(new Set(ALL_ORIENTATIONS.map((o) => o.join(''))).size).toBe(24);
  });
  it('preserves opposite faces and the face permutation', () => {
    for (const o of ALL_ORIENTATIONS) {
      expect([...o].sort().join('')).toBe('123456');
      expect(o[0] + o[1]).toBe(7);
      expect(o[2] + o[3]).toBe(7);
      expect(o[4] + o[5]).toBe(7);
    }
  });
  it('rejects mirrored orientations (handedness)', () => {
    const [t, b, n, s, e, w] = CANONICAL;
    const mirrored = [t, b, n, s, w, e];
    expect(isValidOrientation(mirrored)).toBe(false);
    expect(isValidOrientation([1, 1, 2, 5, 3, 4])).toBe(false);
    expect(isValidOrientation(CANONICAL)).toBe(true);
  });
  it('four identical rolls restore; opposite rolls invert', () => {
    for (const o of ALL_ORIENTATIONS)
      for (const d of DIRECTIONS) {
        let x: Orientation = o;
        for (let i = 0; i < 4; i++) x = rotate(x, d);
        expect(x).toEqual(o);
        expect(rotate(rotate(o, d), OPPOSITE[d])).toEqual(o);
        expect(isValidOrientation(rotate(o, d))).toBe(true);
      }
  });
  it('matches GDD roll table on the canonical die', () => {
    expect(rotate(CANONICAL, 'N')).toEqual([5, 2, 1, 6, 3, 4]);
    expect(rotate(CANONICAL, 'S')).toEqual([2, 5, 6, 1, 3, 4]);
    expect(rotate(CANONICAL, 'E')).toEqual([4, 3, 2, 5, 1, 6]);
    expect(rotate(CANONICAL, 'W')).toEqual([3, 4, 2, 5, 6, 1]);
  });
});

describe('rolling', () => {
  it('preview equals resulting top for every orientation and direction', () => {
    for (const o of ALL_ORIENTATIONS) {
      const p = puzzle({
        initialDice: [{ id: 'a', x: 2, y: 2, orientation: o }],
      });
      const s = createInitialState(p);
      for (const lr of legalRolls(s, p, 'a')) {
        expect(lr.top).toBe(previewTop(o, lr.direction));
        const n = must(
          applyAction(s, p, R, {
            type: 'ROLL',
            dieId: 'a',
            direction: lr.direction,
          })
        );
        expect(n.dice[0]!.orientation[0]).toBe(lr.top);
        expect(n.movesUsed).toBe(1);
      }
    }
  });
  it('rejects out-of-bounds, blocked, occupied and zero-budget rolls without mutation', () => {
    const p = puzzle({
      initialDice: [die('a', 0, 0, 2), die('b', 1, 0, 3)],
      blockedCells: [{ x: 0, y: 1 }],
      moveBudget: 1,
    });
    const s = createInitialState(p);
    const snapshot = JSON.stringify(s);
    for (const [dir, code] of [
      ['N', 'OUT_OF_BOUNDS'],
      ['W', 'OUT_OF_BOUNDS'],
      ['S', 'BLOCKED'],
      ['E', 'OCCUPIED'],
    ] as const) {
      const r = applyAction(s, p, R, {
        type: 'ROLL',
        dieId: 'a',
        direction: dir,
      });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe(code);
    }
    expect(legalRolls(s, p, 'a')).toEqual([]);
    const s1 = must(
      applyAction(s, p, R, { type: 'ROLL', dieId: 'b', direction: 'E' })
    );
    const r = applyAction(s1, p, R, {
      type: 'ROLL',
      dieId: 'b',
      direction: 'E',
    });
    expect(!r.ok && r.error.code).toBe('NO_MOVES');
    expect(JSON.stringify(s)).toBe(snapshot);
  });
});

describe('matching and planting', () => {
  it('accepts lines and irregular shapes, rejects diagonals and wrong counts', () => {
    const p = puzzle({
      initialDice: [
        die('a', 0, 0, 3),
        die('b', 1, 0, 3),
        die('c', 1, 1, 3),
        die('d', 3, 3, 2),
        die('e', 4, 4, 2),
      ],
    });
    const s = createInitialState(p);
    expect(
      applyAction(s, p, R, {
        type: 'PLANT',
        dieIds: ['a', 'b', 'c'],
        target: 3,
      }).ok
    ).toBe(true);
    const diag = applyAction(s, p, R, {
      type: 'PLANT',
      dieIds: ['d', 'e'],
      target: 2,
    });
    expect(!diag.ok && diag.error.code).toBe('NOT_CONNECTED');
    const count = applyAction(s, p, R, {
      type: 'PLANT',
      dieIds: ['a', 'b'],
      target: 3,
    });
    expect(!count.ok && count.error.code).toBe('BAD_GROUP_SIZE');
    const mismatch = applyAction(s, p, R, {
      type: 'PLANT',
      dieIds: ['a', 'b'],
      target: 2,
    });
    expect(!mismatch.ok && mismatch.error.code).toBe('FACE_MISMATCH');
  });
  it('offers exact-size subsets of larger clusters without consuming extras', () => {
    // L of four 2s: a-b-c in a row, d below c
    const p = puzzle({
      initialDice: [
        die('a', 0, 0, 2),
        die('b', 1, 0, 2),
        die('c', 2, 0, 2),
        die('d', 2, 1, 2),
      ],
    });
    const s = createInitialState(p);
    const pairs = findPlantCandidates(s, p, R).filter((c) => c.target === 2);
    expect(pairs.map((c) => c.dieIds.join(''))).toEqual(
      expect.arrayContaining(['ab', 'bc', 'cd'])
    );
    expect(pairs).toHaveLength(3);
    const n = must(
      applyAction(s, p, R, { type: 'PLANT', dieIds: ['b', 'c'], target: 2 })
    );
    expect(n.dice.map((d) => d.id).sort()).toEqual(['a', 'd']);
    expect(n.features).toHaveLength(1);
    expect(n.movesUsed).toBe(0);
    expect(n.features[0]!.cells).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
    // planted cells block rolls
    const r = applyAction(n, p, R, {
      type: 'ROLL',
      dieId: 'a',
      direction: 'E',
    });
    expect(!r.ok && r.error.code).toBe('OCCUPIED');
  });
  it('wildcard: off is nonmatching; on allows one bridge in groups ≥3, never pairs', () => {
    const dice = [
      die('a', 0, 0, 3),
      die('w', 1, 0, 1),
      die('b', 2, 0, 3),
      die('v', 0, 1, 1),
    ];
    const off = puzzle({ initialDice: dice });
    const on = puzzle({ initialDice: dice, wildcardEnabled: true });
    const tri: Action = { type: 'PLANT', dieIds: ['a', 'w', 'b'], target: 3 };
    expect(applyAction(createInitialState(off), off, R, tri).ok).toBe(false);
    const planted = must(applyAction(createInitialState(on), on, R, tri));
    expect(planted.features[0]!.wildcard).toBe(true);
    const two = applyAction(createInitialState(on), on, R, {
      type: 'PLANT',
      dieIds: ['a', 'w'],
      target: 2,
    });
    expect(two.ok).toBe(false);
    const twoWild = applyAction(createInitialState(on), on, R, {
      type: 'PLANT',
      dieIds: ['v', 'a', 'w'],
      target: 3,
    });
    expect(!twoWild.ok && twoWild.error.code).toBe('WILDCARD_NOT_ALLOWED');
    const cands = findPlantCandidates(createInitialState(on), on, R);
    expect(cands.map((c) => `${c.target}:${c.dieIds.join('')}`)).toEqual([
      '3:abw',
    ]);
    expect(findPlantCandidates(createInitialState(off), off, R)).toEqual([]);
  });
});

describe('objectives, finish, undo', () => {
  const p = puzzle({
    initialDice: [
      die('a', 0, 0, 2),
      { id: 'b', x: 2, y: 0, orientation: rotate(withTop(2), 'E') },
    ],
    moveBudget: 1,
    objectives: [{ type: 2, count: 1 }],
  });
  it('finish only after objectives; planting allowed at zero rolls', () => {
    let ses = newSession(p, R);
    expect(dispatch(ses, { type: 'FINISH' }).ok).toBe(false);
    // b rolls W next to a; preview top decides whether it still shows 2
    const lr = legalRolls(current(ses), p, 'b').find(
      (l) => l.direction === 'W'
    )!;
    expect(lr.top).toBe(2);
    ses = must(dispatch(ses, { type: 'ROLL', dieId: 'b', direction: 'W' }));
    expect(current(ses).movesUsed).toBe(1);
    expect(legalRolls(current(ses), p, 'a')).toEqual([]); // zero rolls left
    ses = must(dispatch(ses, { type: 'PLANT', dieIds: ['a', 'b'], target: 2 }));
    expect(current(ses).firstCompletionMoves).toBe(1);
    ses = must(dispatch(ses, { type: 'FINISH' }));
    expect(current(ses).status).toBe('FINISHED');
    expect(dispatch(ses, { type: 'ROLL', dieId: 'a', direction: 'S' }).ok).toBe(
      false
    );
  });
  it('undo restores exact previous state; restart reproduces original', () => {
    const q = puzzle({
      initialDice: [die('a', 0, 0, 2), die('b', 1, 0, 2)],
      moveBudget: 5,
    });
    let ses = newSession(q, R);
    const s0 = current(ses);
    ses = must(dispatch(ses, { type: 'PLANT', dieIds: ['a', 'b'], target: 2 }));
    const s1 = current(ses);
    expect(s1.firstCompletionMoves).toBe(0);
    ses = undo(ses);
    expect(current(ses)).toEqual(s0);
    ses = must(dispatch(ses, { type: 'ROLL', dieId: 'b', direction: 'S' }));
    expect(current(ses).movesUsed).toBe(1);
    ses = undo(ses);
    expect(current(ses).movesUsed).toBe(0);
    expect(restart(ses).states).toEqual([createInitialState(q)]);
    // failed actions don't enter history
    const bad = dispatch(ses, { type: 'ROLL', dieId: 'a', direction: 'N' });
    expect(bad.ok).toBe(false);
    expect(ses.actions).toHaveLength(0);
  });
});

describe('scoring', () => {
  const p = puzzle({ moveBudget: 24 });
  const feat = (
    id: string,
    type: 2 | 3 | 4 | 5 | 6,
    cells: [number, number][]
  ) => ({
    id,
    type,
    wildcard: false,
    cells: cells.map(([x, y]) => ({ x, y })),
  });
  const state = (
    features: GameState['features'],
    movesUsed: number
  ): GameState => ({
    ...createInitialState(p),
    features,
    movesUsed,
  });
  it('reproduces GDD example total of 210', () => {
    // flower bed touches water; tree grove is apart (diagonal contact only)
    const s = state(
      [
        feat('f', 2, [
          [0, 0],
          [1, 0],
        ]),
        feat('w', 4, [
          [0, 1],
          [1, 1],
          [0, 2],
          [1, 2],
        ]),
        feat('t', 3, [
          [2, 3],
          [3, 3],
          [4, 3],
        ]),
      ],
      18
    );
    const sc = calculateScore(s, p, R);
    expect(sc).toMatchObject({
      base: 145,
      harmony: 15,
      biodiversity: 20,
      efficiency: 30,
      total: 210,
      final: false,
    });
  });
  it('counts each pair once regardless of shared edges; no diagonal or same-type bonus', () => {
    const s = state(
      [
        feat('t', 3, [
          [0, 0],
          [1, 0],
          [2, 0],
        ]),
        feat('w', 4, [
          [0, 1],
          [1, 1],
          [2, 1],
          [3, 1],
        ]),
        feat('w2', 4, [
          [4, 2],
          [4, 3],
          [4, 4],
          [4, 5],
        ]),
      ],
      24
    );
    const sc = calculateScore(s, p, R);
    expect(sc.harmonyPairs).toHaveLength(1);
    expect(sc.harmony).toBe(20);
    expect(sc.biodiversity).toBe(0);
    expect(sc.efficiency).toBe(0);
  });
});

describe('replay', () => {
  const p = puzzle({
    initialDice: [die('a', 0, 0, 2), die('b', 1, 0, 2)],
    moveBudget: 3,
  });
  it('same log, same result; rejects illegal, malformed, trailing-after-finish', () => {
    const log: Action[] = [
      { type: 'PLANT', dieIds: ['a', 'b'], target: 2 },
      { type: 'FINISH' },
    ];
    const r1 = must(replay(p, R, log));
    const r2 = must(replay(p, R, log));
    expect(r1.state).toEqual(r2.state);
    expect(r1.state.status).toBe('FINISHED');
    expect(replay(p, R, [...log, { type: 'FINISH' }]).ok).toBe(false);
    expect(
      replay(p, R, [{ type: 'ROLL', dieId: 'a', direction: 'N' }]).ok
    ).toBe(false);
    expect(
      replay(p, R, [
        { type: 'ROLL', dieId: 'a', direction: 'X' } as unknown as Action,
      ]).ok
    ).toBe(false);
    expect(
      replay(p, R, [{ type: 'FINISH', score: 9999 } as unknown as Action]).ok
    ).toBe(false);
    expect(replay(p, R, Array(100).fill({ type: 'FINISH' })).ok).toBe(false);
    expect(replay({ ...p, rulesetVersion: '2' }, R, log).ok).toBe(false);
  });
});

describe('faceAngle (visible rotation of the top face)', () => {
  it('gives the 4 orientations of each top number 4 different angles', async () => {
    const { faceAngle } = await import('./orientation');
    for (const t of [1, 2, 3, 4, 5, 6] as const) {
      const angles = ALL_ORIENTATIONS.filter((o) => o[0] === t).map(faceAngle);
      expect(new Set(angles).size, `top ${t}`).toBe(4);
    }
  });
  it('dice that look the same (same top, same angle) roll identically', async () => {
    const { faceAngle } = await import('./orientation');
    for (const a of ALL_ORIENTATIONS)
      for (const b of ALL_ORIENTATIONS)
        if (a[0] === b[0] && faceAngle(a) === faceAngle(b))
          for (const d of DIRECTIONS)
            expect(previewTop(a, d)).toBe(previewTop(b, d));
  });
});

describe('ice', () => {
  // a row of ice at y=0 from x=1..3 on a 6-wide board
  const ice = [1, 2, 3].map((x) => ({ x, y: 0 }));
  const roll = (
    p: Puzzle,
    s: GameState,
    id: string,
    d: 'N' | 'S' | 'E' | 'W'
  ) => {
    const r = applyAction(s, p, R, { type: 'ROLL', dieId: id, direction: d });
    if (!r.ok) throw new Error(r.error.message);
    return r.value;
  };
  it('a die that rolls onto ice slides on, tumbling only once', () => {
    const p = puzzle({
      width: 6,
      height: 3,
      iceCells: ice,
      initialDice: [die('a', 0, 0, 2)],
    });
    const s = roll(p, createInitialState(p), 'a', 'E');
    const a = s.dice[0]!;
    // slid over the whole ice row and stopped on the ground just past it
    expect([a.x, a.y]).toEqual([4, 0]);
    expect(a.orientation).toEqual(rotate(withTop(2), 'E'));
    expect(s.movesUsed).toBe(1);
    // the ghost preview shows the same landing spot and face
    const lr = legalRolls(createInitialState(p), p, 'a').find(
      (l) => l.direction === 'E'
    )!;
    expect([lr.x, lr.y, lr.top]).toEqual([4, 0, rotate(withTop(2), 'E')[0]]);
    // …while the ghost itself sits on the cell right next to the die
    expect(lr.step).toEqual({ x: 1, y: 0 });
  });
  it('stops in front of a rock, a die, a garden or the edge', () => {
    const rock = puzzle({
      width: 6,
      height: 3,
      iceCells: ice,
      blockedCells: [{ x: 3, y: 0 }],
      initialDice: [die('a', 0, 0, 2)],
    });
    expect(roll(rock, createInitialState(rock), 'a', 'E').dice[0]!.x).toBe(2);
    const other = puzzle({
      width: 6,
      height: 3,
      iceCells: ice,
      initialDice: [die('a', 0, 0, 2), die('b', 3, 0, 5)],
    });
    expect(
      roll(other, createInitialState(other), 'a', 'E').dice.find(
        (d) => d.id === 'a'
      )!.x
    ).toBe(2);
    const edge = puzzle({
      width: 4,
      height: 3,
      iceCells: ice,
      initialDice: [die('a', 0, 0, 2)],
    });
    expect(roll(edge, createInitialState(edge), 'a', 'E').dice[0]!.x).toBe(3);
  });
  it('rolling within ice slides too; rolling off ice onto ground does not', () => {
    const p = puzzle({
      width: 6,
      height: 3,
      iceCells: ice,
      initialDice: [die('a', 2, 0, 2)],
    });
    // from the middle of the ice, west slides to the ground at x=0
    expect(roll(p, createInitialState(p), 'a', 'W').dice[0]!.x).toBe(0);
    // south off the ice is one step onto ground
    const s = roll(p, createInitialState(p), 'a', 'S').dice[0]!;
    expect([s.x, s.y]).toEqual([2, 1]);
  });
  it('a puzzle without ice behaves exactly as before', () => {
    const p = puzzle({ width: 6, height: 3, initialDice: [die('a', 0, 0, 2)] });
    expect(roll(p, createInitialState(p), 'a', 'E').dice[0]!.x).toBe(1);
  });
});

describe('mud and fire', () => {
  const roll = (
    p: Puzzle,
    s: GameState,
    id: string,
    d: 'N' | 'S' | 'E' | 'W'
  ) => applyAction(s, p, R, { type: 'ROLL', dieId: id, direction: d });
  it('mud: a die that lands in it is stuck for good, but can still be planted', () => {
    const p = puzzle({
      width: 5,
      height: 3,
      mudCells: [{ x: 1, y: 0 }],
      initialDice: [die('a', 0, 0, 2), die('b', 1, 1, 6)],
    });
    const s = must(roll(p, createInitialState(p), 'a', 'E'));
    const a = s.dice.find((d) => d.id === 'a')!;
    expect([a.x, a.y]).toEqual([1, 0]);
    for (const d of ['N', 'S', 'E', 'W'] as const) {
      const r = roll(p, s, 'a', d);
      expect(r.ok).toBe(false);
    }
    expect(legalRolls(s, p, 'a')).toEqual([]);
    // the ghost said so beforehand
    expect(
      legalRolls(createInitialState(p), p, 'a').find((l) => l.direction === 'E')
        ?.sticks
    ).toBe(true);
  });
  it('fire: the die burns up, the fire goes out and leaves ash (safe ground)', () => {
    const p = puzzle({
      width: 5,
      height: 3,
      fireCells: [{ x: 1, y: 0 }],
      initialDice: [die('a', 0, 0, 2), die('b', 0, 1, 3)],
    });
    expect(
      legalRolls(createInitialState(p), p, 'a').find((l) => l.direction === 'E')
        ?.burns
    ).toBe(true);
    const s = must(roll(p, createInitialState(p), 'a', 'E'));
    expect(s.dice.map((d) => d.id)).toEqual(['b']);
    expect(s.burned).toEqual([{ x: 1, y: 0 }]);
    expect(s.movesUsed).toBe(1);
    // the ash is ordinary ground now: b can roll onto it and survive
    const s2 = must(roll(p, must(roll(p, s, 'b', 'N')), 'b', 'E'));
    expect(s2.dice.find((d) => d.id === 'b')).toMatchObject({ x: 1, y: 0 });
  });
  it('sliding on ice into mud stops there; into fire burns', () => {
    const ice = [
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ];
    const mud = puzzle({
      width: 5,
      height: 2,
      iceCells: ice,
      mudCells: [{ x: 3, y: 0 }],
      initialDice: [die('a', 0, 0, 2)],
    });
    expect(
      must(roll(mud, createInitialState(mud), 'a', 'E')).dice[0]
    ).toMatchObject({ x: 3, y: 0 });
    const fire = puzzle({
      width: 5,
      height: 2,
      iceCells: ice,
      fireCells: [{ x: 3, y: 0 }],
      initialDice: [die('a', 0, 0, 2)],
    });
    expect(must(roll(fire, createInitialState(fire), 'a', 'E')).dice).toEqual(
      []
    );
  });
});

describe('merging around mud and goo', () => {
  it('a die stuck in mud still merges when a matching die joins it', () => {
    const two = withTop(2);
    const p = puzzle({
      width: 5,
      height: 3,
      mudCells: [{ x: 1, y: 0 }],
      initialDice: [
        { id: 'a', x: 0, y: 0, orientation: rotate(two, 'W') }, // rolls E onto mud showing 2
        { id: 'b', x: 2, y: 1, orientation: two },
      ],
    });
    let s = must(
      applyAction(createInitialState(p), p, R, {
        type: 'ROLL',
        dieId: 'a',
        direction: 'E',
      })
    );
    expect(s.dice.find((d) => d.id === 'a')).toMatchObject({ x: 1, y: 0 });
    expect(s.dice.find((d) => d.id === 'a')!.orientation[0]).toBe(2);
    // a matching die arrives beside it
    s = {
      ...s,
      dice: s.dice.map((d) => (d.id === 'b' ? { ...d, x: 2, y: 0 } : d)),
    };
    const plant = findPlantCandidates(s, p, R).find((c) =>
      c.dieIds.includes('a')
    );
    expect(plant?.target).toBe(2);
    s = must(
      applyAction(s, p, R, { type: 'PLANT', dieIds: plant!.dieIds, target: 2 })
    );
    expect(s.features).toHaveLength(1);
    expect(s.dice).toEqual([]);
  });
  it('a die that rolls into goo is gone, so it can never merge', () => {
    const p = puzzle({
      width: 5,
      height: 3,
      fireCells: [{ x: 1, y: 0 }],
      initialDice: [
        { id: 'a', x: 0, y: 0, orientation: rotate(withTop(2), 'W') },
        { id: 'b', x: 2, y: 0, orientation: withTop(2) },
      ],
    });
    const s = must(
      applyAction(createInitialState(p), p, R, {
        type: 'ROLL',
        dieId: 'a',
        direction: 'E',
      })
    );
    expect(s.dice.map((d) => d.id)).toEqual(['b']);
    expect(findPlantCandidates(s, p, R)).toEqual([]);
  });
  it('the used-up goo (crater) is ordinary ground: a garden can grow on it', () => {
    const two = withTop(2);
    const p = puzzle({
      width: 5,
      height: 3,
      fireCells: [{ x: 1, y: 0 }],
      initialDice: [
        { id: 'a', x: 0, y: 0, orientation: two }, // the die that gets burned
        { id: 'b', x: 1, y: 1, orientation: rotate(two, 'S') }, // rolls N onto the crater showing 2
        { id: 'c', x: 2, y: 0, orientation: two },
      ],
    });
    let s = must(
      applyAction(createInitialState(p), p, R, {
        type: 'ROLL',
        dieId: 'a',
        direction: 'E',
      })
    );
    expect(s.burned).toEqual([{ x: 1, y: 0 }]);
    s = must(
      applyAction(s, p, R, { type: 'ROLL', dieId: 'b', direction: 'N' })
    );
    expect(s.dice.find((d) => d.id === 'b')).toMatchObject({ x: 1, y: 0 });
    const plant = findPlantCandidates(s, p, R).find((c) =>
      c.dieIds.includes('b')
    );
    s = must(
      applyAction(s, p, R, { type: 'PLANT', dieIds: plant!.dieIds, target: 2 })
    );
    expect(s.features[0]!.cells).toContainEqual({ x: 1, y: 0 });
  });
});
