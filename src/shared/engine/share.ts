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

/** Emoji rows of the garden, one string per board row (Wordle-style). */
export const gardenRows = (s: GameState, p: Puzzle): string[] => {
  const grid: string[][] = Array.from({ length: p.height }, () =>
    Array<string>(p.width).fill(EMPTY)
  );
  for (const c of p.blockedCells) grid[c.y]![c.x] = ROCK;
  for (const d of s.dice) grid[d.y]![d.x] = DIE;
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

export const shareText = (
  s: GameState,
  p: Puzzle,
  score: ScoreBreakdown,
  title: string,
  spoiler = true
): string => {
  const head = `SPROLL ${title} ★${score.total} · 🎲${s.movesUsed}/${p.moveBudget} · ✨${score.harmony + score.biodiversity}`;
  const rows = gardenRows(s, p).map((r) => (spoiler ? `>!${r}!<` : r));
  return [head, '', ...rows.map((r) => `${r}  `)].join('\n');
};
