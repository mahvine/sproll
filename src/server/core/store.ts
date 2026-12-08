import { redis } from '@devvit/web/server';
import type { BestResult, LeaderboardEntry } from '../../shared/api';
import type { Action, Puzzle } from '../../shared/engine/types';
import { CATALOG, LEVELS } from '../../shared/puzzles/index';
import { checkWitness } from '../../shared/puzzles/validate';
import { nextStreak, type StreakState } from './streak';
import witnessesJson from '../../shared/puzzles/witnesses.json';
import {
  LAUNCH_DATE,
  dailyNumber,
  levelId,
  levelVersionId,
  parseLevelId,
  pickDaily,
  type DailyPick,
} from '../../shared/puzzles/daily';
import { puzzleSignature } from '../../shared/puzzles/signature';

const k = {
  puzzle: (dailyId: string) => `puzzle:${dailyId}`,
  meta: (dailyId: string) => `meta:${dailyId}`,
  post: (postId: string) => `post:${postId}`,
  postForDay: (dailyId: string) => `daypost:${dailyId}`,
  draft: (dailyId: string, userId: string) => `draft:${dailyId}:${userId}`,
  best: (dailyId: string, userId: string) => `best:${dailyId}:${userId}`,
  bestLog: (dailyId: string, userId: string) => `bestlog:${dailyId}:${userId}`,
  shared: (dailyId: string, userId: string) => `shared:${dailyId}:${userId}`,
  onboarded: (userId: string) => `onboarded:${userId}`,
  seenGround: (userId: string) => `seenground:${userId}`,
  leftover: (dailyId: string, userId: string) =>
    `leftover:${dailyId}:${userId}`,
  streak: (userId: string) => `streak:${userId}`,
  board: (dailyId: string) => `lb:${dailyId}`,
  rate: (action: RateAction, userId: string) => `rate:${action}:${userId}`,
};

const DRAFT_TTL = 3 * 86_400;

/**
 * Resolve the daily puzzle, persisting it on first use so a published
 * definition stays immutable even if the catalog code changes later.
 */
export const getDaily = async (date: string): Promise<DailyPick> => {
  const pick = pickDaily(CATALOG, date);
  // nx: first writer wins, so concurrent first requests agree on one definition
  await redis.set(
    k.meta(pick.dailyId),
    JSON.stringify({ number: pick.number, repeat: pick.repeat }),
    { nx: true }
  );
  await redis.set(k.puzzle(pick.dailyId), JSON.stringify(pick.puzzle), {
    nx: true,
  });
  const [stored, meta] = await Promise.all([
    redis.get(k.puzzle(pick.dailyId)),
    redis.get(k.meta(pick.dailyId)),
  ]);
  const m = meta
    ? (JSON.parse(meta) as Pick<DailyPick, 'number' | 'repeat'>)
    : pick;
  return {
    ...pick,
    number: m.number,
    repeat: m.repeat,
    puzzle: stored ? (JSON.parse(stored) as Puzzle) : pick.puzzle,
  };
};

/** Resolve level N from the pack, frozen in Redis on first use like a daily. Null if out of range. */
/** The 8-hex version tag of a layout (from its signature). */
const layoutTag = (p: Puzzle): string => puzzleSignature(p).slice(3, 11);

const levelPick = (
  n: number,
  id: string,
  base: Puzzle,
  puzzle: Puzzle
): DailyPick => ({
  dailyId: id,
  number: n,
  date: '',
  repeat: false,
  kind: 'level',
  baseId: base.id,
  puzzle,
});

/**
 * A level at its current layout. A level's layout is saved the first time
 * it is posted; if the pack has since changed that level, the new layout is
 * saved under its own versioned id (so it gets a fresh post and scores),
 * while posts of the old layout keep loading it (see getLevelById).
 */
export const getLevel = async (n: number): Promise<DailyPick | null> => {
  const base = Number.isInteger(n) ? LEVELS[n - 1] : undefined;
  if (!base) return null;
  const plain = levelId(n);
  const saved = await redis.get(k.puzzle(plain));
  const same =
    !saved || layoutTag(JSON.parse(saved) as Puzzle) === layoutTag(base);
  const id = same ? plain : levelVersionId(n, layoutTag(base));
  const fresh: Puzzle = { ...base, id, title: `Level ${n}` };
  await redis.set(k.puzzle(id), JSON.stringify(fresh), { nx: true });
  const stored = await redis.get(k.puzzle(id));
  return levelPick(
    n,
    id,
    base,
    stored ? (JSON.parse(stored) as Puzzle) : fresh
  );
};

/** A level by the exact id a post or request carries (old layouts keep working). */
export const getLevelById = async (id: string): Promise<DailyPick | null> => {
  const n = parseLevelId(id);
  const base = n !== null ? LEVELS[n - 1] : undefined;
  if (n === null || !base) return null;
  const stored = await redis.get(k.puzzle(id));
  if (stored) return levelPick(n, id, base, JSON.parse(stored) as Puzzle);
  return getLevel(n); // never saved: the current layout
};

export const levelCount = (): number => LEVELS.length;

const WITNESSES = witnessesJson as Record<
  string,
  { witness: Action[] } | undefined
>;

/**
 * The verified solution for a resolved puzzle, used as the 💡 hint guide.
 * Re-checked against the (possibly frozen) definition; null if it no longer fits.
 */
export const guideFor = (pick: DailyPick): Action[] | null => {
  const w = pick.baseId ? WITNESSES[pick.baseId]?.witness : undefined;
  return w && checkWitness(pick.puzzle, w).ok ? w : null;
};

export const linkPost = async (postId: string, dailyId: string) => {
  await redis.set(k.post(postId), dailyId);
  await redis.set(k.postForDay(dailyId), postId);
};
export const dailyIdForPost = (postId: string) => redis.get(k.post(postId));
export const postForDaily = (dailyId: string) =>
  redis.get(k.postForDay(dailyId));

export const saveDraft = (dailyId: string, userId: string, actions: Action[]) =>
  redis.set(k.draft(dailyId, userId), JSON.stringify(actions), {
    expiration: new Date(Date.now() + DRAFT_TTL * 1000),
  });

export const loadDraft = async (
  dailyId: string,
  userId: string
): Promise<Action[] | null> => {
  const raw = await redis.get(k.draft(dailyId, userId));
  return raw ? (JSON.parse(raw) as Action[]) : null;
};

/** Has this user ever made a move (first-run guide shown once per account)? */
export const isOnboarded = async (userId: string): Promise<boolean> =>
  Boolean(await redis.get(k.onboarded(userId)));
export const markOnboarded = (userId: string) =>
  redis.set(k.onboarded(userId), '1');

/** Special ground this player has been shown how-to-play for (ice, mud, fire). */
export const GROUND_KINDS = ['ice', 'mud', 'fire'] as const;
export type GroundKind = (typeof GROUND_KINDS)[number];
const isGroundKind = (x: unknown): x is GroundKind =>
  typeof x === 'string' && (GROUND_KINDS as readonly string[]).includes(x);
export const loadSeenGround = async (userId: string): Promise<GroundKind[]> => {
  const raw = await redis.get(k.seenGround(userId));
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter(isGroundKind) : [];
  } catch {
    return [];
  }
};
export const markSeenGround = async (userId: string, kinds: unknown) => {
  const add = Array.isArray(kinds) ? kinds.filter(isGroundKind) : [];
  if (add.length === 0) return;
  const seen = new Set([...(await loadSeenGround(userId)), ...add]);
  await redis.set(k.seenGround(userId), JSON.stringify([...seen]));
};

/** Score last shared as a comment today, to avoid duplicate share comments. */
export const lastShared = async (
  dailyId: string,
  userId: string
): Promise<SharedComment | null> => {
  const raw = await redis.get(k.shared(dailyId, userId));
  return raw ? (JSON.parse(raw) as SharedComment) : null;
};
/** The player's comment for a puzzle: its score, link, and (newer records) id and author. */
export type SharedComment = {
  score: number;
  url: string | null;
  commentId?: string;
  /** False when Reddit attributed it to the app account (so the app can edit it). */
  asPlayer?: boolean;
  /** What the player wrote, kept so a new best can rewrite the comment. */
  words?: string;
};
export const recordShared = (
  dailyId: string,
  userId: string,
  shared: SharedComment
) =>
  redis.set(k.shared(dailyId, userId), JSON.stringify(shared), {
    expiration: new Date(Date.now() + 7 * 86_400_000),
  });

/** Emoji this player grows on the leftover dice of their garden (set when commenting). */
export const loadLeftoverEmoji = async (
  dailyId: string,
  userId: string
): Promise<string | null> =>
  (await redis.get(k.leftover(dailyId, userId))) ?? null;
export const saveLeftoverEmoji = (
  dailyId: string,
  userId: string,
  emoji: string
) => redis.set(k.leftover(dailyId, userId), emoji);

export const clearDraft = (dailyId: string, userId: string) =>
  redis.del(k.draft(dailyId, userId));

export const loadBestActions = async (
  dailyId: string,
  userId: string
): Promise<Action[] | null> => {
  const raw = await redis.get(k.bestLog(dailyId, userId));
  return raw ? (JSON.parse(raw) as Action[]) : null;
};

export const loadBest = async (
  dailyId: string,
  userId: string
): Promise<BestResult | null> => {
  const raw = await redis.get(k.best(dailyId, userId));
  return raw ? (JSON.parse(raw) as BestResult) : null;
};

/** Higher score wins; ties prefer fewer rolls. */
export const isBetter = (a: BestResult, b: BestResult | null): boolean =>
  !b || a.score > b.score || (a.score === b.score && a.rollsUsed < b.rollsUsed);

/** Atomic compare-and-set of the personal best and leaderboard entry. */
export const submitBest = async (
  dailyId: string,
  userId: string,
  result: BestResult,
  actions: readonly Action[]
): Promise<{ best: BestResult; improved: boolean }> => {
  const key = k.best(dailyId, userId);
  for (let attempt = 0; attempt < 3; attempt++) {
    const tx = await redis.watch(key);
    const raw = await redis.get(key);
    const prev = raw ? (JSON.parse(raw) as BestResult) : null;
    if (!isBetter(result, prev)) {
      await tx.unwatch();
      return { best: prev ?? result, improved: false };
    }
    await tx.multi();
    await tx.set(key, JSON.stringify(result));
    await tx.set(k.bestLog(dailyId, userId), JSON.stringify(actions));
    await tx.zAdd(k.board(dailyId), { member: userId, score: result.score });
    try {
      const res: unknown = await tx.exec();
      if (res !== null && res !== undefined)
        return { best: result, improved: true };
    } catch (e) {
      console.warn('best-result transaction conflict, retrying', e);
    }
  }
  throw new Error('Concurrent submission conflict; please retry.');
};

/** Rank shared among equal scores: 1 + number of strictly higher scores. */
export const rankOf = async (
  dailyId: string,
  userId: string
): Promise<number | null> => {
  const board = k.board(dailyId);
  const score = await redis.zScore(board, userId);
  if (score === undefined) return null;
  const total = await redis.zCard(board);
  const ties = await redis.zRange(board, score, score, { by: 'score' });
  const last = ties[ties.length - 1];
  if (!last) return null;
  const highestAscRank = await redis.zRank(board, last.member);
  if (highestAscRank === undefined) return null;
  return total - highestAscRank;
};

export const topEntries = async (
  dailyId: string,
  limit: number
): Promise<{ entries: LeaderboardEntry[]; total: number }> => {
  const board = k.board(dailyId);
  const [rows, total] = await Promise.all([
    redis.zRange(board, 0, limit - 1, { by: 'rank', reverse: true }),
    redis.zCard(board),
  ]);
  const entries: LeaderboardEntry[] = [];
  let rank = 0;
  let prevScore: number | null = null;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.score !== prevScore) rank = i + 1;
    prevScore = row.score;
    const best = await loadBest(dailyId, row.member);
    entries.push({
      rank,
      username: best?.username ?? 'gardener',
      score: row.score,
      rollsUsed: best?.rollsUsed ?? 0,
      harmony: best?.harmony ?? 0,
    });
  }
  return { entries, total };
};

/** Fixed-window rate limit; returns false when exceeded. */
export type RateAction = 'draft' | 'submit' | 'share' | 'subscribe';

/** Requests allowed per player per minute, counted separately for each action. */
export const RATE_LIMITS: Readonly<Record<RateAction, number>> = {
  draft: 120,
  submit: 20,
  share: 5,
  subscribe: 5,
};

/**
 * Fixed-window rate limit, one counter per action. (A single shared counter
 * let progress saves during play use up the comment limit: the first
 * "Post comment" after a round got 429.)
 */
export const allowRequest = async (
  userId: string,
  action: RateAction
): Promise<boolean> => {
  const key = `${k.rate(action, userId)}:${Math.floor(Date.now() / 60_000)}`;
  const n = await redis.incrBy(key, 1);
  if (n === 1) await redis.expire(key, 120);
  return n <= RATE_LIMITS[action];
};

/**
 * Count consecutive UTC days with a finished daily. Finishing again on the
 * same day keeps the count; skipping a day restarts it at 1.
 */
export const recordPlayDay = async (
  userId: string,
  date: string
): Promise<number> => {
  const raw = await redis.get(k.streak(userId));
  const prev = raw ? (JSON.parse(raw) as StreakState) : null;
  const next = nextStreak(prev, date);
  if (next !== prev) await redis.set(k.streak(userId), JSON.stringify(next));
  return next.count;
};

/** Every score on a puzzle's board (for percentile standing). */
export const allScores = async (dailyId: string): Promise<number[]> =>
  (await redis.zRange(k.board(dailyId), 0, -1, { by: 'rank' })).map(
    (r) => r.score
  );

const postUrl = (subredditName: string, postId: string) =>
  `https://www.reddit.com/r/${subredditName}/comments/${postId.replace(/^t3_/, '')}/`;

/**
 * Link to keep players solving: the nearest of the last three posted puzzles
 * before this one that this player hasn't finished ("Try garden #N"). Null
 * when they've finished all three, so the results card offers something else.
 * Dailies look back up to two weeks (never before launch); levels count down.
 */
export const previousPuzzleLink = async (
  pick: DailyPick,
  subredditName: string | undefined,
  userId: string | undefined
): Promise<{ label: string; url: string } | null> => {
  if (!subredditName) return null;
  const candidates: { id: string; name: string; noun: 'garden' | 'level' }[] =
    [];
  if (pick.kind === 'level') {
    for (let n = pick.number - 1; n >= 1 && n >= pick.number - 30; n--)
      candidates.push({ id: levelId(n), name: `${n}`, noun: 'level' });
  } else {
    const day = Date.parse(`${pick.date}T00:00:00Z`);
    const launch = Date.parse(`${LAUNCH_DATE}T00:00:00Z`);
    for (let back = 1; back <= 14; back++) {
      const t = day - back * 86_400_000;
      if (t < launch) break;
      const date = new Date(t).toISOString().slice(0, 10);
      candidates.push({
        id: `daily-${date}`,
        name: `#${dailyNumber(date)}`,
        noun: 'garden',
      });
    }
  }
  let posted = 0;
  for (const c of candidates) {
    const postId = await postForDaily(c.id);
    if (!postId) continue;
    const finished = userId ? Boolean(await loadBest(c.id, userId)) : false;
    if (!finished)
      return {
        label: `Try ${c.noun} ${c.name}`,
        url: postUrl(subredditName, postId),
      };
    if (++posted >= 3) break;
  }
  return null;
};

/** Whether this player subscribed through SPROLL's button (Reddit doesn't let apps check real subscriptions). */
export const subscribedViaApp = async (
  subredditName: string | undefined,
  userId: string
): Promise<boolean> =>
  Boolean(
    subredditName && (await redis.get(`subscribed:${subredditName}:${userId}`))
  );
export const markSubscribed = (subredditName: string, userId: string) =>
  redis.set(`subscribed:${subredditName}:${userId}`, '1');
