import type { Standing } from './standing';
import type { Action, Puzzle } from './engine/types';

export type BestResult = {
  score: number;
  base: number;
  harmony: number;
  biodiversity: number;
  efficiency: number;
  rollsUsed: number;
  firstCompletionMoves: number;
  features: number;
  username: string;
  submittedAt: string;
};

export type InitResponse = {
  type: 'init';
  dailyId: string;
  dailyNumber: number;
  /** 'level' posts show a pack level instead of the daily. */
  kind: 'daily' | 'level';
  date: string;
  repeat: boolean;
  nextResetUtc: string;
  puzzle: Puzzle;
  username: string | null;
  /** Ranked submission requires a logged-in Reddit user. */
  canRank: boolean;
  /** Unfinished run in progress (e.g. a replay); takes precedence over the finished garden. */
  draft: Action[] | null;
  best: BestResult | null;
  /** Verified action log of the best finished garden, to show it again on return. */
  bestActions: Action[] | null;
  rank: number | null;
  /** Verified solution for this puzzle; the 💡 hint follows it while the player is on its path. */
  guide: Action[] | null;
  /** The comment this player already posted for this puzzle (and the score it showed). */
  shared: { score: number; url: string | null } | null;
  /** Emoji growing on this player's leftover dice (chosen when they commented). */
  leftoverEmoji: string | null;
  /** The nearest earlier puzzle that has a post in this subreddit (previous day, or previous level). */
  prev: { label: string; url: string } | null;
  /** True once this player subscribed through SPROLL's button. */
  subscribed: boolean;
  /** True until this account has made its first move (shows the guide hand). */
  firstRun: boolean;
};

export type DraftRequest = { dailyId: string; actions: Action[] };
export type DraftResponse = { type: 'draft'; saved: boolean };

export type SubmitRequest = {
  dailyId: string;
  rulesetVersion: string;
  actions: Action[];
};
export type SubmitResponse = {
  type: 'submit';
  result: BestResult;
  best: BestResult;
  improved: boolean;
  rank: number | null;
  /** Consecutive days with a finished daily (dailies only). */
  streak?: number;
};

export type LeaderboardEntry = {
  rank: number;
  username: string;
  score: number;
  rollsUsed: number;
  harmony: number;
};
export type LeaderboardResponse = {
  type: 'leaderboard';
  dailyId: string;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  total: number;
  /** From PERCENTILE_MIN_PLAYERS players on: where the viewer stands (instead of a crowded top list). */
  standing?: Standing;
};

/** emoji: one of LEFTOVER_EMOJI, grown on the garden's leftover dice. */
export type ShareRequest = { dailyId: string; emoji?: string };
export type ShareResponse = {
  type: 'share';
  commentUrl: string | null;
  alreadyShared: boolean;
  /** False when Reddit attributed the comment to the app account (app not yet approved). */
  asPlayer?: boolean;
};

/** Realtime message on a post's channel when someone posts their garden. */
export type LiveGrowth = {
  emoji: string;
  user: string;
  score: number;
  /** Sender's user id, so a player's own message can be skipped. */
  t2: string;
};
export const isLiveGrowth = (x: unknown): x is LiveGrowth =>
  typeof x === 'object' &&
  x !== null &&
  'emoji' in x &&
  typeof x.emoji === 'string' &&
  x.emoji.length <= 16 &&
  'user' in x &&
  typeof x.user === 'string' &&
  'score' in x &&
  typeof x.score === 'number' &&
  't2' in x &&
  typeof x.t2 === 'string';
/** Realtime channel for one post (letters, digits and underscores only). */
export const liveChannel = (postId: string): string =>
  `garden_${postId.replace(/[^a-zA-Z0-9_]/g, '')}`;

export type ErrorResponse = { type: 'error'; code: string; message: string };
