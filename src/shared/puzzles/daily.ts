import type { Puzzle } from '../engine/types';

/** Day #1 of the daily challenge (UTC). */
export const LAUNCH_DATE = '2026-11-29';

const DAY_MS = 86_400_000;

export const utcDate = (now: Date): string => now.toISOString().slice(0, 10);

export const isDateString = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** 1-based daily number; dates before launch clamp to 1. */
export const dailyNumber = (date: string): number =>
  Math.max(
    1,
    Math.floor(
      (Date.parse(`${date}T00:00:00Z`) -
        Date.parse(`${LAUNCH_DATE}T00:00:00Z`)) /
        DAY_MS
    ) + 1
  );

export const nextResetUtc = (now: Date): string =>
  new Date(Math.floor(now.getTime() / DAY_MS) * DAY_MS + DAY_MS).toISOString();

export type PuzzleKind = 'daily' | 'level';

export type DailyPick = {
  /** Puzzle key: `daily-YYYY-MM-DD` or `level-NNN`; scopes drafts, bests and leaderboards. */
  dailyId: string;
  number: number;
  date: string;
  puzzle: Puzzle;
  repeat: boolean;
  kind?: PuzzleKind;
  /** Catalog/pack id the puzzle came from (keys its verified solution). */
  baseId?: string;
};

export const levelId = (n: number): string =>
  `level-${String(n).padStart(3, '0')}`;

/**
 * A level's number from its id. Ids are `level-091`, or, for a level whose
 * layout changed after it was first posted, `level-091-1a2b3c4d` (that
 * layout's signature), so the new layout gets its own post and scores.
 */
export const parseLevelId = (id: unknown): number | null => {
  const m =
    typeof id === 'string'
      ? /^level-(\d{1,4})(?:-[0-9a-f]{8})?$/.exec(id)
      : null;
  return m ? Number(m[1]) : null;
};

/** The id for a level's layout version (`level-091` or `level-091-<sig8>`). */
export const levelVersionId = (n: number, version: string | null): string =>
  version ? `${levelId(n)}-${version}` : levelId(n);

/**
 * Deterministic daily pick. When the catalog runs out it cycles and flags the
 * repetition; the daily id stays distinct so results never mix.
 */
export const pickDaily = (
  catalog: readonly Puzzle[],
  date: string
): DailyPick => {
  const number = dailyNumber(date);
  const idx = (number - 1) % catalog.length;
  const base = catalog[idx]!;
  const dailyId = `daily-${date}`;
  return {
    dailyId,
    number,
    date,
    repeat: number > catalog.length,
    baseId: base.id,
    puzzle: { ...base, id: dailyId, date, title: `SPROLL #${number}` },
  };
};
