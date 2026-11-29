/// <reference lib="webworker" />
import { getRuleset } from '../../shared/engine/ruleset';
import type { GameState, Puzzle } from '../../shared/engine/types';
import { findHint } from './hint';

type Req = { id: number; state: GameState; puzzle: Puzzle };

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, state, puzzle } = e.data;
  const rules = getRuleset(puzzle.rulesetVersion);
  const hint = rules
    ? findHint(state, puzzle, rules)
    : { kind: 'none' as const };
  self.postMessage({ id, hint });
};
