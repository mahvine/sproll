/**
 * Re-tune catalog roll budgets from a game-faithful hint playthrough.
 *   npm run tune:budgets
 * Only affects days not yet published: a day's puzzle is frozen in Redis on first use.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Action, Puzzle } from '../../src/shared/engine/index';
import { checkWitness } from '../../src/shared/puzzles/validate';
import { budgetFor, playWithHints } from './budget';

const CAT = 'src/shared/puzzles/catalog.json';
const WIT = 'tools/witnesses.json';
const catalog = JSON.parse(readFileSync(CAT, 'utf8')) as Puzzle[];
type Witness = { witness: Action[]; witnessRolls: number; solverRolls: number | null; optimal: boolean; hintRolls?: number };
const witnesses = JSON.parse(readFileSync(WIT, 'utf8')) as Record<string, Witness>;

const tuned = catalog.map((p) => {
  const prev = witnesses[p.id]!;
  const hintLog = playWithHints(p);
  const hintRolls = hintLog ? hintLog.filter((a) => a.type === 'ROLL').length : null;
  // reference: the shorter of the hint playthrough and the stored witness
  const useHint = hintLog !== null && hintRolls !== null && hintRolls <= prev.witnessRolls;
  const ref = useHint ? hintRolls : prev.witnessRolls;
  const next: Puzzle = { ...p, moveBudget: budgetFor(ref) };
  const witness = useHint ? hintLog : prev.witness;
  const chk = checkWitness(next, witness);
  if (!chk.ok) throw new Error(`${p.id}: ${chk.reason}`);
  witnesses[p.id] = { ...prev, witness, witnessRolls: chk.rolls, ...(hintRolls !== null ? { hintRolls } : {}) };
  console.log(`${p.id}: budget ${p.moveBudget} -> ${next.moveBudget} (reference ${ref} rolls${useHint ? ', hint playthrough' : ', stored witness'})`);
  return next;
});

writeFileSync(CAT, JSON.stringify(tuned, null, 1) + '\n');
writeFileSync(WIT, JSON.stringify(witnesses, null, 1) + '\n');
