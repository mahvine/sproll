import type { ScoreBreakdown } from './score';
import type { FeatureType, GameState, Puzzle } from './types';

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

/** What a player can grow on their leftover dice (chosen when commenting). */
export const LEFTOVER_EMOJI = [
  '🌻',
  '🍄',
  '🐝',
  '🌵',
  '🍓',
  '🐸',
  '🌈',
  '🦋',
] as const;
export const isLeftoverEmoji = (e: unknown): e is string =>
  typeof e === 'string' && (LEFTOVER_EMOJI as readonly string[]).includes(e);

/** Emoji rows of the garden, one string per board row (Wordle-style). */
export const gardenRows = (
  s: GameState,
  p: Puzzle,
  dieEmoji: string = DIE
): string[] => {
  const grid: string[][] = Array.from({ length: p.height }, () =>
    Array<string>(p.width).fill(EMPTY)
  );
  for (const c of p.blockedCells) grid[c.y]![c.x] = ROCK;
  for (const d of s.dice) grid[d.y]![d.x] = dieEmoji;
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
  dieEmoji: string = DIE
): string => {
  const head = resultLine(s, p, score, title);
  const rows = gardenRows(s, p, dieEmoji).map((r) =>
    spoiler ? `>!${r}!<` : r
  );
  return [head, '', ...rows.map((r) => `${r}  `)].join('\n');
};
