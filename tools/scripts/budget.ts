import {
  RULESET_V1,
  applyAction,
  createInitialState,
  deriveObjectives,
  findPlantCandidates,
  type Action,
  type GameState,
  type Puzzle,
} from '../../src/shared/engine/index';
import { pickAutoMerge } from '../../src/client/app/autoMerge';
import { findHint } from '../../src/client/app/hint';

/** Spare rolls on top of a known solution: half again, never fewer than 4. */
export const budgetFor = (referenceRolls: number): number => referenceRolls + Math.max(4, Math.ceil(referenceRolls * 0.5));

/**
 * Play the puzzle the way the client does: follow the hint, auto-merge the
 * group a roll completes, finish when goals are met. Returns the action log,
 * or null if it fails to finish within `maxRolls`.
 */
export const playWithHints = (p: Puzzle, maxRolls = 40, useRealBudget = false): Action[] | null => {
  const rules = RULESET_V1;
  const unbounded: Puzzle = useRealBudget ? p : { ...p, moveBudget: 999 };
  let s: GameState = createInitialState(unbounded);
  const log: Action[] = [];
  const apply = (a: Action) => {
    const r = applyAction(s, unbounded, rules, a);
    if (!r.ok) throw new Error(`${p.id}: ${r.error.message}`);
    s = r.value;
    log.push(a);
  };
  while (!deriveObjectives(s, unbounded).allMet) {
    if (s.movesUsed >= maxRolls) return null;
    const h = findHint(s, unbounded, rules);
    if (h.kind === 'plant') {
      const c = findPlantCandidates(s, unbounded, rules).find((k) => k.dieIds.join() === [...h.dieIds].sort().join());
      if (!c) return null;
      apply({ type: 'PLANT', dieIds: c.dieIds, target: c.target });
      continue;
    }
    if (h.kind !== 'roll' || s.movesUsed >= unbounded.moveBudget) return null;
    apply({ type: 'ROLL', dieId: h.dieId, direction: h.direction });
    const g = pickAutoMerge(s, findPlantCandidates(s, unbounded, rules), h.dieId);
    if (g) apply({ type: 'PLANT', dieIds: g.dieIds, target: g.target });
  }
  apply({ type: 'FINISH' });
  return log;
};
