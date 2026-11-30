import { cellKey } from '../engine/board';
import {
  applyAction,
  createInitialState,
  deriveObjectives,
  findPlantCandidates,
  legalRolls,
  top,
} from '../engine/engine';
import { orientationIndex } from '../engine/orientation';
import type { Ruleset } from '../engine/ruleset';
import type {
  Action,
  Die,
  FeatureType,
  GameState,
  Puzzle,
} from '../engine/types';

export type SolveResult =
  | {
      status: 'SOLVED';
      actions: Action[];
      rolls: number;
      optimal: boolean;
      nodes: number;
    }
  | { status: 'UNSOLVABLE'; nodes: number }
  | {
      status: 'UNKNOWN';
      nodes: number;
      reason: string;
      closestPath?: Action[];
    };

export type SolveOptions = {
  maxNodes?: number;
  /** 0 = exact uniform-cost search (proves optimality); >0 = weighted heuristic (witness only). */
  heuristicWeight?: number;
};

/**
 * State key. Dice are interchangeable for completion purposes, so they are
 * canonicalised by position+orientation; features keep type + cells.
 */
export const stateKey = (s: GameState): string => {
  const dice = s.dice
    .map((d) => `${d.x},${d.y},${orientationIndex(d.orientation)}`)
    .sort()
    .join(';');
  const feats = s.features
    .map(
      (f) =>
        `${f.type}:${f.cells
          .map((c) => cellKey(c.x, c.y))
          .sort()
          .join('|')}`
    )
    .sort()
    .join(';');
  return `${dice}#${feats}`;
};

const unmetTypes = (s: GameState, p: Puzzle): FeatureType[] =>
  deriveObjectives(s, p)
    .items.filter((i) => !i.met)
    .map((i) => i.type);

/** Largest orthogonally connected set of dice showing `face`. */
const largestCluster = (dice: readonly Die[], face: number): number => {
  const pool = dice.filter((d) => top(d) === face);
  const seen = new Set<string>();
  let best = 0;
  for (const d of pool) {
    if (seen.has(d.id)) continue;
    let size = 0;
    const stack = [d];
    seen.add(d.id);
    while (stack.length > 0) {
      const c = stack.pop()!;
      size++;
      for (const o of pool)
        if (
          !seen.has(o.id) &&
          Math.abs(o.x - c.x) + Math.abs(o.y - c.y) === 1
        ) {
          seen.add(o.id);
          stack.push(o);
        }
    }
    best = Math.max(best, size);
  }
  return best;
};

/** Inadmissible guidance: missing faces plus missing cluster size per unmet type. */
const heuristic = (s: GameState, p: Puzzle): number => {
  let h = 0;
  for (const t of unmetTypes(s, p)) {
    const showing = s.dice.filter((d: Die) => top(d) === t).length;
    h +=
      Math.max(0, t - showing) +
      Math.max(0, t - Math.min(t, largestCluster(s.dice, t)));
  }
  return h;
};

type Node = { s: GameState; g: number; f: number; path: Action[] };

/** Small binary heap keyed on f then g. */
class Heap {
  private a: Node[] = [];
  get size() {
    return this.a.length;
  }
  push(n: Node) {
    this.a.push(n);
    let i = this.a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.less(this.a[p]!, this.a[i]!)) break;
      [this.a[p], this.a[i]] = [this.a[i]!, this.a[p]!];
      i = p;
    }
  }
  pop(): Node | undefined {
    const top = this.a[0];
    const last = this.a.pop();
    if (this.a.length > 0 && last) {
      this.a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.a.length && this.less(this.a[l]!, this.a[m]!)) m = l;
        if (r < this.a.length && this.less(this.a[r]!, this.a[m]!)) m = r;
        if (m === i) break;
        [this.a[m], this.a[i]] = [this.a[i]!, this.a[m]!];
        i = m;
      }
    }
    return top;
  }
  private less(x: Node, y: Node) {
    return x.f < y.f || (x.f === y.f && x.g > y.g);
  }
}

/**
 * Find a roll sequence + plantings that satisfies every objective.
 * Rolls cost 1, plantings cost 0. Only plantings of still-needed types are
 * expanded: an unneeded feature only adds an obstacle, so it never helps.
 * Uses the same pure engine as gameplay.
 */
export const solve = (
  p: Puzzle,
  rules: Ruleset,
  opts: SolveOptions = {}
): SolveResult => solveFrom(createInitialState(p), p, rules, opts);

/** Same search, starting from any reachable state (used for hints). */
export const solveFrom = (
  start: GameState,
  p: Puzzle,
  rules: Ruleset,
  opts: SolveOptions = {}
): SolveResult => {
  const maxNodes = opts.maxNodes ?? 200_000;
  const w = opts.heuristicWeight ?? 0;
  let closest: { h: number; g: number; path: Action[] } = {
    h: Infinity,
    g: 0,
    path: [],
  };
  const best = new Map<string, number>();
  const heap = new Heap();
  heap.push({ s: start, g: 0, f: w * heuristic(start, p), path: [] });
  best.set(stateKey(start), 0);
  let nodes = 0;
  while (heap.size > 0) {
    const n = heap.pop()!;
    if ((best.get(stateKey(n.s)) ?? Infinity) < n.g) continue;
    nodes++;
    const h = heuristic(n.s, p);
    if (
      n.path.length > 0 &&
      (h < closest.h || (h === closest.h && n.g < closest.g))
    )
      closest = { h, g: n.g, path: n.path };
    if (nodes > maxNodes)
      return {
        status: 'UNKNOWN',
        nodes,
        reason: 'node limit',
        closestPath: closest.path,
      };
    if (deriveObjectives(n.s, p).allMet) {
      return {
        status: 'SOLVED',
        actions: [...n.path, { type: 'FINISH' }],
        rolls: n.g,
        optimal: w === 0,
        nodes,
      };
    }
    const needed = new Set(unmetTypes(n.s, p));
    const succ: { a: Action; s: GameState; cost: number }[] = [];
    for (const c of findPlantCandidates(n.s, p, rules)) {
      if (!needed.has(c.target)) continue;
      const a: Action = { type: 'PLANT', dieIds: c.dieIds, target: c.target };
      const r = applyAction(n.s, p, rules, a);
      if (r.ok) succ.push({ a, s: r.value, cost: 0 });
    }
    if (n.s.movesUsed < p.moveBudget) {
      for (const d of n.s.dice) {
        for (const lr of legalRolls(n.s, p, d.id)) {
          const a: Action = {
            type: 'ROLL',
            dieId: d.id,
            direction: lr.direction,
          };
          const r = applyAction(n.s, p, rules, a);
          if (r.ok) succ.push({ a, s: r.value, cost: 1 });
        }
      }
    }
    for (const { a, s, cost } of succ) {
      const g = n.g + cost;
      const k = stateKey(s);
      if ((best.get(k) ?? Infinity) <= g) continue;
      best.set(k, g);
      heap.push({ s, g, f: g + w * heuristic(s, p), path: [...n.path, a] });
    }
  }
  return { status: 'UNSOLVABLE', nodes };
};
