import { seedOf } from './seed';

export type ResultAction = 'challenge' | 'subscribe' | 'previous';

/**
 * The one extra button on the results card. Only actions that make sense are
 * eligible; the most useful ones get double weight (challenge after a great
 * round, subscribe until the player has subscribed). The pick is random but
 * stable for the same result, so reopening the card never flips the button.
 */
export const pickResultAction = (o: {
  key: string;
  canChallenge: boolean;
  greatRound: boolean;
  canSubscribe: boolean;
  hasPrevious: boolean;
}): ResultAction | null => {
  const pool: ResultAction[] = [];
  if (o.canChallenge)
    pool.push(
      ...((o.greatRound
        ? ['challenge', 'challenge']
        : ['challenge']) as ResultAction[])
    );
  if (o.canSubscribe) pool.push('subscribe', 'subscribe');
  if (o.hasPrevious) pool.push('previous');
  if (pool.length === 0) return null;
  return pool[Math.floor(seedOf(`action:${o.key}`) * pool.length)]!;
};

/** Hidden payload carried by a challenge link (read back with getShareData). */
export type Challenge = { by: string; score: number; id: string };

export const encodeChallenge = (c: Challenge): string =>
  JSON.stringify({ c: 1, ...c });

export const decodeChallenge = (
  raw: string | undefined | null,
  puzzleId: string
): Challenge | null => {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const o = v as Record<string, unknown>;
    if (
      o.c !== 1 ||
      typeof o.by !== 'string' ||
      typeof o.score !== 'number' ||
      o.id !== puzzleId
    )
      return null;
    return { by: o.by.slice(0, 40), score: o.score, id: puzzleId };
  } catch {
    return null;
  }
};
