/**
 * Re-tune catalog roll budgets from a game-faithful hint playthrough.
 *   npm run tune:budgets
 * Budget = shortest game-playable path (hint playthrough or stored witness,
 * replayed with auto-merge) + SLACK[difficulty]. Only affects days not yet published (a day's puzzle
 * is frozen in Redis on first use).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Action, Puzzle } from '../../src/shared/engine/index';
import { checkWitness } from '../../src/shared/puzzles/validate';
import { bestPlayablePath, budgetFor, playWithHints } from './budget';

const CAT = 'src/shared/puzzles/catalog.json';
const WIT = 'tools/witnesses.json';
const catalog = JSON.parse(readFileSync(CAT, 'utf8')) as Puzzle[];
type Witness = {
  witness: Action[];
  witnessRolls: number;
  solverRolls: number | null;
  optimal: boolean;
};
const witnesses = JSON.parse(readFileSync(WIT, 'utf8')) as Record<
  string,
  Witness
>;

const tuned = catalog.map((p) => {
  const best = bestPlayablePath(p, playWithHints(p, 40, false, 6000), [
    witnesses[p.id]?.witness ?? [],
  ]);
  if (!best) throw new Error(`${p.id}: no playable path`);
  const ref = best.filter((a) => a.type === 'ROLL').length;
  const next: Puzzle = { ...p, moveBudget: budgetFor(ref, p.difficulty ?? 1) };
  const chk = checkWitness(next, best);
  if (!chk.ok) throw new Error(`${p.id}: ${chk.reason}`);
  witnesses[p.id] = {
    witness: best,
    witnessRolls: chk.rolls,
    solverRolls: ref,
    optimal: false,
  };
  console.log(
    `${p.id} (tier ${p.difficulty ?? '-'}): budget ${p.moveBudget} -> ${next.moveBudget} (playable path ${ref} rolls)`
  );
  return next;
});

writeFileSync(CAT, JSON.stringify(tuned, null, 1) + '\n');
writeFileSync(WIT, JSON.stringify(witnesses, null, 1) + '\n');
