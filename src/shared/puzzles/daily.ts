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

export type DailyPick = {
  dailyId: string;
  number: number;
  date: string;
  puzzle: Puzzle;
  repeat: boolean;
};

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
    puzzle: { ...base, id: dailyId, date, title: `SPROLL #${number}` },
  };
};
