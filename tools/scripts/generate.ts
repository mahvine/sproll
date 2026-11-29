/**
 * Offline puzzle generator (GDD §8). Builds a solved target layout, scrambles it
 * with random legal rolls, and records the reversed scramble + plantings as a
 * witness. Every accepted puzzle is replayed through the real engine.
 *
 *   npx tsx tools/scripts/generate.ts
 */
import { writeFileSync } from 'node:fs';
import {
  ALL_ORIENTATIONS,
  DELTA,
  DIRECTIONS,
  OPPOSITE,
  RULESET_V1,
  applyAction,
  cellKey,
  createInitialState,
  findPlantCandidates,
  legalRolls,
  type Action,
  type Cell,
  type Die,
  type Direction,
  type Face,
  type FeatureType,
  type GameState,
  type Objective,
  type Puzzle,
} from '../../src/shared/engine/index';
import { checkWitness, validatePuzzle } from '../../src/shared/puzzles/validate';
import { solve } from '../../src/shared/puzzles/solver';

const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

type Spec = {
  id: string;
  title: string;
  width: number;
  height: number;
  objectives: Objective[];
  extraDice: number;
  /** Additional target groups planted in the reference solution (optional score). */
  bonusGroups: FeatureType[];
  blocked: number;
  scramble: number;
  slack: number;
  wildcardEnabled: boolean;
  /** Reject boards solvable in fewer rolls. */
  minRolls: number;
};

type Generated = { puzzle: Puzzle; witness: Action[]; witnessRolls: number; solverRolls: number | null; optimal: boolean };

const generate = (spec: Spec, seed: number): Generated | null => {
  const rnd = mulberry32(seed);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
  const W = spec.width;
  const H = spec.height;
  const used = new Set<string>();
  const blocked: Cell[] = [];
  for (let i = 0; i < spec.blocked; i++) {
    const x = Math.floor(rnd() * W);
    const y = 1 + Math.floor(rnd() * (H - 2));
    if (!used.has(cellKey(x, y))) {
      used.add(cellKey(x, y));
      blocked.push({ x, y });
    }
  }
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !used.has(cellKey(x, y));
  const dice: Die[] = [];
  const groups: { type: FeatureType; ids: string[] }[] = [];
  let n = 0;
  const growGroup = (type: FeatureType): boolean => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const sx = Math.floor(rnd() * W);
      const sy = Math.floor(rnd() * H);
      if (!free(sx, sy)) continue;
      const cells: Cell[] = [{ x: sx, y: sy }];
      const local = new Set([cellKey(sx, sy)]);
      while (cells.length < type) {
        const opts: Cell[] = [];
        for (const c of cells)
          for (const d of DIRECTIONS) {
            const x = c.x + DELTA[d].dx;
            const y = c.y + DELTA[d].dy;
            if (free(x, y) && !local.has(cellKey(x, y))) opts.push({ x, y });
          }
        if (opts.length === 0) break;
        const c = pick(opts);
        cells.push(c);
        local.add(cellKey(c.x, c.y));
      }
      if (cells.length < type) continue;
      const ids: string[] = [];
      for (const c of cells) {
        used.add(cellKey(c.x, c.y));
        const id = `d${n++}`;
        ids.push(id);
        dice.push({ id, x: c.x, y: c.y, orientation: pick(ALL_ORIENTATIONS.filter((o) => o[0] === type)) });
      }
      groups.push({ type, ids });
      return true;
    }
    return false;
  };
  const targets: FeatureType[] = [];
  for (const o of spec.objectives) for (let i = 0; i < o.count; i++) targets.push(o.type);
  for (const t of [...targets, ...spec.bonusGroups]) if (!growGroup(t)) return null;
  for (let i = 0; i < spec.extraDice; i++) {
    let placed = false;
    for (let a = 0; a < 50 && !placed; a++) {
      const x = Math.floor(rnd() * W);
      const y = Math.floor(rnd() * H);
      if (!free(x, y)) continue;
      used.add(cellKey(x, y));
      // extras avoid matching neighbours in the target layout
      const avoid = new Set<Face>([1]);
      for (const d of dice) if (Math.abs(d.x - x) + Math.abs(d.y - y) === 1) avoid.add(d.orientation[0]);
      const choices = ALL_ORIENTATIONS.filter((o) => !avoid.has(o[0]));
      dice.push({ id: `d${n++}`, x, y, orientation: pick(choices) });
      placed = true;
    }
    if (!placed) return null;
  }
  // Ids are re-labelled after scrambling so they don't leak the solution grouping.
  const target: Puzzle = {
    id: spec.id,
    title: spec.title,
    rulesetVersion: RULESET_V1.version,
    width: W,
    height: H,
    initialDice: dice,
    blockedCells: blocked,
    moveBudget: 999,
    objectives: spec.objectives,
    wildcardEnabled: spec.wildcardEnabled,
  };
  let s: GameState = createInitialState(target);
  const scramble: { id: string; dir: Direction }[] = [];
  let last: { id: string; dir: Direction } | null = null;
  const moved = new Map<string, number>();
  for (let i = 0; i < spec.scramble; i++) {
    const options: { id: string; dir: Direction }[] = [];
    for (const d of s.dice)
      for (const lr of legalRolls(s, target, d.id))
        if (!(last && last.id === d.id && last.dir === OPPOSITE[lr.direction])) options.push({ id: d.id, dir: lr.direction });
    if (options.length === 0) return null;
    // prefer dice belonging to groups and dice moved less often
    const weighted = options.flatMap((o) => {
      const inGroup = groups.some((g) => g.ids.includes(o.id));
      const w = (inGroup ? 3 : 1) * Math.max(1, 3 - (moved.get(o.id) ?? 0));
      return Array<typeof o>(w).fill(o);
    });
    const m = pick(weighted);
    const r = applyAction(s, target, RULESET_V1, { type: 'ROLL', dieId: m.id, direction: m.dir });
    if (!r.ok) return null;
    s = r.value;
    scramble.push(m);
    moved.set(m.id, (moved.get(m.id) ?? 0) + 1);
    last = m;
  }
  // relabel ids in reading order
  const order = [...s.dice].sort((a, b) => a.y - b.y || a.x - b.x);
  const rename = new Map(order.map((d, i) => [d.id, String.fromCharCode(97 + i)]));
  const startDice = order.map((d) => ({ ...d, id: rename.get(d.id)! }));
  const witness: Action[] = [];
  for (let i = scramble.length - 1; i >= 0; i--)
    witness.push({ type: 'ROLL', dieId: rename.get(scramble[i]!.id)!, direction: OPPOSITE[scramble[i]!.dir] });
  for (const g of groups) witness.push({ type: 'PLANT', dieIds: g.ids.map((x) => rename.get(x)!).sort(), target: g.type });
  witness.push({ type: 'FINISH' });

  const draft: Puzzle = { ...target, initialDice: startDice, moveBudget: 999 };
  // reject boards whose objectives are already plantable at the start
  const objTypes = new Set(spec.objectives.map((o) => o.type));
  if (findPlantCandidates(createInitialState(draft), draft, RULESET_V1).some((c) => objTypes.has(c.target))) return null;
  const sol = solve(draft, RULESET_V1, { maxNodes: 60_000, heuristicWeight: 0 });
  const solverRolls = sol.status === 'SOLVED' ? sol.rolls : null;
  const witnessRolls = scramble.length;
  if (solverRolls !== null && solverRolls < spec.minRolls) return null; // too trivial
  const ref = Math.min(witnessRolls, solverRolls ?? Infinity);
  const puzzle: Puzzle = { ...draft, moveBudget: ref + spec.slack };
  const issues = validatePuzzle(puzzle);
  if (issues.length > 0) throw new Error(`${spec.id}: ${JSON.stringify(issues)}`);
  const chk = checkWitness(puzzle, witness);
  if (!chk.ok) throw new Error(`${spec.id}: witness failed ${chk.reason}`);
  return { puzzle, witness, witnessRolls, solverRolls, optimal: sol.status === 'SOLVED' && sol.optimal };
};

const tutorial: Spec[] = [
  { id: 'tutorial-1', title: 'First Sprout', width: 4, height: 5, objectives: [{ type: 2, count: 1 }], extraDice: 1, bonusGroups: [], blocked: 0, scramble: 1, slack: 3, wildcardEnabled: false, minRolls: 1 },
  { id: 'tutorial-2', title: 'A Little Grove', width: 4, height: 5, objectives: [{ type: 3, count: 1 }], extraDice: 2, bonusGroups: [], blocked: 1, scramble: 3, slack: 3, wildcardEnabled: false, minRolls: 2 },
  { id: 'tutorial-3', title: 'Water Brings Harmony', width: 4, height: 5, objectives: [{ type: 2, count: 1 }, { type: 4, count: 1 }], extraDice: 1, bonusGroups: [], blocked: 0, scramble: 4, slack: 4, wildcardEnabled: false, minRolls: 3 },
];

const daily = (i: number): Spec => {
  const shapes: { objectives: Objective[]; bonus: FeatureType[]; extra: number }[] = [
    { objectives: [{ type: 2, count: 1 }, { type: 3, count: 1 }, { type: 4, count: 1 }], bonus: [2], extra: 3 },
    { objectives: [{ type: 2, count: 2 }, { type: 3, count: 1 }], bonus: [4], extra: 2 },
    { objectives: [{ type: 3, count: 1 }, { type: 4, count: 1 }], bonus: [2], extra: 4 },
    { objectives: [{ type: 2, count: 1 }, { type: 3, count: 2 }], bonus: [5], extra: 1 },
    { objectives: [{ type: 2, count: 1 }, { type: 4, count: 1 }, { type: 5, count: 1 }], bonus: [], extra: 3 },
    { objectives: [{ type: 3, count: 1 }, { type: 2, count: 1 }], bonus: [6], extra: 1 },
    { objectives: [{ type: 4, count: 1 }, { type: 3, count: 1 }, { type: 2, count: 1 }], bonus: [3], extra: 1 },
  ];
  const sh = shapes[i % shapes.length]!;
  return {
    id: `garden-${String(i + 1).padStart(3, '0')}`,
    title: `Garden #${i + 1}`,
    width: 5,
    height: 6,
    objectives: sh.objectives,
    extraDice: sh.extra,
    bonusGroups: sh.bonus,
    blocked: i % 3,
    scramble: 12 + (i % 4),
    slack: 8,
    wildcardEnabled: false,
    minRolls: 6,
  };
};

const run = (specs: Spec[], baseSeed: number) =>
  specs.map((spec, i) => {
    for (let k = 0; k < 500; k++) {
      const g = generate(spec, baseSeed + i * 1000 + k);
      if (g) {
        console.log(
          `${spec.id}: dice=${g.puzzle.initialDice.length} budget=${g.puzzle.moveBudget} witness=${g.witnessRolls} solver=${g.solverRolls ?? 'UNKNOWN'}${g.optimal ? ' (optimal)' : ''} seed=${baseSeed + i * 1000 + k}`
        );
        return g;
      }
    }
    throw new Error(`could not generate ${spec.id}`);
  });

const tut = run(tutorial, 7);
const cat = run(Array.from({ length: 14 }, (_, i) => daily(i)), 2026);

writeFileSync('src/shared/puzzles/tutorial.json', JSON.stringify(tut.map((g) => g.puzzle), null, 1) + '\n');
writeFileSync('src/shared/puzzles/catalog.json', JSON.stringify(cat.map((g) => g.puzzle), null, 1) + '\n');
writeFileSync(
  'tools/witnesses.json',
  JSON.stringify(
    Object.fromEntries(
      [...tut, ...cat].map((g) => [g.puzzle.id, { witness: g.witness, witnessRolls: g.witnessRolls, solverRolls: g.solverRolls, optimal: g.optimal }])
    ),
    null,
    1
  ) + '\n'
);
