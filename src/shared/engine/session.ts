import { applyAction, createInitialState } from './engine';
import type { Ruleset } from './ruleset';
import type { Action, GameState, Puzzle, Result } from './types';
import { ok } from './types';

/**
 * Undo-able run: the surviving action log plus a snapshot per step.
 * Only successful actions enter history.
 */
export type Session = {
  readonly puzzle: Puzzle;
  readonly rules: Ruleset;
  readonly actions: readonly Action[];
  readonly states: readonly GameState[];
};

export const newSession = (puzzle: Puzzle, rules: Ruleset): Session => ({
  puzzle,
  rules,
  actions: [],
  states: [createInitialState(puzzle)],
});

export const current = (s: Session): GameState =>
  s.states[s.states.length - 1]!;

export const dispatch = (s: Session, a: Action): Result<Session> => {
  const r = applyAction(current(s), s.puzzle, s.rules, a);
  if (!r.ok) return r;
  return ok({
    ...s,
    actions: [...s.actions, a],
    states: [...s.states, r.value],
  });
};

export const canUndo = (s: Session): boolean =>
  s.actions.length > 0 && current(s).status === 'ACTIVE';

export const undo = (s: Session): Session =>
  canUndo(s)
    ? { ...s, actions: s.actions.slice(0, -1), states: s.states.slice(0, -1) }
    : s;

export const restart = (s: Session): Session => newSession(s.puzzle, s.rules);
