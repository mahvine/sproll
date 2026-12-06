import {
  areAdjacent,
  inBounds,
  isBlocked,
  isFire,
  isIce,
  isMud,
  isConnected,
  occupantAt,
} from './board';
import { DELTA, DIRECTIONS, isValidOrientation, rotate } from './orientation';
import type { Ruleset } from './ruleset';
import {
  fail,
  ok,
  type Action,
  type Cell,
  type Die,
  type Direction,
  type Face,
  type Feature,
  type FeatureType,
  type GameState,
  type Puzzle,
  type Result,
} from './types';

export const createInitialState = (puzzle: Puzzle): GameState => ({
  puzzleId: puzzle.id,
  rulesetVersion: puzzle.rulesetVersion,
  dice: puzzle.initialDice.map((d) => ({ ...d, orientation: d.orientation })),
  features: [],
  movesUsed: 0,
  status: 'ACTIVE',
  firstCompletionMoves: null,
});

export const remainingMoves = (s: GameState, p: Puzzle): number =>
  p.moveBudget - s.movesUsed;

export type LegalRoll = {
  direction: Direction;
  x: number;
  y: number;
  top: Face;
  /** The cell right next to the die it rolls onto first (where the ghost is drawn). */
  step: Cell;
  /** The die would land on fire and burn up. */
  burns?: boolean;
  /** The die would end in mud, stuck for good. */
  sticks?: boolean;
};

/** Where a roll ends: the die (turned once) or, on fire, the cell it burned on. */
type Travel = { die: Die; burnedAt: Cell | null; stuck: boolean };

const checkRoll = (
  s: GameState,
  p: Puzzle,
  dieId: string,
  dir: Direction
): Result<Travel> => {
  if (s.status !== 'ACTIVE')
    return fail('RUN_FINISHED', 'The run is finished.');
  if (remainingMoves(s, p) <= 0) return fail('NO_MOVES', 'No rolls remaining.');
  const die = s.dice.find((d) => d.id === dieId);
  if (!die) return fail('UNKNOWN_DIE', `No die ${dieId}.`);
  if (isMud(p, die.x, die.y)) return fail('STUCK', 'This die is stuck in mud.');
  const { dx, dy } = DELTA[dir];
  const x = die.x + dx;
  const y = die.y + dy;
  if (!inBounds(p, x, y))
    return fail('OUT_OF_BOUNDS', 'Destination is off the board.');
  if (isBlocked(p, x, y)) return fail('BLOCKED', 'Destination is blocked.');
  if (occupantAt(p, s, x, y).kind !== 'empty')
    return fail('OCCUPIED', 'Destination is occupied.');
  const orientation = rotate(die.orientation, dir);
  // walk the die cell by cell: fire burns it, mud holds it, ice slides it on
  let fx = x;
  let fy = y;
  for (;;) {
    if (isFire(p, s, fx, fy))
      return ok({
        die: { ...die, x: fx, y: fy, orientation },
        burnedAt: { x: fx, y: fy },
        stuck: false,
      });
    if (isMud(p, fx, fy))
      return ok({
        die: { ...die, x: fx, y: fy, orientation },
        burnedAt: null,
        stuck: true,
      });
    if (!isIce(p, fx, fy)) break;
    const nx = fx + dx;
    const ny = fy + dy;
    if (!inBounds(p, nx, ny) || occupantAt(p, s, nx, ny).kind !== 'empty')
      break;
    fx = nx;
    fy = ny;
  }
  return ok({
    die: { ...die, x: fx, y: fy, orientation },
    burnedAt: null,
    stuck: false,
  });
};

/** Legal destinations for a die, each with the resulting top face. */
export const legalRolls = (
  s: GameState,
  p: Puzzle,
  dieId: string
): LegalRoll[] => {
  const out: LegalRoll[] = [];
  const from = s.dice.find((d) => d.id === dieId);
  if (!from) return out;
  for (const d of DIRECTIONS) {
    const r = checkRoll(s, p, dieId, d);
    if (r.ok)
      out.push({
        direction: d,
        x: r.value.die.x,
        y: r.value.die.y,
        step: { x: from.x + DELTA[d].dx, y: from.y + DELTA[d].dy },
        top: r.value.die.orientation[0],
        ...(r.value.burnedAt ? { burns: true } : {}),
        ...(r.value.stuck ? { sticks: true } : {}),
      });
  }
  return out;
};

export const top = (d: Die): Face => d.orientation[0];

/** Validate a planting selection; returns the feature type on success. */
export const validatePlant = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset,
  dieIds: readonly string[],
  target: FeatureType
): Result<Die[]> => {
  if (s.status !== 'ACTIVE')
    return fail('RUN_FINISHED', 'The run is finished.');
  if (![2, 3, 4, 5, 6].includes(target))
    return fail('BAD_ACTION', 'Invalid target.');
  if (new Set(dieIds).size !== dieIds.length)
    return fail('DUPLICATE_DIE', 'A die was selected twice.');
  if (dieIds.length !== target)
    return fail(
      'BAD_GROUP_SIZE',
      `A ${target}-feature needs exactly ${target} dice.`
    );
  const dice: Die[] = [];
  for (const id of dieIds) {
    const d = s.dice.find((x) => x.id === id);
    if (!d) return fail('UNKNOWN_DIE', `No die ${id}.`);
    dice.push(d);
  }
  const wild = dice.filter((d) => top(d) === 1).length;
  const mismatched = dice.filter(
    (d) => top(d) !== target && top(d) !== 1
  ).length;
  if (mismatched > 0)
    return fail('FACE_MISMATCH', `All dice must show ${target}.`);
  if (wild > 0) {
    if (!p.wildcardEnabled)
      return fail('FACE_MISMATCH', `All dice must show ${target}.`);
    if (wild > 1 || target < rules.wildcardMinGroup)
      return fail(
        'WILDCARD_NOT_ALLOWED',
        'At most one wildcard, and only in groups of 3 or more.'
      );
  }
  if (!isConnected(dice))
    return fail('NOT_CONNECTED', 'Dice must be orthogonally connected.');
  return ok(dice);
};

export const featureId = (dieIds: readonly string[]): string =>
  `f:${[...dieIds].sort().join('+')}`;

/** Count planted features by type. */
export const featureCounts = (s: GameState): Record<FeatureType, number> => {
  const c: Record<FeatureType, number> = { 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  for (const f of s.features) c[f.type] += 1;
  return c;
};

export type ObjectiveProgress = {
  type: FeatureType;
  required: number;
  planted: number;
  met: boolean;
};

export const deriveObjectives = (
  s: GameState,
  p: Puzzle
): { items: ObjectiveProgress[]; allMet: boolean } => {
  const counts = featureCounts(s);
  const items = p.objectives.map((o) => ({
    type: o.type,
    required: o.count,
    planted: counts[o.type],
    met: counts[o.type] >= o.count,
  }));
  return { items, allMet: items.every((i) => i.met) };
};

const withCompletion = (s: GameState, p: Puzzle): GameState =>
  s.firstCompletionMoves === null && deriveObjectives(s, p).allMet
    ? { ...s, firstCompletionMoves: s.movesUsed }
    : s;

export const applyAction = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset,
  a: Action
): Result<GameState> => {
  if (s.puzzleId !== p.id)
    return fail('WRONG_PUZZLE', 'State belongs to another puzzle.');
  if (s.rulesetVersion !== rules.version || p.rulesetVersion !== rules.version)
    return fail('WRONG_RULESET', 'Ruleset mismatch.');
  switch (a.type) {
    case 'ROLL': {
      if (!DIRECTIONS.includes(a.direction))
        return fail('BAD_ACTION', 'Invalid direction.');
      const r = checkRoll(s, p, a.dieId, a.direction);
      if (!r.ok) return r;
      const { die: moved, burnedAt } = r.value;
      if (burnedAt)
        // the die burns up and the fire goes out
        return ok({
          ...s,
          dice: s.dice.filter((d) => d.id !== moved.id),
          burned: [...(s.burned ?? []), burnedAt],
          movesUsed: s.movesUsed + 1,
        });
      return ok({
        ...s,
        dice: s.dice.map((d) => (d.id === moved.id ? moved : d)),
        movesUsed: s.movesUsed + 1,
      });
    }
    case 'PLANT': {
      const r = validatePlant(s, p, rules, a.dieIds, a.target);
      if (!r.ok) return r;
      const ids = new Set(a.dieIds);
      const sorted = [...r.value].sort((x, y) => (x.id < y.id ? -1 : 1));
      const feature: Feature = {
        id: featureId(a.dieIds),
        type: a.target,
        cells: sorted.map((d) => ({ x: d.x, y: d.y })),
        wildcard: sorted.some((d) => top(d) === 1),
      };
      return ok(
        withCompletion(
          {
            ...s,
            dice: s.dice.filter((d) => !ids.has(d.id)),
            features: [...s.features, feature],
          },
          p
        )
      );
    }
    case 'FINISH': {
      if (s.status !== 'ACTIVE')
        return fail('RUN_FINISHED', 'The run is finished.');
      if (!deriveObjectives(s, p).allMet)
        return fail('OBJECTIVES_UNMET', 'Objectives are not met yet.');
      return ok({ ...s, status: 'FINISHED' });
    }
    default:
      return fail('BAD_ACTION', 'Unknown action.');
  }
};

/** A plant candidate: exactly-N connected subset, deduplicated by sorted IDs + target. */
export type PlantCandidate = {
  target: FeatureType;
  dieIds: string[];
  wildcard: boolean;
};

/**
 * Enumerate every valid exact-size planting subset. Grows connected sets one
 * neighbour at a time with key-based deduplication (boards are small).
 */
export const findPlantCandidates = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset
): PlantCandidate[] => {
  if (s.status !== 'ACTIVE') return [];
  const out: PlantCandidate[] = [];
  for (const target of [2, 3, 4, 5, 6] as const) {
    const allowWild = p.wildcardEnabled && target >= rules.wildcardMinGroup;
    const pool = s.dice.filter(
      (d) => top(d) === target || (allowWild && top(d) === 1)
    );
    if (
      pool.filter((d) => top(d) === target).length <
      target - (allowWild ? 1 : 0)
    )
      continue;
    const seen = new Set<string>();
    let frontier: Die[][] = pool
      .filter((d) => top(d) === target)
      .map((d) => [d]);
    for (const f of frontier) seen.add(f[0]!.id);
    for (let size = 1; size < target; size++) {
      const next: Die[][] = [];
      for (const set of frontier) {
        const wilds = set.filter((d) => top(d) === 1).length;
        for (const cand of pool) {
          if (set.includes(cand)) continue;
          if (top(cand) === 1 && wilds >= 1) continue;
          if (!set.some((d) => areAdjacent(d, cand))) continue;
          const grown = [...set, cand];
          const key = grown
            .map((d) => d.id)
            .sort()
            .join('+');
          if (seen.has(key)) continue;
          seen.add(key);
          next.push(grown);
        }
      }
      frontier = next;
    }
    for (const set of frontier) {
      const ids = set.map((d) => d.id).sort();
      out.push({
        target,
        dieIds: ids,
        wildcard: set.some((d) => top(d) === 1),
      });
    }
  }
  return out;
};

export type ReplayResult = { state: GameState; states: GameState[] };

export const MAX_ACTIONS = (p: Puzzle): number =>
  p.moveBudget + Math.floor(p.initialDice.length / 2) + 1;

/** Replay a full action log from the initial state. Fails on the first illegal action. */
export const replay = (
  p: Puzzle,
  rules: Ruleset,
  actions: readonly Action[]
): Result<ReplayResult> & { failedAt?: number } => {
  if (!Array.isArray(actions))
    return fail('BAD_ACTION', 'Actions must be an array.');
  if (actions.length > MAX_ACTIONS(p))
    return fail('TOO_MANY_ACTIONS', 'Action log too long.');
  let s = createInitialState(p);
  const states = [s];
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i];
    if (!isActionShape(a))
      return {
        ...fail('BAD_ACTION', `Malformed action at ${i}.`),
        failedAt: i,
      };
    const r = applyAction(s, p, rules, a);
    if (!r.ok) return { ...r, failedAt: i };
    s = r.value;
    states.push(s);
  }
  return ok({ state: s, states });
};

/** Structural check for untrusted input. */
export const isActionShape = (a: unknown): a is Action => {
  if (typeof a !== 'object' || a === null) return false;
  const o = a as Record<string, unknown>;
  if (o.type === 'FINISH') return Object.keys(o).length === 1;
  if (o.type === 'ROLL')
    return (
      typeof o.dieId === 'string' &&
      typeof o.direction === 'string' &&
      DIRECTIONS.includes(o.direction as Direction)
    );
  if (o.type === 'PLANT')
    return (
      Array.isArray(o.dieIds) &&
      o.dieIds.length <= 6 &&
      o.dieIds.every((x) => typeof x === 'string') &&
      typeof o.target === 'number' &&
      [2, 3, 4, 5, 6].includes(o.target)
    );
  return false;
};

export const isValidDieOrientation = (d: Die): boolean =>
  isValidOrientation(d.orientation);
