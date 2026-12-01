import { seedOf } from './seed';

export type ResultAction = 'challenge' | 'subscribe' | 'previous' | 'comment';

/**
 * The one extra button on the results card. Only actions that make sense are
 * eligible. "Previous" (an unfinished recent garden) leads with weight 4, to
 * keep players solving; challenge gets 2 after a great round (else 1);
 * subscribe and post-a-comment get 1. The pick is random but stable for
 * the same result, so reopening the card never flips the button.
 */
/** seedOf with an avalanche step, so near-identical keys still spread evenly. */
const mixed = (key: string): number => {
  let h = Math.floor(seedOf(key) * 4294967296);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const pickResultAction = (o: {
  key: string;
  canChallenge: boolean;
  greatRound: boolean;
  canSubscribe: boolean;
  hasPrevious: boolean;
  canComment?: boolean;
}): ResultAction | null => {
  const pool: ResultAction[] = [];
  if (o.canChallenge)
    pool.push(
      ...((o.greatRound
        ? ['challenge', 'challenge']
        : ['challenge']) as ResultAction[])
    );
  if (o.canSubscribe) pool.push('subscribe');
  if (o.canComment) pool.push('comment');
  if (o.hasPrevious) pool.push('previous', 'previous', 'previous', 'previous');
  if (pool.length === 0) return null;
  return pool[Math.floor(mixed(`action:${o.key}`) * pool.length)]!;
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
