import {
  applyAction,
  createInitialState,
  deriveObjectives,
} from '../../shared/engine/engine';
import type { Ruleset } from '../../shared/engine/ruleset';
import type { Action, GameState, Puzzle } from '../../shared/engine/types';
import { solveFrom } from '../../shared/puzzles/solver';

export type Hint =
  | { kind: 'roll'; dieId: string; direction: 'N' | 'S' | 'E' | 'W' }
  | { kind: 'plant'; dieIds: string[] }
  | { kind: 'none' };

/** Exact identity of a position: every die by id, plus planted features. */
const exactKey = (s: GameState): string =>
  [...s.dice]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((d) => `${d.id}${d.x}${d.y}${d.orientation.join('')}`)
    .join(';') +
  '#' +
  s.features
    .map((f) => f.id)
    .sort()
    .join(';');

/**
 * If the player is standing on the verified solution's path, its next step.
 * Following the hint from the start therefore always finishes within budget.
 */
export const guideStep = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset,
  guide: readonly Action[]
): Hint | null => {
  // furthest point on the path matching this position (paths may revisit one)
  const i = guideIndex(s, p, rules, guide);
  const a = i === null ? undefined : guide[i];
  if (!a) return null;
  if (a.type === 'ROLL')
    return { kind: 'roll', dieId: a.dieId, direction: a.direction };
  if (a.type === 'PLANT') return { kind: 'plant', dieIds: [...a.dieIds] };
  return null;
};

/** Index of the next guide action for this position: the last match along the path, or null. */
const guideIndex = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset,
  guide: readonly Action[]
): number | null => {
  const want = exactKey(s);
  let g = createInitialState(p);
  let found: number | null = null;
  for (let i = 0; i <= guide.length; i++) {
    if (exactKey(g) === want) found = i;
    const a = guide[i];
    if (!a) break;
    const r = applyAction(g, p, rules, a);
    if (!r.ok) break;
    g = r.value;
  }
  return found;
};

/**
 * When the position is on the solution path, the ids of the groups the
 * solution plants right here (as `a+b+c` keys); null when off the path.
 * Auto-merge uses this to hold accidental groups the solution leaves alone.
 */
export const guidePlantsHere = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset,
  guide: readonly Action[]
): Set<string> | null => {
  const i = guideIndex(s, p, rules, guide);
  if (i === null) return null;
  const keys = new Set<string>();
  for (let j = i; j < guide.length; j++) {
    const a = guide[j]!;
    if (a.type !== 'PLANT') break;
    keys.add([...a.dieIds].sort().join('+'));
  }
  return keys;
};

/**
 * Next step toward the remaining goals: the verified solution's next move when
 * the player is on its path, otherwise a bounded weighted search (not optimal).
 */
export const findHint = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset,
  maxNodes = 1500,
  guide: readonly Action[] | null = null
): Hint => {
  if (s.status !== 'ACTIVE' || deriveObjectives(s, p).allMet)
    return { kind: 'none' };
  const guided = guide ? guideStep(s, p, rules, guide) : null;
  if (guided) return guided;
  const r = solveFrom(s, p, rules, { heuristicWeight: 3, maxNodes });
  const path: Action[] =
    r.status === 'SOLVED'
      ? r.actions
      : r.status === 'UNKNOWN'
        ? (r.closestPath ?? [])
        : [];
  const first = path[0];
  if (!first || !applyAction(s, p, rules, first).ok) return { kind: 'none' };
  if (first.type === 'ROLL')
    return { kind: 'roll', dieId: first.dieId, direction: first.direction };
  if (first.type === 'PLANT')
    return { kind: 'plant', dieIds: [...first.dieIds] };
  return { kind: 'none' };
};
