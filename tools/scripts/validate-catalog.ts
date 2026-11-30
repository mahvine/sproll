/**
 * Validate every published puzzle: schema, static checks and witness replay.
 * Optionally run the bounded solver: `npx tsx tools/scripts/validate-catalog.ts --solve`
 */
import { readFileSync } from 'node:fs';
import {
  RULESET_V1,
  type Action,
  type Puzzle,
} from '../../src/shared/engine/index';
import {
  checkWitness,
  validatePuzzle,
} from '../../src/shared/puzzles/validate';
import { solve } from '../../src/shared/puzzles/solver';

const read = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;
const puzzles = [
  ...read<Puzzle[]>('src/shared/puzzles/catalog.json'),
  ...read<Puzzle[]>('src/shared/puzzles/levels.json'),
];
const witnesses = read<Record<string, { witness: Action[] }>>(
  'src/shared/puzzles/witnesses.json'
);
const runSolver = process.argv.includes('--solve');

let failures = 0;
const ids = new Set<string>();
for (const p of puzzles) {
  const problems: string[] = [];
  if (ids.has(p.id)) problems.push('duplicate id');
  ids.add(p.id);
  for (const i of validatePuzzle(p)) problems.push(`${i.path}: ${i.message}`);
  const w = witnesses[p.id];
  let detail = '';
  if (!w) problems.push('no witness');
  else {
    const c = checkWitness(p, w.witness);
    if (!c.ok) problems.push(`witness: ${c.reason}`);
    else detail = `witness ${c.rolls}/${p.moveBudget} rolls`;
  }
  if (runSolver && problems.length === 0) {
    const r = solve(p, RULESET_V1, { maxNodes: 150_000, heuristicWeight: 2 });
    detail +=
      r.status === 'SOLVED'
        ? `, solver ${r.rolls} rolls (not proven optimal)`
        : `, solver ${r.status}`;
  }
  if (problems.length > 0) {
    failures++;
    console.log(`✗ ${p.id}: ${problems.join('; ')}`);
  } else console.log(`✓ ${p.id}: ${detail}`);
}
console.log(`${puzzles.length - failures}/${puzzles.length} puzzles valid`);
process.exit(failures > 0 ? 1 : 0);
