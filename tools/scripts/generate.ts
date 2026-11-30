/**
 * Offline puzzle generator (GDD §8). Builds a solved target layout, scrambles it
 * with random legal rolls, and records the reversed scramble + plantings as a
 * witness. Every accepted puzzle is replayed through the real engine.
 *
 *   npx tsx tools/scripts/generate.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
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
  type Difficulty,
  type Die,
  type Direction,
  type Face,
  type FeatureType,
  type GameState,
  type Objective,
  type Puzzle,
} from '../../src/shared/engine/index';
import {
  checkWitness,
  validatePuzzle,
} from '../../src/shared/puzzles/validate';
import { LAUNCH_DATE } from '../../src/shared/puzzles/daily';
import { bestPlayablePath, budgetFor, playWithHints } from './budget';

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
  difficulty: Difficulty;
};

type Generated = {
  puzzle: Puzzle;
  witness: Action[];
  witnessRolls: number;
  solverRolls: number | null;
  optimal: boolean;
};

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
  const free = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < W && y < H && !used.has(cellKey(x, y));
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
        dice.push({
          id,
          x: c.x,
          y: c.y,
          orientation: pick(ALL_ORIENTATIONS.filter((o) => o[0] === type)),
        });
      }
      groups.push({ type, ids });
      return true;
    }
    return false;
  };
  const targets: FeatureType[] = [];
  for (const o of spec.objectives)
    for (let i = 0; i < o.count; i++) targets.push(o.type);
  for (const t of [...targets, ...spec.bonusGroups])
    if (!growGroup(t)) return null;
  for (let i = 0; i < spec.extraDice; i++) {
    let placed = false;
    for (let a = 0; a < 50 && !placed; a++) {
      const x = Math.floor(rnd() * W);
      const y = Math.floor(rnd() * H);
      if (!free(x, y)) continue;
      used.add(cellKey(x, y));
      // extras avoid matching neighbours in the target layout
      const avoid = new Set<Face>([1]);
      for (const d of dice)
        if (Math.abs(d.x - x) + Math.abs(d.y - y) === 1)
          avoid.add(d.orientation[0]);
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
        if (!(last && last.id === d.id && last.dir === OPPOSITE[lr.direction]))
          options.push({ id: d.id, dir: lr.direction });
    if (options.length === 0) return null;
    // prefer dice belonging to groups and dice moved less often
    const weighted = options.flatMap((o) => {
      const inGroup = groups.some((g) => g.ids.includes(o.id));
      const w = (inGroup ? 3 : 1) * Math.max(1, 3 - (moved.get(o.id) ?? 0));
      return Array<typeof o>(w).fill(o);
    });
    const m = pick(weighted);
    const r = applyAction(s, target, RULESET_V1, {
      type: 'ROLL',
      dieId: m.id,
      direction: m.dir,
    });
    if (!r.ok) return null;
    s = r.value;
    scramble.push(m);
    moved.set(m.id, (moved.get(m.id) ?? 0) + 1);
    last = m;
  }
  // relabel ids in reading order
  const order = [...s.dice].sort((a, b) => a.y - b.y || a.x - b.x);
  const rename = new Map(
    order.map((d, i) => [d.id, String.fromCharCode(97 + i)])
  );
  const startDice = order.map((d) => ({ ...d, id: rename.get(d.id)! }));
  const witness: Action[] = [];
  for (let i = scramble.length - 1; i >= 0; i--)
    witness.push({
      type: 'ROLL',
      dieId: rename.get(scramble[i]!.id)!,
      direction: OPPOSITE[scramble[i]!.dir],
    });
  for (const g of groups)
    witness.push({
      type: 'PLANT',
      dieIds: g.ids.map((x) => rename.get(x)!).sort(),
      target: g.type,
    });
  witness.push({ type: 'FINISH' });

  const draft: Puzzle = {
    ...target,
    initialDice: startDice,
    moveBudget: 999,
    difficulty: spec.difficulty,
  };
  // reject boards whose objectives are already plantable at the start
  const objTypes = new Set(spec.objectives.map((o) => o.type));
  if (
    findPlantCandidates(createInitialState(draft), draft, RULESET_V1).some(
      (c) => objTypes.has(c.target)
    )
  )
    return null;
  // reference = how the real game plays it (hint + auto-merge); the scramble witness is only a sanity check
  if (!checkWitness(draft, witness).ok)
    throw new Error(`${spec.id}: scramble witness failed`);
  const hintLog = playWithHints(draft, 40, false, HINT_NODES);
  if (process.env.GEN_DEBUG) debugWitness(draft, witness);
  const best = bestPlayablePath(draft, hintLog, [witness]);
  if (!best) return null;
  const ref = best.filter((a) => a.type === 'ROLL').length;
  if (ref < spec.minRolls) return null; // too easy for this tier
  const puzzle: Puzzle = {
    ...draft,
    moveBudget: budgetFor(ref, spec.difficulty),
  };
  const issues = validatePuzzle(puzzle);
  if (issues.length > 0)
    throw new Error(`${spec.id}: ${JSON.stringify(issues)}`);
  const chk = checkWitness(puzzle, best);
  if (!chk.ok) throw new Error(`${spec.id}: witness failed ${chk.reason}`);
  const hintRolls = hintLog
    ? hintLog.filter((a) => a.type === 'ROLL').length
    : null;
  return {
    puzzle,
    witness: best,
    witnessRolls: chk.rolls,
    solverRolls: hintRolls,
    optimal: false,
  };
};

const DAY_MS = 86_400_000;
const debugWitness = (p: Puzzle, w: readonly Action[]) => {
  let st = createInitialState({ ...p, moveBudget: 999 });
  const planned = w
    .filter((a) => a.type === 'PLANT')
    .map((a) => (a.type === 'PLANT' ? a.dieIds.join('+') : ''));
  console.log('planned', planned.join(' | '));
  for (const a of w) {
    if (a.type !== 'ROLL') continue;
    const r = applyAction(st, { ...p, moveBudget: 999 }, RULESET_V1, a);
    if (!r.ok) return console.log('roll fails', a, r.error.message);
    st = r.value;
    const c = findPlantCandidates(
      st,
      { ...p, moveBudget: 999 },
      RULESET_V1
    ).filter((k) => k.dieIds.includes(a.dieId));
    if (c.length)
      console.log(
        `after ${a.dieId}${a.direction}:`,
        c.map((k) => `${k.target}:${k.dieIds.join('+')}`).join(' ')
      );
  }
  console.log(
    'end candidates',
    findPlantCandidates(st, { ...p, moveBudget: 999 }, RULESET_V1)
      .map((k) => `${k.target}:${k.dieIds.join('+')}`)
      .join(' ')
  );
};
/** Offline reference search strength (the in-game hint uses less). */
const HINT_NODES = Number(process.env.HINT_NODES ?? 6000);
/** Dry run: GEN_ONLY=13,14 generates just those indices and writes nothing. */
const ONLY = process.env.GEN_ONLY?.split(',').map(Number) ?? null;
/** Weekday tier for catalog index i (index 0 = LAUNCH_DATE). Sun 4 · Mon/Tue 1 · Wed/Thu 2 · Fri/Sat 3. */
const tierFor = (i: number): Difficulty => {
  const dow = new Date(
    Date.parse(`${LAUNCH_DATE}T00:00:00Z`) + i * DAY_MS
  ).getUTCDay();
  return ([4, 1, 1, 2, 2, 3, 3] as const)[dow]!;
};

const o = (...types: FeatureType[]): Objective[] => {
  const counts = new Map<FeatureType, number>();
  for (const t of types) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([type, count]) => ({ type, count }));
};

type Shape = { objectives: Objective[]; bonus: FeatureType[]; extra: number };
const TIERS: Readonly<
  Record<
    Difficulty,
    { shapes: Shape[]; blocked: number; scramble: number; minRolls: number }
  >
> = {
  1: {
    shapes: [
      { objectives: o(2, 3, 4), bonus: [], extra: 3 },
      { objectives: o(2, 2, 3), bonus: [], extra: 3 },
      { objectives: o(3, 3, 2), bonus: [], extra: 2 },
    ],
    blocked: 1,
    scramble: 14,
    minRolls: 7,
  },
  2: {
    shapes: [
      { objectives: o(2, 2, 3, 4), bonus: [], extra: 3 },
      { objectives: o(3, 3, 4), bonus: [], extra: 3 },
      { objectives: o(2, 3, 3, 4), bonus: [], extra: 2 },
    ],
    blocked: 1,
    scramble: 16,
    minRolls: 9,
  },
  3: {
    shapes: [
      { objectives: o(2, 3, 5), bonus: [], extra: 3 },
      { objectives: o(3, 4, 5), bonus: [], extra: 2 },
      { objectives: o(2, 2, 4, 5), bonus: [], extra: 1 },
    ],
    blocked: 2,
    scramble: 18,
    minRolls: 10,
  },
  4: {
    shapes: [
      { objectives: o(6, 4), bonus: [], extra: 3 },
      { objectives: o(6, 2, 3), bonus: [], extra: 2 },
      { objectives: o(6, 3, 4), bonus: [], extra: 1 },
    ],
    blocked: 2,
    scramble: 18,
    minRolls: 11,
  },
};

const daily = (i: number): Spec => {
  const difficulty = tierFor(i);
  const t = TIERS[difficulty];
  const sh = t.shapes[Math.floor(i / 7) % t.shapes.length]!;
  return {
    id: `garden-${String(i + 1).padStart(3, '0')}`,
    title: `Garden #${i + 1}`,
    width: 5,
    height: 6,
    objectives: sh.objectives,
    extraDice: sh.extra,
    bonusGroups: sh.bonus,
    blocked: t.blocked,
    scramble: t.scramble,
    slack: 0,
    wildcardEnabled: false,
    minRolls: t.minRolls,
    difficulty,
  };
};

const run = (specs: Spec[], baseSeed: number) =>
  specs.map((spec, i) => {
    for (let k = 0; k < 500; k++) {
      const g = generate(spec, baseSeed + i * 1000 + k);
      if (g) {
        console.log(
          `${spec.id}: dice=${g.puzzle.initialDice.length} budget=${g.puzzle.moveBudget} ref=${g.witnessRolls} (hint ${g.solverRolls ?? 'X'})${g.optimal ? ' (optimal)' : ''} tier=${spec.difficulty} seed=${baseSeed + i * 1000 + k}`
        );
        return g;
      }
    }
    throw new Error(`could not generate ${spec.id}`);
  });

// 49 = seven whole weeks, so cycling keeps each date on its weekday tier
/**
 * Level pack (GEN_LEVELS=1): 30 standalone levels on a smooth ramp, posted by
 * mods for playtesting. Separate seeds, so they never duplicate a daily.
 */
const LEVEL_COUNT = 30;
const level = (i: number): Spec => {
  const difficulty = Math.min(4, 1 + Math.floor(i / 8)) as Difficulty;
  const t = TIERS[difficulty];
  const sh = t.shapes[i % t.shapes.length]!;
  return {
    id: `level-${String(i + 1).padStart(3, '0')}`,
    title: `Level ${i + 1}`,
    width: 5,
    height: 6,
    objectives: sh.objectives,
    extraDice: sh.extra,
    bonusGroups: sh.bonus,
    blocked: t.blocked,
    scramble: t.scramble,
    slack: 0,
    wildcardEnabled: false,
    minRolls: t.minRolls,
    difficulty,
  };
};

if (process.env.GEN_LEVELS) {
  const pack = run(
    Array.from({ length: LEVEL_COUNT }, (_, i) => level(i)),
    77_000
  );
  writeFileSync(
    'src/shared/puzzles/levels.json',
    JSON.stringify(
      pack.map((g) => g.puzzle),
      null,
      1
    ) + '\n'
  );
  const existing = JSON.parse(
    readFileSync('src/shared/puzzles/witnesses.json', 'utf8')
  ) as Record<string, unknown>;
  for (const g of pack)
    existing[g.puzzle.id] = {
      witness: g.witness,
      witnessRolls: g.witnessRolls,
      solverRolls: g.solverRolls,
      optimal: g.optimal,
    };
  writeFileSync(
    'src/shared/puzzles/witnesses.json',
    JSON.stringify(existing, null, 1) + '\n'
  );
  process.exit(0);
}

if (ONLY) {
  // seeds depend on the index, so a dry run reproduces the full run's choices
  for (const i of ONLY) run([daily(i)], 2026 + i * 1000);
  process.exit(0);
}
const cat = run(
  Array.from({ length: 49 }, (_, i) => daily(i)),
  2026
);

writeFileSync(
  'src/shared/puzzles/catalog.json',
  JSON.stringify(
    cat.map((g) => g.puzzle),
    null,
    1
  ) + '\n'
);
writeFileSync(
  'src/shared/puzzles/witnesses.json',
  JSON.stringify(
    Object.fromEntries(
      cat.map((g) => [
        g.puzzle.id,
        {
          witness: g.witness,
          witnessRolls: g.witnessRolls,
          solverRolls: g.solverRolls,
          optimal: g.optimal,
        },
      ])
    ),
    null,
    1
  ) + '\n'
);
