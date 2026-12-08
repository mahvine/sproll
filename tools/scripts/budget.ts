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
import { mergesAfterRoll } from '../../src/client/app/autoMerge';
import { findHint, guidePlantsHere } from '../../src/client/app/hint';

/**
 * Spare rolls over the reference playthrough, by difficulty tier. Roomy enough
 * that more than one route works (was 3/2/1/1; raised by 3 on easy/medium
 * days and 6 on hard/hardest days, where players got stuck most).
 */
export const SLACK: Readonly<Record<Difficulty, number>> = {
  1: 6,
  2: 5,
  3: 7,
  4: 7,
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
  // loops (a die rolled out and back) are cut first: they only waste rolls
  const playable = [
    hintLog ? removeLoops(p, hintLog) : null,
    ...others.flatMap((c) => {
      const clean = removeLoops(p, c);
      return [
        replayWithAutoMerge(p, clean),
        replayWithAutoMerge(p, clean, true),
      ];
    }),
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
  hintNodes = 1500,
  guide: readonly Action[] | null = null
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
    const h = findHint(s, unbounded, rules, hintNodes, guide);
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
    // mirror the client: on the guide's path, merge only what the guide merges here
    const onPath = guide ? guidePlantsHere(s, unbounded, rules, guide) : null;
    for (const g of mergesAfterRoll(before, s, h.dieId))
      if (!onPath || onPath.has(g.dieIds.join('+')))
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
    for (const g of mergesAfterRoll(before, s, a.dieId)) {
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

/**
 * Cut loops out of a path: whenever a position repeats (e.g. a die rolled out
 * and back), drop the actions in between. Shorter path, same end state.
 */
export const removeLoops = (
  p: Puzzle,
  actions: readonly Action[]
): Action[] => {
  const rules = RULESET_V1;
  const unbounded: Puzzle = { ...p, moveBudget: 999 };
  const key = (st: GameState) =>
    st.status +
    '|' +
    [...st.dice]
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((d) => `${d.id}${d.x}${d.y}${d.orientation.join('')}`)
      .join(';') +
    '#' +
    st.features
      .map((f) => f.id)
      .sort()
      .join(';');
  let out = [...actions];
  for (let changed = true; changed;) {
    changed = false;
    let s = createInitialState(unbounded);
    const seen = new Map<string, number>([[key(s), 0]]);
    for (let i = 0; i < out.length; i++) {
      const r = applyAction(s, unbounded, rules, out[i]!);
      if (!r.ok) return [...actions];
      s = r.value;
      const k = key(s);
      const first = seen.get(k);
      if (first !== undefined) {
        out = [...out.slice(0, first), ...out.slice(i + 1)];
        changed = true;
        break;
      }
      seen.set(k, i + 1);
    }
  }
  return out;
};
