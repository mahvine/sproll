import { top } from '../../shared/engine/engine';
import type { Session } from '../../shared/engine/session';
import type { Die, FeatureType, GameState } from '../../shared/engine/types';

export type MergeGroup = { target: FeatureType; dieIds: string[] };

/**
 * Connected clusters of dice showing the same face N whose size is exactly N.
 * Oversized clusters are ambiguous and never merge on their own.
 */
export const exactGroups = (s: GameState): MergeGroup[] => {
  const out: MergeGroup[] = [];
  const seen = new Set<string>();
  for (const d of s.dice) {
    const face = top(d);
    if (face === 1 || seen.has(d.id)) continue;
    const comp = [d];
    seen.add(d.id);
    for (let i = 0; i < comp.length; i++) {
      const c = comp[i]!;
      for (const o of s.dice)
        if (
          !seen.has(o.id) &&
          top(o) === face &&
          Math.abs(o.x - c.x) + Math.abs(o.y - c.y) === 1
        ) {
          seen.add(o.id);
          comp.push(o);
        }
    }
    if (comp.length === face)
      out.push({ target: face, dieIds: comp.map((x) => x.id).sort() });
  }
  return out;
};

/** Groups that became exactly-sized because of the last roll (not ones already sitting there). */
type Cluster = { face: FeatureType; dice: Die[] };

/** Connected clusters of dice showing the same face (1s never merge on their own). */
const clusters = (s: GameState): Cluster[] => {
  const out: Cluster[] = [];
  const seen = new Set<string>();
  for (const d of s.dice) {
    const face = top(d);
    if (face === 1 || seen.has(d.id)) continue;
    const comp = [d];
    seen.add(d.id);
    for (let i = 0; i < comp.length; i++) {
      const c = comp[i]!;
      for (const o of s.dice)
        if (
          !seen.has(o.id) &&
          top(o) === face &&
          Math.abs(o.x - c.x) + Math.abs(o.y - c.y) === 1
        ) {
          seen.add(o.id);
          comp.push(o);
        }
    }
    out.push({ face, dice: comp });
  }
  return out;
};

const clusterKey = (c: Cluster) =>
  `${c.face}:${c.dice
    .map((d) => d.id)
    .sort()
    .join('+')}`;
const adjacent = (a: Die, b: Die) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

/**
 * From an oversized cluster, the connected set of exactly n dice to merge:
 * it must include `must` (the die just rolled) when given; among the options
 * the most compact wins (smallest footprint, then most shared edges), so the
 * die left over is the one hanging off the edge. Ties break on ids.
 */
const pickSubset = (
  dice: readonly Die[],
  n: number,
  must?: string
): Die[] | null => {
  const starts = must ? dice.filter((d) => d.id === must) : [...dice];
  const seen = new Set<string>();
  let frontier: Die[][] = starts.map((d) => [d]);
  for (let size = 1; size < n; size++) {
    const next: Die[][] = [];
    for (const set of frontier)
      for (const d of dice) {
        if (set.includes(d) || !set.some((x) => adjacent(x, d))) continue;
        const grown = [...set, d];
        const k = grown
          .map((x) => x.id)
          .sort()
          .join('+');
        if (seen.has(k)) continue;
        seen.add(k);
        next.push(grown);
      }
    frontier = next;
  }
  const score = (set: Die[]) => {
    const xs = set.map((d) => d.x);
    const ys = set.map((d) => d.y);
    const area =
      (Math.max(...xs) - Math.min(...xs) + 1) *
      (Math.max(...ys) - Math.min(...ys) + 1);
    let edges = 0;
    for (let i = 0; i < set.length; i++)
      for (let j = i + 1; j < set.length; j++)
        if (adjacent(set[i]!, set[j]!)) edges++;
    return {
      area,
      edges,
      key: set
        .map((d) => d.id)
        .sort()
        .join('+'),
    };
  };
  const ranked = frontier
    .map((set) => ({ set, ...score(set) }))
    .sort(
      (a, b) => a.area - b.area || b.edges - a.edges || (a.key < b.key ? -1 : 1)
    );
  return ranked[0]?.set ?? null;
};

/**
 * Groups that merge on their own after a roll: every cluster the roll created
 * or changed with at least N dice showing N. An exact cluster merges whole;
 * an oversized one merges N of its dice (keeping the die just rolled) and the
 * extra stays a die. Clusters the roll didn't touch stay as they are.
 */
export const mergesAfterRoll = (
  before: GameState,
  after: GameState,
  rolledDieId?: string
): MergeGroup[] => {
  const had = new Set(clusters(before).map(clusterKey));
  const out: MergeGroup[] = [];
  for (const c of clusters(after)) {
    if (c.dice.length < c.face || had.has(clusterKey(c))) continue;
    const must =
      rolledDieId && c.dice.some((d) => d.id === rolledDieId)
        ? rolledDieId
        : undefined;
    const set =
      c.dice.length === c.face ? c.dice : pickSubset(c.dice, c.face, must);
    if (set) out.push({ target: c.face, dieIds: set.map((d) => d.id).sort() });
  }
  return out;
};

/** @deprecated name kept for older call sites; same as mergesAfterRoll without a rolled die. */
export const newlyExact = (before: GameState, after: GameState): MergeGroup[] =>
  mergesAfterRoll(before, after);

/**
 * Undo one player turn. An automatic merge is part of the roll that caused
 * it, so when the latest actions are plantings of groups that roll made
 * exact, the roll is taken back together with them (restoring the roll
 * count). Anything else undoes just the last action.
 */
export const undoTurn = (s: Session): Session => {
  const n = s.actions.length;
  if (n === 0) return s;
  let k = n;
  while (k > 0 && s.actions[k - 1]!.type === 'PLANT') k--;
  let cut = n - 1;
  const rolled = k > 0 ? s.actions[k - 1] : undefined;
  if (k < n && rolled?.type === 'ROLL') {
    const made = new Set(
      mergesAfterRoll(s.states[k - 1]!, s.states[k]!, rolled.dieId).map((g) =>
        g.dieIds.join('+')
      )
    );
    const allAuto = s.actions
      .slice(k)
      .every(
        (a) => a.type === 'PLANT' && made.has([...a.dieIds].sort().join('+'))
      );
    if (allAuto) cut = k - 1;
  }
  return {
    ...s,
    actions: s.actions.slice(0, cut),
    states: s.states.slice(0, cut + 1),
  };
};
