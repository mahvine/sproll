import type { ScoreBreakdown } from './score';
import type { Cell, FeatureType, GameState, Puzzle } from './types';

export const FEATURE_EMOJI: Readonly<Record<FeatureType, string>> = {
  2: '🌼',
  3: '🌳',
  4: '🟦',
  5: '🍄',
  6: '🌸',
};
const EMPTY = '🟩';
const DIE = '🎲';
const ROCK = '🪨';

/**
 * A garden with no leftover dice still gets one sprout: cell number `n`
 * (left to right, top to bottom, from 1; the day of the month for a daily),
 * or the nearest free cell to it, later ones first. Wraps on small boards.
 */
export const sproutCell = (s: GameState, p: Puzzle, n: number): Cell | null => {
  const total = p.width * p.height;
  const taken = new Set<string>();
  for (const c of p.blockedCells) taken.add(`${c.x},${c.y}`);
  for (const d of s.dice) taken.add(`${d.x},${d.y}`);
  for (const f of s.features)
    for (const c of f.cells) taken.add(`${c.x},${c.y}`);
  const target = (((Math.floor(n) - 1) % total) + total) % total;
  for (let dist = 0; dist < total; dist++)
    for (const i of [target + dist, target - dist]) {
      if (i < 0 || i >= total) continue;
      const cell = { x: i % p.width, y: Math.floor(i / p.width) };
      if (!taken.has(`${cell.x},${cell.y}`)) return cell;
    }
  return null;
};

/** The sprout cell number for a puzzle: the daily's day of the month, or the level number. */
export const sproutNumber = (
  kind: 'daily' | 'level',
  date: string,
  number: number
): number => (kind === 'level' ? number : Number(date.slice(8, 10)) || 1);

/** Where the player's emoji grows: on every leftover die, else on the one sprout cell. */
export const growSpots = (s: GameState, p: Puzzle, n: number): Cell[] => {
  if (s.dice.length > 0) return s.dice.map((d) => ({ x: d.x, y: d.y }));
  const c = sproutCell(s, p, n);
  return c ? [c] : [];
};

/** Emoji rows of the garden, one string per board row (Wordle-style). */
export const gardenRows = (
  s: GameState,
  p: Puzzle,
  dieEmoji: string = DIE,
  sprout?: Cell | null
): string[] => {
  const grid: string[][] = Array.from({ length: p.height }, () =>
    Array<string>(p.width).fill(EMPTY)
  );
  for (const c of p.blockedCells) grid[c.y]![c.x] = ROCK;
  for (const d of s.dice) grid[d.y]![d.x] = dieEmoji;
  if (sprout && dieEmoji !== DIE) grid[sprout.y]![sprout.x] = dieEmoji;
  for (const f of s.features)
    for (const c of f.cells) grid[c.y]![c.x] = FEATURE_EMOJI[f.type];
  return grid.map((row) => row.join(''));
};

/**
 * Reddit-markdown share text. Each grid row is wrapped in a spoiler (>!…!<)
 * so the layout stays hidden until tapped; rows end with two spaces to force
 * line breaks.
 */
/** Short title: `#12` for a daily, `Level 7` for a pack level. */
export const puzzleTitle = (kind: 'daily' | 'level', n: number): string =>
  kind === 'level' ? `Level ${n}` : `#${n}`;

/** One-line result posted as the comment; led by the emoji grown on the leftover dice. */
export const resultLine = (
  s: GameState,
  p: Puzzle,
  score: ScoreBreakdown,
  title: string,
  emoji?: string
): string =>
  `${emoji ? `${emoji} ` : ''}SPROLL ${title} ★${score.total} · 🎲${s.movesUsed}/${p.moveBudget} · ✨${score.harmony + score.biodiversity}`;

/** Full result with the emoji garden grid (copied to the clipboard). */
export const shareText = (
  s: GameState,
  p: Puzzle,
  score: ScoreBreakdown,
  title: string,
  spoiler = true,
  dieEmoji: string = DIE,
  sprout?: Cell | null
): string => {
  const head = resultLine(s, p, score, title);
  const rows = gardenRows(s, p, dieEmoji, sprout).map((r) =>
    spoiler ? `>!${r}!<` : r
  );
  return [head, '', ...rows.map((r) => `${r}  `)].join('\n');
};
