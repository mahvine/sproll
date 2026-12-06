import { cellKey, inBounds, isBlocked } from '../engine/board';
import { MAX_ACTIONS, replay } from '../engine/engine';
import { isValidOrientation } from '../engine/orientation';
import { getRuleset } from '../engine/ruleset';
import type { Action, Puzzle } from '../engine/types';

export type ValidationIssue = {
  readonly path: string;
  readonly message: string;
};

const isInt = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n);

/** Schema + static checks for a puzzle definition (GDD §8). Does not prove solvability. */
export const validatePuzzle = (raw: unknown): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  if (typeof raw !== 'object' || raw === null)
    return [{ path: '', message: 'Puzzle must be an object.' }];
  const p = raw as Puzzle;
  if (typeof p.id !== 'string' || p.id.length === 0) add('id', 'Missing id.');
  if (!getRuleset(p.rulesetVersion))
    add('rulesetVersion', `Unknown ruleset ${String(p.rulesetVersion)}.`);
  if (!isInt(p.width) || p.width < 2 || p.width > 8)
    add('width', 'Width must be an integer 2..8.');
  if (!isInt(p.height) || p.height < 2 || p.height > 10)
    add('height', 'Height must be an integer 2..10.');
  if (!isInt(p.moveBudget) || p.moveBudget <= 0)
    add('moveBudget', 'Budget must be a positive integer.');
  if (typeof p.wildcardEnabled !== 'boolean')
    add('wildcardEnabled', 'Must be boolean.');
  if (p.difficulty !== undefined && ![1, 2, 3, 4].includes(p.difficulty))
    add('difficulty', 'Must be 1..4.');
  if (!Array.isArray(p.blockedCells)) add('blockedCells', 'Must be an array.');
  if (!Array.isArray(p.initialDice)) add('initialDice', 'Must be an array.');
  if (!Array.isArray(p.objectives) || p.objectives.length === 0)
    add('objectives', 'Need at least one objective.');
  if (issues.length > 0) return issues;

  const occupied = new Set<string>();
  p.blockedCells.forEach((c, i) => {
    if (!isInt(c.x) || !isInt(c.y) || !inBounds(p, c.x, c.y))
      add(`blockedCells[${i}]`, 'Out of bounds.');
    const k = cellKey(c.x, c.y);
    if (occupied.has(k)) add(`blockedCells[${i}]`, 'Duplicate blocked cell.');
    occupied.add(k);
  });
  // special ground: ice, mud, fire (each optional; one kind per cell, never on a rock)
  const ground = new Set<string>();
  const hazard = new Set<string>(); // mud and fire: no die may start there
  for (const kind of ['iceCells', 'mudCells', 'fireCells'] as const) {
    const cells = p[kind];
    if (cells === undefined) continue;
    if (!Array.isArray(cells)) {
      add(kind, 'Must be an array.');
      continue;
    }
    cells.forEach((c, i) => {
      if (!isInt(c.x) || !isInt(c.y) || !inBounds(p, c.x, c.y))
        add(`${kind}[${i}]`, 'Out of bounds.');
      const k = cellKey(c.x, c.y);
      if (occupied.has(k)) add(`${kind}[${i}]`, 'On a blocked cell.');
      if (ground.has(k))
        add(`${kind}[${i}]`, 'Cell already has special ground.');
      ground.add(k);
      if (kind !== 'iceCells') hazard.add(k);
    });
  }
  const ids = new Set<string>();
  p.initialDice.forEach((d, i) => {
    if (typeof d.id !== 'string' || d.id.length === 0)
      add(`initialDice[${i}].id`, 'Missing id.');
    if (ids.has(d.id)) add(`initialDice[${i}].id`, 'Duplicate die id.');
    ids.add(d.id);
    if (!isInt(d.x) || !isInt(d.y) || !inBounds(p, d.x, d.y))
      add(`initialDice[${i}]`, 'Out of bounds.');
    else if (isBlocked(p, d.x, d.y))
      add(`initialDice[${i}]`, 'Die on a blocked cell.');
    if (hazard.has(cellKey(d.x, d.y)))
      add(`initialDice[${i}]`, 'Die starts in mud or on fire.');
    const k = cellKey(d.x, d.y);
    if (occupied.has(k) && !isBlocked(p, d.x, d.y))
      add(`initialDice[${i}]`, 'Two dice share a cell.');
    occupied.add(k);
    if (!Array.isArray(d.orientation) || !isValidOrientation(d.orientation))
      add(
        `initialDice[${i}].orientation`,
        'Not a legal rotation of the canonical die.'
      );
  });
  const types = new Set<number>();
  let diceNeeded = 0;
  p.objectives.forEach((o, i) => {
    if (![2, 3, 4, 5, 6].includes(o.type))
      add(`objectives[${i}].type`, 'Type must be 2..6.');
    if (!isInt(o.count) || o.count < 1)
      add(`objectives[${i}].count`, 'Count must be ≥ 1.');
    if (types.has(o.type))
      add(`objectives[${i}].type`, 'Duplicate objective type.');
    types.add(o.type);
    diceNeeded += o.type * o.count;
  });
  if (diceNeeded > p.initialDice.length)
    add(
      'objectives',
      `Objectives need ${diceNeeded} dice but only ${p.initialDice.length} exist.`
    );
  return issues;
};

export type WitnessCheck =
  { ok: true; rolls: number } | { ok: false; reason: string };

/** Replay a witness and confirm it completes all objectives within budget and FINISHes. */
export const checkWitness = (
  p: Puzzle,
  witness: readonly Action[]
): WitnessCheck => {
  const rules = getRuleset(p.rulesetVersion);
  if (!rules) return { ok: false, reason: 'Unknown ruleset.' };
  if (witness.length > MAX_ACTIONS(p))
    return { ok: false, reason: 'Witness too long.' };
  const r = replay(p, rules, witness);
  if (!r.ok)
    return {
      ok: false,
      reason: `Action ${r.failedAt ?? '?'}: ${r.error.message}`,
    };
  if (r.value.state.status !== 'FINISHED')
    return { ok: false, reason: 'Witness does not FINISH.' };
  return { ok: true, rolls: r.value.state.movesUsed };
};

export const isPuzzle = (raw: unknown): raw is Puzzle =>
  validatePuzzle(raw).length === 0;

/** Keep only valid puzzle definitions from untyped JSON. */
export const loadPuzzles = (raw: readonly unknown[]): Puzzle[] =>
  raw.filter(isPuzzle);
