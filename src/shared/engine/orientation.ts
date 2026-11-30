import type { Direction, Face, Orientation } from './types';

/** The single canonical physical die. Opposite faces sum to seven. */
export const CANONICAL: Orientation = [1, 6, 2, 5, 3, 4];

export const DIRECTIONS: readonly Direction[] = ['N', 'S', 'E', 'W'];

export const DELTA: Readonly<Record<Direction, { dx: number; dy: number }>> = {
  N: { dx: 0, dy: -1 },
  S: { dx: 0, dy: 1 },
  E: { dx: 1, dy: 0 },
  W: { dx: -1, dy: 0 },
};

export const OPPOSITE: Readonly<Record<Direction, Direction>> = {
  N: 'S',
  S: 'N',
  E: 'W',
  W: 'E',
};

/** Orientation after rolling one cell in `dir` (GDD §4). */
export const rotate = (o: Orientation, dir: Direction): Orientation => {
  const [t, b, n, s, e, w] = o;
  switch (dir) {
    case 'N':
      return [s, n, t, b, e, w];
    case 'S':
      return [n, s, b, t, e, w];
    case 'E':
      return [w, e, n, s, t, b];
    case 'W':
      return [e, w, n, s, b, t];
  }
};

/** Top face that will show after rolling in `dir`. */
export const previewTop = (o: Orientation, dir: Direction): Face =>
  rotate(o, dir)[0];

export const orientationKey = (o: Orientation): string => o.join('');

const generateAll = (): readonly Orientation[] => {
  const seen = new Map<string, Orientation>([
    [orientationKey(CANONICAL), CANONICAL],
  ]);
  const queue: Orientation[] = [CANONICAL];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of DIRECTIONS) {
      const next = rotate(cur, d);
      const k = orientationKey(next);
      if (!seen.has(k)) {
        seen.set(k, next);
        queue.push(next);
      }
    }
  }
  return [...seen.values()].sort((a, b) =>
    orientationKey(a).localeCompare(orientationKey(b))
  );
};

/** All 24 proper rotations of the canonical die, sorted by key. */
export const ALL_ORIENTATIONS: readonly Orientation[] = generateAll();

const VALID_KEYS = new Set(ALL_ORIENTATIONS.map(orientationKey));
const INDEX = new Map(ALL_ORIENTATIONS.map((o, i) => [orientationKey(o), i]));

export const isValidOrientation = (o: readonly number[]): o is Orientation =>
  o.length === 6 && VALID_KEYS.has(o.join(''));

export const orientationIndex = (o: Orientation): number =>
  INDEX.get(orientationKey(o)) ?? -1;

export const orientationsWithTop = (top: Face): readonly Orientation[] =>
  ALL_ORIENTATIONS.filter((o) => o[0] === top);

/**
 * Visual rotation (0/90/180/270°) of a die's top face. The four orientations
 * sharing a top number get four different angles (ordered by their north
 * face), so a face drawn rotated, with a corner marker, looks different for
 * every orientation: same look ⇔ same orientation ⇔ same rolls.
 */
export const faceAngle = (o: Orientation): 0 | 90 | 180 | 270 => {
  const norths = ALL_ORIENTATIONS.filter((x) => x[0] === o[0])
    .map((x) => x[2])
    .sort((a, b) => a - b);
  const i = norths.indexOf(o[2]);
  return ([0, 90, 180, 270] as const)[i < 0 ? 0 : i]!;
};
