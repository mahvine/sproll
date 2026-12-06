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
  rotate,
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
import { puzzleSignature } from '../../src/shared/puzzles/signature';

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
  /** Ice runs to lay (straight lines of `len` cells); the solution must slide `minSlides` times. */
  ice?: { runs: number; len: [number, number]; minSlides: number };
  /** Mud: `under` garden dice that must be parked in mud last, plus `traps` loose patches. */
  mud?: { under: number; traps: number };
  /** Fire cells to avoid. */
  fire?: number;
};

type Generated = {
  puzzle: Puzzle;
  witness: Action[];
  witnessRolls: number;
  solverRolls: number | null;
  optimal: boolean;
};

/**
 * Cells a die could have rolled from, going `dir`, to end exactly where it is
 * now (slides on ice included): each candidate is checked with the engine.
 */
const predecessors = (
  s: GameState,
  p: Puzzle,
  die: Die,
  dir: Direction
): Die[] => {
  const { dx, dy } = DELTA[dir];
  const before = rotate(die.orientation, OPPOSITE[dir]);
  const out: Die[] = [];
  for (let k = 1; k <= Math.max(p.width, p.height); k++) {
    const x = die.x - dx * k;
    const y = die.y - dy * k;
    if (x < 0 || y < 0 || x >= p.width || y >= p.height) break;
    if (p.blockedCells.some((c) => c.x === x && c.y === y)) break;
    if (s.dice.some((d) => d.id !== die.id && d.x === x && d.y === y)) break;
    const cand: Die = { ...die, x, y, orientation: before };
    const trial: GameState = {
      ...s,
      dice: s.dice.map((d) => (d.id === die.id ? cand : d)),
    };
    const r = applyAction(trial, p, RULESET_V1, {
      type: 'ROLL',
      dieId: die.id,
      direction: dir,
    });
    if (!r.ok) continue;
    const landed = r.value.dice.find((d) => d.id === die.id);
    if (
      landed && // burned up on the way: not a predecessor
      landed.x === die.x &&
      landed.y === die.y &&
      landed.orientation.join() === die.orientation.join()
    )
      out.push(cand);
  }
  return out;
};

/** How many rolls in a solution slide on ice (travel more than one cell). */
const slidesIn = (p: Puzzle, path: readonly Action[]): number => {
  let st = createInitialState({ ...p, moveBudget: 999 });
  let n = 0;
  for (const a of path) {
    const before = st.dice.find((d) => a.type === 'ROLL' && d.id === a.dieId);
    const r = applyAction(st, { ...p, moveBudget: 999 }, RULESET_V1, a);
    if (!r.ok) break;
    st = r.value;
    const after = st.dice.find((d) => before && d.id === before.id);
    if (
      before &&
      after &&
      Math.abs(after.x - before.x) + Math.abs(after.y - before.y) > 1
    )
      n++;
  }
  return n;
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
  // ice: straight runs on open ground (dice may rest on ice)
  const ice: Cell[] = [];
  const iceSet = new Set<string>();
  for (let r = 0; r < (spec.ice?.runs ?? 0); r++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const [lo, hi] = spec.ice!.len;
      const len = lo + Math.floor(rnd() * (hi - lo + 1));
      const horiz = rnd() < 0.5;
      const x0 = Math.floor(rnd() * W);
      const y0 = Math.floor(rnd() * H);
      const run: Cell[] = [];
      for (let k = 0; k < len; k++) {
        const x = horiz ? x0 + k : x0;
        const y = horiz ? y0 : y0 + k;
        if (!free(x, y) || iceSet.has(cellKey(x, y))) break;
        run.push({ x, y });
      }
      if (run.length < len) continue;
      for (const c of run) {
        ice.push(c);
        iceSet.add(cellKey(c.x, c.y));
      }
      break;
    }
  }
  if (spec.ice && ice.length === 0) return null;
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
  // mud under some garden dice (they arrive there last), then loose traps and fires
  const mud: Cell[] = [];
  const fire: Cell[] = [];
  const groupDice = dice.filter((d) =>
    groups.some((g) => g.ids.includes(d.id))
  );
  for (let k = 0; k < (spec.mud?.under ?? 0) && groupDice.length; k++) {
    const d = groupDice.splice(Math.floor(rnd() * groupDice.length), 1)[0]!;
    if (!iceSet.has(cellKey(d.x, d.y))) mud.push({ x: d.x, y: d.y });
  }
  const loose = (n: number, into: Cell[]) => {
    for (let k = 0; k < n; k++)
      for (let a = 0; a < 40; a++) {
        const x = Math.floor(rnd() * W);
        const y = Math.floor(rnd() * H);
        if (!free(x, y) || iceSet.has(cellKey(x, y))) continue;
        used.add(cellKey(x, y));
        into.push({ x, y });
        break;
      }
  };
  loose(spec.mud?.traps ?? 0, mud);
  loose(spec.fire ?? 0, fire);
  if ((spec.mud && mud.length === 0) || (spec.fire && fire.length === 0))
    return null;
  // Ids are re-labelled after scrambling so they don't leak the solution grouping.
  const target: Puzzle = {
    id: spec.id,
    title: spec.title,
    rulesetVersion: RULESET_V1.version,
    width: W,
    height: H,
    initialDice: dice,
    blockedCells: blocked,
    ...(ice.length > 0 ? { iceCells: ice } : {}),
    ...(mud.length > 0 ? { mudCells: mud } : {}),
    ...(fire.length > 0 ? { fireCells: fire } : {}),
    moveBudget: 999,
    objectives: spec.objectives,
    wildcardEnabled: spec.wildcardEnabled,
  };
  let s: GameState = createInitialState(target);
  const scramble: { id: string; dir: Direction }[] = [];
  let last: { id: string; dir: Direction } | null = null;
  const moved = new Map<string, number>();
  // With ice, scramble backwards exactly: each step moves a die to a cell
  // from which one forward roll (slide included) lands where it is now.
  const iceScramble = ice.length + mud.length + fire.length > 0;
  const from = new Map<string, Die>();
  for (let i = 0; i < spec.scramble; i++) {
    const options: { id: string; dir: Direction }[] = [];
    from.clear();
    for (const d of s.dice) {
      if (!iceScramble) {
        for (const lr of legalRolls(s, target, d.id))
          if (!(
            last &&
            last.id === d.id &&
            last.dir === OPPOSITE[lr.direction]
          ))
            options.push({ id: d.id, dir: lr.direction });
        continue;
      }
      for (const dir of DIRECTIONS) {
        if (last && last.id === d.id && last.dir === dir) continue;
        const preds = predecessors(s, target, d, dir);
        if (preds.length === 0) continue;
        const p = pick(preds);
        from.set(`${d.id}:${dir}`, p);
        options.push({ id: d.id, dir });
      }
    }
    if (options.length === 0) return null;
    // prefer dice belonging to groups and dice moved less often
    const weighted = options.flatMap((o) => {
      const inGroup = groups.some((g) => g.ids.includes(o.id));
      const w = (inGroup ? 3 : 1) * Math.max(1, 3 - (moved.get(o.id) ?? 0));
      return Array<typeof o>(w).fill(o);
    });
    const m = pick(weighted);
    if (iceScramble) {
      // step back: the die goes to its predecessor; the forward roll is m.dir
      const p = from.get(`${m.id}:${m.dir}`)!;
      s = { ...s, dice: s.dice.map((d) => (d.id === m.id ? p : d)) };
      scramble.push({ id: m.id, dir: OPPOSITE[m.dir] });
    } else {
      const r = applyAction(s, target, RULESET_V1, {
        type: 'ROLL',
        dieId: m.id,
        direction: m.dir,
      });
      if (!r.ok) return null;
      s = r.value;
      scramble.push(m);
    }
    moved.set(m.id, (moved.get(m.id) ?? 0) + 1);
    last = m;
  }
  // nothing may start in mud or on fire
  const hazard = new Set([...mud, ...fire].map((c) => cellKey(c.x, c.y)));
  if (s.dice.some((d) => hazard.has(cellKey(d.x, d.y)))) return null;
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
  if (ref > MAX_ROLLS) return null; // too long to be fun
  if (spec.ice && slidesIn(draft, best) < spec.ice.minSlides) return null; // ice must matter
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
/** Longest reference solution worth shipping. */
const MAX_ROLLS = 24;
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

/**
 * Dailies from #9 (Dec 7) on: special ground picked at random per day (seeded,
 * so it's reproducible). About a third of days are plain (rocks only); goo
 * only on medium-or-harder days. #9 (Dec 7) is always ice and #11 (Dec 9)
 * always mud, so they show up early. #1–#8 (already played) never change.
 */
const GROUND_FROM = 8;
type GroundPick =
  'plain' | 'ice' | 'mud' | 'mud+ice' | 'goo' | 'goo+ice' | 'goo+mud';
const groundForDaily = (i: number): GroundPick => {
  if (i < GROUND_FROM) return 'plain';
  if (i === 8) return 'ice';
  if (i === 10) return 'mud';
  const tier = tierFor(i);
  const roll = mulberry32(31_337 + i * 7919)();
  const table: [GroundPick, number][] = [
    ['plain', 34],
    ['ice', 22],
    ['mud', 16],
    ['mud+ice', 10],
    ...(tier >= 2 ? ([['goo', 10]] as [GroundPick, number][]) : []),
    ...(tier >= 3
      ? ([
          ['goo+ice', 6],
          ['goo+mud', 4], // never all three kinds at once
        ] as [GroundPick, number][])
      : []),
  ];
  const total = table.reduce((a, [, w]) => a + w, 0);
  let x = roll * total;
  for (const [pick, w] of table) {
    if (x < w) return pick;
    x -= w;
  }
  return 'plain';
};
const dailyWithGround = (i: number): Spec => {
  const base = daily(i);
  const ice = {
    runs: 1 + (i % 2),
    len: [2, 3] as [number, number],
    minSlides: 1,
  };
  const mud = { under: 1, traps: 1 };
  const goo = 1 + (i % 2);
  switch (groundForDaily(i)) {
    case 'plain':
      return base;
    case 'ice':
      return { ...base, ice };
    case 'mud':
      return { ...base, mud };
    case 'mud+ice':
      return { ...base, mud, ice };
    case 'goo':
      return { ...base, fire: goo };
    case 'goo+ice':
      return { ...base, fire: goo, ice };
    case 'goo+mud':
      return { ...base, mud, fire: 1 };
  }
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

/**
 * Levels 31+ (GEN_LEVELS_TO=300): a gradual ramp on top of the first 30,
 * which stay as they are. Ice arrives at 31 (one short run) and grows to
 * three longer runs; difficulty climbs tier by tier.
 */
const levelWithIce = (i: number): Spec => {
  const t = Math.min(1, (i - 30) / 269);
  const difficulty = (1 + Math.min(3, Math.floor(t * 4))) as Difficulty;
  const tier = TIERS[difficulty];
  const sh = tier.shapes[i % tier.shapes.length]!;
  const n = i + 1; // level number
  // 31–90 ice · 91–150 mud (+ some ice) · 151–210 goo (+ some ice) ·
  // 211–300 two kinds, rotating ice+mud / ice+goo / mud+goo (never all three)
  const phase = n <= 90 ? 'ice' : n <= 150 ? 'mud' : n <= 210 ? 'fire' : 'pair';
  const pair = (['ice+mud', 'ice+goo', 'mud+goo'] as const)[n % 3]!;
  const someIce =
    phase === 'ice' || (phase === 'pair' ? pair !== 'mud+goo' : i % 2 === 0);
  return {
    id: `level-${String(n).padStart(3, '0')}`,
    title: `Level ${n}`,
    width: 5,
    height: 6,
    objectives: sh.objectives,
    extraDice: sh.extra,
    bonusGroups: sh.bonus,
    blocked: tier.blocked,
    scramble: tier.scramble + Math.floor(t * 4),
    slack: 0,
    wildcardEnabled: false,
    minRolls: tier.minRolls,
    difficulty,
    ...(someIce
      ? {
          ice: {
            runs: phase === 'ice' ? 1 + Math.min(2, Math.floor(t * 3)) : 1,
            len: [2, 3 + Math.floor(t * 2)] as [number, number],
            minSlides: phase === 'ice' && t >= 0.4 ? 2 : 1,
          },
        }
      : {}),
    ...(phase === 'mud' || (phase === 'pair' && pair !== 'ice+goo')
      ? { mud: { under: 1, traps: phase === 'pair' ? 1 : 1 + (i % 2) } }
      : {}),
    ...(phase === 'fire' || (phase === 'pair' && pair !== 'ice+mud')
      ? { fire: phase === 'pair' ? 1 + (i % 2) : 1 + (i % 3) }
      : {}),
  };
};

if (process.env.GEN_LEVELS_TO) {
  const to = Number(process.env.GEN_LEVELS_TO);
  const dry = Boolean(process.env.GEN_DRY);
  const all = JSON.parse(
    readFileSync('src/shared/puzzles/levels.json', 'utf8')
  ) as Puzzle[];
  // GEN_LEVELS_FROM=30 regenerates from level 31 on (earlier ones kept)
  const keep = Number(process.env.GEN_LEVELS_FROM ?? all.length);
  const levels = all.slice(0, keep);
  const catalog = JSON.parse(
    readFileSync('src/shared/puzzles/catalog.json', 'utf8')
  ) as Puzzle[];
  const wit = JSON.parse(
    readFileSync('src/shared/puzzles/witnesses.json', 'utf8')
  ) as Record<string, unknown>;
  for (const p of all.slice(keep)) delete wit[p.id];
  const seen = new Set([...catalog, ...levels].map(puzzleSignature));
  const save = () => {
    if (dry) return;
    writeFileSync(
      'src/shared/puzzles/levels.json',
      JSON.stringify(levels, null, 1) + '\n'
    );
    writeFileSync(
      'src/shared/puzzles/witnesses.json',
      JSON.stringify(wit, null, 1) + '\n'
    );
  };
  for (let i = levels.length; i < to; i++) {
    const spec = levelWithIce(i);
    let made: Generated | null = null;
    for (let k = 0; k < 800 && !made; k++) {
      const g = generate(spec, 300_000 + i * 1000 + k);
      if (!g) continue;
      const sig = puzzleSignature(g.puzzle);
      if (seen.has(sig)) continue; // already exists (even rotated/mirrored)
      seen.add(sig);
      made = g;
      console.log(
        `${spec.id}: tier=${spec.difficulty} ice=${g.puzzle.iceCells?.length ?? 0} mud=${g.puzzle.mudCells?.length ?? 0} fire=${g.puzzle.fireCells?.length ?? 0} slides=${slidesIn(g.puzzle, g.witness)} budget=${g.puzzle.moveBudget} ref=${g.witnessRolls} ${sig} seed=${300_000 + i * 1000 + k}`
      );
    }
    if (!made) throw new Error(`could not generate ${spec.id}`);
    levels.push(made.puzzle);
    wit[made.puzzle.id] = {
      witness: made.witness,
      witnessRolls: made.witnessRolls,
      solverRolls: made.solverRolls,
      optimal: made.optimal,
    };
    if (i % 10 === 9) save(); // progress survives an interrupted run
  }
  save();
  process.exit(0);
}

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

if (process.env.GEN_PLAN) {
  // print which ground each daily gets (writes nothing)
  for (let i = 0; i < 49; i++) {
    const d = new Date(Date.parse(`${LAUNCH_DATE}T00:00:00Z`) + i * DAY_MS);
    console.log(
      `#${i + 1} ${d.toISOString().slice(0, 10)} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} tier ${tierFor(i)}: ${groundForDaily(i)}`
    );
  }
  process.exit(0);
}

if (process.env.GEN_DAILY_FROM) {
  // regenerate dailies from this index on (earlier ones, already played, are kept)
  const from = Number(process.env.GEN_DAILY_FROM);
  const dry = Boolean(process.env.GEN_DRY);
  const to = Number(process.env.GEN_DAILY_TO ?? 49);
  const catalog = JSON.parse(
    readFileSync('src/shared/puzzles/catalog.json', 'utf8')
  ) as Puzzle[];
  const levels = JSON.parse(
    readFileSync('src/shared/puzzles/levels.json', 'utf8')
  ) as Puzzle[];
  const wit = JSON.parse(
    readFileSync('src/shared/puzzles/witnesses.json', 'utf8')
  ) as Record<string, unknown>;
  const kept = catalog.slice(0, from);
  const seen = new Set([...kept, ...levels].map(puzzleSignature));
  const out: Puzzle[] = [...kept];
  for (let i = from; i < to; i++) {
    const spec = dailyWithGround(i);
    let made: Generated | null = null;
    for (let k = 0; k < 800 && !made; k++) {
      const seed = 900_000 + i * 1000 + k;
      const g = generate(spec, seed);
      if (!g) continue;
      const sig = puzzleSignature(g.puzzle);
      if (seen.has(sig)) continue;
      seen.add(sig);
      made = g;
      console.log(
        `${spec.id}: tier=${spec.difficulty} ice=${g.puzzle.iceCells?.length ?? 0} mud=${g.puzzle.mudCells?.length ?? 0} goo=${g.puzzle.fireCells?.length ?? 0} slides=${slidesIn(g.puzzle, g.witness)} budget=${g.puzzle.moveBudget} ref=${g.witnessRolls} ${sig} seed=${seed}`
      );
    }
    if (!made) throw new Error(`could not generate ${spec.id}`);
    out.push(made.puzzle);
    wit[made.puzzle.id] = {
      witness: made.witness,
      witnessRolls: made.witnessRolls,
      solverRolls: made.solverRolls,
      optimal: made.optimal,
    };
  }
  if (!dry) {
    for (const p of catalog.slice(to)) out.push(p);
    writeFileSync(
      'src/shared/puzzles/catalog.json',
      JSON.stringify(out, null, 1) + '\n'
    );
    writeFileSync(
      'src/shared/puzzles/witnesses.json',
      JSON.stringify(wit, null, 1) + '\n'
    );
  }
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
