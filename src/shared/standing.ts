/** Leaderboards switch from a top list to percentiles at this many players. */
export const PERCENTILE_MIN_PLAYERS = 30;

export type Standing = {
  total: number;
  /** % of players at or above your score (ties count with you): "Top X%". */
  topPct: number;
  /** % of players strictly below your score: "You beat X%". */
  beatPct: number;
  /** Other players with exactly your score. */
  tiedWithYou: number;
  /** Score distribution in equal-width bins, low → high; `mine` marks your bin. */
  bins: { from: number; to: number; count: number; mine: boolean }[];
};

/** Where a score sits among all scores for a puzzle (pure; ties handled honestly). */
export const standing = (
  scores: readonly number[],
  mine: number,
  binCount = 8
): Standing => {
  const total = scores.length;
  const atOrAbove = scores.filter((s) => s >= mine).length;
  const below = scores.filter((s) => s < mine).length;
  const tied = scores.filter((s) => s === mine).length;
  const lo = Math.min(...scores, mine);
  const hi = Math.max(...scores, mine);
  const n = hi === lo ? 1 : binCount;
  const width = (hi - lo) / n || 1;
  const idx = (s: number) =>
    hi === lo ? 0 : Math.min(n - 1, Math.floor((s - lo) / width));
  const bins = Array.from({ length: n }, (_, i) => ({
    from: Math.round(lo + i * width),
    to: Math.round(i === n - 1 ? hi : lo + (i + 1) * width),
    count: 0,
    mine: false,
  }));
  for (const s of scores) bins[idx(s)]!.count += 1;
  bins[idx(mine)]!.mine = true;
  const pct = (x: number) =>
    total === 0 ? 0 : Math.max(1, Math.round((100 * x) / total));
  return {
    total,
    topPct: Math.min(100, pct(atOrAbove)),
    beatPct: total === 0 ? 0 : Math.floor((100 * below) / total),
    tiedWithYou: Math.max(0, tied - 1),
    bins,
  };
};
