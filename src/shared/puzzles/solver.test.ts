import { describe, expect, it } from 'vitest';
import {
  ALL_ORIENTATIONS,
  RULESET_V1,
  rotate,
  type Die,
  type Puzzle,
} from '../engine/index';
import { checkWitness, validatePuzzle } from './validate';
import { solve } from './solver';

const o2 = ALL_ORIENTATIONS.find((o) => o[0] === 2)!;

describe('solver', () => {
  it('finds an optimal one-roll solution and witness replays', () => {
    // b shows 2 after rolling W from a rotated state
    const bOrient = rotate(o2, 'E'); // rolling W restores o2 (top 2)
    const dice: Die[] = [
      { id: 'a', x: 0, y: 0, orientation: o2 },
      { id: 'b', x: 2, y: 0, orientation: bOrient },
    ];
    const p: Puzzle = {
      id: 't',
      rulesetVersion: '1',
      width: 4,
      height: 3,
      initialDice: dice,
      blockedCells: [],
      moveBudget: 4,
      objectives: [{ type: 2, count: 1 }],
      wildcardEnabled: false,
    };
    expect(validatePuzzle(p)).toEqual([]);
    const r = solve(p, RULESET_V1);
    expect(r.status).toBe('SOLVED');
    if (r.status === 'SOLVED') {
      expect(r.rolls).toBe(1);
      expect(r.optimal).toBe(true);
      expect(checkWitness(p, r.actions)).toEqual({ ok: true, rolls: 1 });
    }
  });
  it('reports UNKNOWN on node limit and UNSOLVABLE when exhausted', () => {
    const p: Puzzle = {
      id: 'u',
      rulesetVersion: '1',
      width: 2,
      height: 2,
      initialDice: [{ id: 'a', x: 0, y: 0, orientation: o2 }],
      blockedCells: [],
      moveBudget: 3,
      objectives: [{ type: 2, count: 1 }],
      wildcardEnabled: false,
    };
    expect(validatePuzzle(p).length).toBeGreaterThan(0); // needs 2 dice
    expect(solve(p, RULESET_V1).status).toBe('UNSOLVABLE');
    expect(solve(p, RULESET_V1, { maxNodes: 1 }).status).toBe('UNKNOWN');
  });
});
