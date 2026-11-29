import { applyAction, deriveObjectives } from '../../shared/engine/engine';
import type { Ruleset } from '../../shared/engine/ruleset';
import type { Action, GameState, Puzzle } from '../../shared/engine/types';
import { solveFrom } from '../../shared/puzzles/solver';

export type Hint =
  | { kind: 'roll'; dieId: string; direction: 'N' | 'S' | 'E' | 'W' }
  | { kind: 'plant'; dieIds: string[] }
  | { kind: 'none' };

/**
 * Bounded weighted search toward the remaining goals; returns only the next
 * step. Not guaranteed optimal. Small node limit keeps it to a short burst.
 */
export const findHint = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset,
  maxNodes = 1500
): Hint => {
  if (s.status !== 'ACTIVE' || deriveObjectives(s, p).allMet)
    return { kind: 'none' };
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
