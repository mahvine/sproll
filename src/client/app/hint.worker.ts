/// <reference lib="webworker" />
import { getRuleset } from '../../shared/engine/ruleset';
import type { Action, GameState, Puzzle } from '../../shared/engine/types';
import { findHint } from './hint';

type Req = {
  id: number;
  state: GameState;
  puzzle: Puzzle;
  guide: Action[] | null;
};

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, state, puzzle, guide } = e.data;
  const rules = getRuleset(puzzle.rulesetVersion);
  const hint = rules
    ? findHint(state, puzzle, rules, undefined, guide)
    : { kind: 'none' as const };
  self.postMessage({ id, hint });
};
