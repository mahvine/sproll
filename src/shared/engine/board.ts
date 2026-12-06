import type { Cell, Die, GameState, Puzzle } from './types';

export const cellKey = (x: number, y: number): string => `${x},${y}`;

export const inBounds = (p: Puzzle, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < p.width && y < p.height;

export const isBlocked = (p: Puzzle, x: number, y: number): boolean =>
  p.blockedCells.some((c) => c.x === x && c.y === y);

export const isIce = (p: Puzzle, x: number, y: number): boolean =>
  p.iceCells?.some((c) => c.x === x && c.y === y) ?? false;

export const isMud = (p: Puzzle, x: number, y: number): boolean =>
  p.mudCells?.some((c) => c.x === x && c.y === y) ?? false;

/** A fire that is still burning (not yet put out by a die). */
export const isFire = (
  p: Puzzle,
  s: { burned?: readonly Cell[] },
  x: number,
  y: number
): boolean =>
  (p.fireCells?.some((c) => c.x === x && c.y === y) ?? false) &&
  !(s.burned?.some((c) => c.x === x && c.y === y) ?? false);

export const areAdjacent = (a: Cell, b: Cell): boolean =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

export type Occupant =
  | { kind: 'empty' }
  | { kind: 'blocked' }
  | { kind: 'die'; die: Die }
  | { kind: 'feature'; featureId: string };

export const occupantAt = (
  p: Puzzle,
  s: GameState,
  x: number,
  y: number
): Occupant => {
  if (isBlocked(p, x, y)) return { kind: 'blocked' };
  const die = s.dice.find((d) => d.x === x && d.y === y);
  if (die) return { kind: 'die', die };
  const f = s.features.find((ft) =>
    ft.cells.some((c) => c.x === x && c.y === y)
  );
  if (f) return { kind: 'feature', featureId: f.id };
  return { kind: 'empty' };
};

/** True when the cell set is orthogonally connected (diagonals do not count). */
export const isConnected = (cells: readonly Cell[]): boolean => {
  if (cells.length === 0) return false;
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length > 0) {
    const i = stack.pop()!;
    cells.forEach((c, j) => {
      if (!seen.has(j) && areAdjacent(cells[i]!, c)) {
        seen.add(j);
        stack.push(j);
      }
    });
  }
  return seen.size === cells.length;
};
