import type { Difficulty } from '../../shared/engine/types';

export type StreakState = { last: string; count: number };

/** Next streak after finishing a daily on `date` (UTC YYYY-MM-DD). */
export const nextStreak = (
  prev: StreakState | null,
  date: string
): StreakState => {
  const dayBefore = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  if (!prev) return { last: date, count: 1 };
  if (prev.last === date) return prev;
  return { last: date, count: prev.last === dayBefore ? prev.count + 1 : 1 };
};

const TIER: Record<Difficulty, string> = { 1: '🌱', 2: '🌿', 3: '🌳', 4: '🌸' };

/** Flair text, e.g. `🌿 SPROLL #12 ★295 · 🔥3` (Reddit caps flair at 64 chars). */
export const flairText = (o: {
  dailyNumber: number;
  score: number;
  streak: number;
  difficulty?: Difficulty | undefined;
}): string =>
  `${o.difficulty ? TIER[o.difficulty] : '🌱'} SPROLL #${o.dailyNumber} ★${o.score}${o.streak > 1 ? ` · 🔥${o.streak}` : ''}`.slice(
    0,
    64
  );
