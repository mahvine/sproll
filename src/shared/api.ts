import type { Standing } from './standing';
import type { Action, Puzzle } from './engine/types';

export type BestResult = {
  score: number;
  base: number;
  harmony: number;
  biodiversity: number;
  efficiency: number;
  /** 💡 hints used (−10 each); absent on results from before the penalty. */
  hints?: number;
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
  shared: { score: number; url: string | null; words?: string } | null;
  /** Emoji growing on this player's leftover dice (chosen when they commented). */
  leftoverEmoji: string | null;
  /** The nearest earlier puzzle that has a post in this subreddit (previous day, or previous level). */
  prev: { label: string; url: string } | null;
  /** True once this player subscribed through SPROLL's button. */
  subscribed: boolean;
  /** True until this account has made its first move (shows the guide hand). */
  firstRun: boolean;
  /** Special ground (ice, mud, fire) this player has already been shown how-to-play for. */
  seenGround: ('ice' | 'mud' | 'fire')[];
};

export type DraftRequest = { dailyId: string; actions: Action[] };
export type DraftResponse = { type: 'draft'; saved: boolean };

export type SubmitRequest = {
  dailyId: string;
  rulesetVersion: string;
  actions: Action[];
  /** 💡 hints used in this run (−10 points each). */
  hints?: number;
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

/** emoji: any single emoji (GROWABLES are only suggestions), grown on the garden's leftover dice. */
export type ShareRequest = {
  dailyId: string;
  emoji?: string;
  /** The player's own words (required for a first comment). */
  words?: string;
};
export type ShareResponse = {
  type: 'share';
  commentUrl: string | null;
  alreadyShared: boolean;
  /** False when Reddit attributed the comment to the app account (app not yet approved). */
  asPlayer?: boolean;
  /** A better score went into the player's existing comment (edited, or as a reply under it). */
  updated?: boolean;
};

export type ErrorResponse = { type: 'error'; code: string; message: string };
