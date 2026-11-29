import {
  RULESET_V1,
  applyAction,
  createInitialState,
  deriveObjectives,
  findPlantCandidates,
  type Action,
  type Difficulty,
  type GameState,
  type Puzzle,
} from '../../src/shared/engine/index';
import { newlyExact } from '../../src/client/app/autoMerge';
import { findHint } from '../../src/client/app/hint';

/** Spare rolls over the hint playthrough, by difficulty tier (tight on purpose). */
export const SLACK: Readonly<Record<Difficulty, number>> = {
  1: 3,
  2: 2,
  3: 1,
  4: 1,
};

export const budgetFor = (
  referenceRolls: number,
  difficulty: Difficulty = 1
): number => referenceRolls + SLACK[difficulty];

/**
 * Shortest playable reference: the hint playthrough, or another path (e.g. the
 * generator's unscramble witness) replayed with auto-merge, optionally holding
 * groups the path doesn't plan to plant.
 */
export const bestPlayablePath = (
  p: Puzzle,
  hintLog: Action[] | null,
  others: readonly (readonly Action[])[]
): Action[] | null => {
  // the hint playthrough is already game-faithful (bulb merges included)
  const playable = [
    hintLog,
    ...others.flatMap((c) => [
      replayWithAutoMerge(p, c),
      replayWithAutoMerge(p, c, true),
    ]),
  ]
    .filter((c): c is Action[] => c !== null)
    .sort(
      (a, b) =>
        a.filter((x) => x.type === 'ROLL').length -
        b.filter((x) => x.type === 'ROLL').length
    );
  return playable[0] ?? null;
};

/**
 * Play the puzzle the way the client does: follow the hint, auto-merge the
 * group a roll completes, finish when goals are met. Returns the action log,
 * or null if it fails to finish within `maxRolls`.
 */
export const playWithHints = (
  p: Puzzle,
  maxRolls = 40,
  useRealBudget = false,
  hintNodes = 1500
): Action[] | null => {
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
    const h = findHint(s, unbounded, rules, hintNodes);
    if (h.kind === 'plant') {
      const c = findPlantCandidates(s, unbounded, rules).find(
        (k) => k.dieIds.join() === [...h.dieIds].sort().join()
      );
      if (!c) return null;
      apply({ type: 'PLANT', dieIds: c.dieIds, target: c.target });
      continue;
    }
    if (h.kind !== 'roll' || s.movesUsed >= unbounded.moveBudget) return null;
    const before = s;
    apply({ type: 'ROLL', dieId: h.dieId, direction: h.direction });
    for (const g of newlyExact(before, s))
      apply({ type: 'PLANT', dieIds: g.dieIds, target: g.target });
    if (deriveObjectives(s, unbounded).allMet) break;
  }
  apply({ type: 'FINISH' });
  return log;
};

/**
 * Replay a sequence of rolls with the client's auto-merge rule (merge the
 * group a roll completes; finish once goals are met). Returns the full log if
 * that reaches every goal, i.e. a path a player can really play.
 */
export const replayWithAutoMerge = (
  p: Puzzle,
  actions: readonly Action[],
  holdOthers = false
): Action[] | null => {
  // with holdOthers, only the groups the path itself plants are merged; any
  // other group a roll completes is held (the player taps it), as in the game
  const planned = new Set(
    actions.flatMap((a) =>
      a.type === 'PLANT' ? [[...a.dieIds].sort().join('+')] : []
    )
  );
  const rules = RULESET_V1;
  const unbounded: Puzzle = { ...p, moveBudget: 999 };
  let s: GameState = createInitialState(unbounded);
  const log: Action[] = [];
  for (const a of actions) {
    if (a.type !== 'ROLL') continue;
    const before = s;
    const r = applyAction(s, unbounded, rules, a);
    if (!r.ok) return null;
    s = r.value;
    log.push(a);
    for (const g of newlyExact(before, s)) {
      if (holdOthers && !planned.has(g.dieIds.join('+'))) continue;
      const pr = applyAction(s, unbounded, rules, {
        type: 'PLANT',
        dieIds: g.dieIds,
        target: g.target,
      });
      if (!pr.ok) return null;
      s = pr.value;
      log.push({ type: 'PLANT', dieIds: g.dieIds, target: g.target });
      if (deriveObjectives(s, unbounded).allMet) break;
    }
    if (deriveObjectives(s, unbounded).allMet)
      return [...log, { type: 'FINISH' }];
  }
  return null;
};
