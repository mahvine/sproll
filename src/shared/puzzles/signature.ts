import type { Cell, Orientation, Puzzle } from '../engine/types';

/**
 * A puzzle's fingerprint: what makes two puzzles "the same puzzle". It covers
 * the board size, rocks, ice, mud, fire, every die (position and how it is turned) and
 * the goals. It ignores ids, titles, dates and the roll budget, and it is the
 * same for rotated or mirrored copies of a board, so a flipped duplicate is
 * caught too.
 */

type Layout = {
  w: number;
  h: number;
  blocked: Cell[];
  ice: Cell[];
  mud: Cell[];
  fire: Cell[];
  dice: { x: number; y: number; o: Orientation }[];
};

/** Orientation order is [top, bottom, N, S, E, W]. */

/** Turn the whole board a quarter clockwise: (x, y) → (h-1-y, x); N→E→S→W→N. */
const turn = (l: Layout): Layout => {
  const cell = (c: Cell): Cell => ({ x: l.h - 1 - c.y, y: c.x });
  // the face that pointed north now points east, east → south, and so on
  const o = ([t, b, n, so, e, w]: Orientation): Orientation => [
    t,
    b,
    w,
    e,
    n,
    so,
  ];
  return {
    w: l.h,
    h: l.w,
    blocked: l.blocked.map(cell),
    ice: l.ice.map(cell),
    mud: l.mud.map(cell),
    fire: l.fire.map(cell),
    dice: l.dice.map((d) => ({ ...cell(d), o: o(d.o) })),
  };
};

/** Mirror left↔right: (x, y) → (w-1-x, y); the die's east and west faces swap. */
const mirror = (l: Layout): Layout => {
  const cell = (c: Cell): Cell => ({ x: l.w - 1 - c.x, y: c.y });
  const o = ([t, b, n, so, e, w]: Orientation): Orientation => [
    t,
    b,
    n,
    so,
    w,
    e,
  ];
  return {
    ...l,
    blocked: l.blocked.map(cell),
    ice: l.ice.map(cell),
    mud: l.mud.map(cell),
    fire: l.fire.map(cell),
    dice: l.dice.map((d) => ({ ...cell(d), o: o(d.o) })),
  };
};

const cells = (cs: Cell[]) =>
  cs
    .map((c) => `${c.x},${c.y}`)
    .sort()
    .join(';');

const text = (l: Layout, goals: string, wild: boolean): string =>
  [
    `${l.w}x${l.h}`,
    `r:${cells(l.blocked)}`,
    `i:${cells(l.ice)}`,
    `d:${l.dice
      .map((d) => `${d.x},${d.y},${d.o.join('')}`)
      .sort()
      .join(';')}`,
    `g:${goals}`,
    wild ? 'w' : '',
    // mud and fire are added only when present, so puzzles without them
    // keep the signatures they always had
    ...(l.mud.length ? [`m:${cells(l.mud)}`] : []),
    ...(l.fire.length ? [`f:${cells(l.fire)}`] : []),
  ].join('|');

/** FNV-1a, 32-bit, with a seed. */
const fnv = (s: string, seed: number): string => {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
};

/** The canonical text of a puzzle (the smallest of its 8 rotations/mirrors). */
export const canonicalLayout = (p: Puzzle): string => {
  const goals = [...p.objectives]
    .map((o) => `${o.type}x${o.count}`)
    .sort()
    .join(',');
  let l: Layout = {
    w: p.width,
    h: p.height,
    blocked: [...p.blockedCells],
    ice: [...(p.iceCells ?? [])],
    mud: [...(p.mudCells ?? [])],
    fire: [...(p.fireCells ?? [])],
    dice: p.initialDice.map((d) => ({ x: d.x, y: d.y, o: d.orientation })),
  };
  let best: string | null = null;
  for (let k = 0; k < 4; k++) {
    for (const v of [l, mirror(l)]) {
      const t = text(v, goals, p.wildcardEnabled);
      if (best === null || t < best) best = t;
    }
    l = turn(l);
  }
  return best!;
};

/** Short fingerprint, e.g. `sp-3f9a1c0e7b2d4a61`. Equal for the same puzzle. */
export const puzzleSignature = (p: Puzzle): string => {
  const c = canonicalLayout(p);
  return `sp-${fnv(c, 2166136261)}${fnv(c, 0x9e3779b9)}`;
};

/** Ids of puzzles whose fingerprint was already seen earlier in the list. */
export const findDuplicates = (
  ps: readonly Puzzle[]
): { id: string; sameAs: string; signature: string }[] => {
  const seen = new Map<string, string>();
  const out: { id: string; sameAs: string; signature: string }[] = [];
  for (const p of ps) {
    const s = puzzleSignature(p);
    const first = seen.get(s);
    if (first) out.push({ id: p.id, sameAs: first, signature: s });
    else seen.set(s, p.id);
  }
  return out;
};
