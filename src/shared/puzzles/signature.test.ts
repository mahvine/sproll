import { describe, expect, it } from 'vitest';
import type { Orientation, Puzzle } from '../engine/types';
import { CATALOG, LEVELS } from './index';
import { findDuplicates, puzzleSignature } from './signature';

const base = CATALOG[0]!;

/** The same board turned a quarter clockwise (dice turn with it). */
const turned = (p: Puzzle): Puzzle => {
  const cell = (c: { x: number; y: number }) => ({
    x: p.height - 1 - c.y,
    y: c.x,
  });
  const o = ([t, b, n, s, e, w]: Orientation): Orientation => [
    t,
    b,
    w,
    e,
    n,
    s,
  ];
  return {
    ...p,
    width: p.height,
    height: p.width,
    blockedCells: p.blockedCells.map(cell),
    iceCells: p.iceCells?.map(cell),
    initialDice: p.initialDice.map((d) => ({
      ...d,
      ...cell(d),
      orientation: o(d.orientation),
    })),
  };
};
/** Left–right mirror. */
const mirrored = (p: Puzzle): Puzzle => {
  const cell = (c: { x: number; y: number }) => ({
    x: p.width - 1 - c.x,
    y: c.y,
  });
  const o = ([t, b, n, s, e, w]: Orientation): Orientation => [
    t,
    b,
    n,
    s,
    w,
    e,
  ];
  return {
    ...p,
    blockedCells: p.blockedCells.map(cell),
    iceCells: p.iceCells?.map(cell),
    initialDice: p.initialDice.map((d) => ({
      ...d,
      ...cell(d),
      orientation: o(d.orientation),
    })),
  };
};

describe('puzzle signature', () => {
  it('is stable and ignores names, dates and the roll budget', () => {
    const s = puzzleSignature(base);
    expect(s).toMatch(/^sp-[0-9a-f]{16}$/);
    expect(
      puzzleSignature({
        ...base,
        id: 'x',
        title: 'Other',
        date: '2030-01-01',
        moveBudget: 99,
      })
    ).toBe(s);
    // die ids don't matter either
    expect(
      puzzleSignature({
        ...base,
        initialDice: base.initialDice.map((d, i) => ({ ...d, id: `z${i}` })),
      })
    ).toBe(s);
  });
  it('is the same for a rotated or mirrored copy of the board', () => {
    const s = puzzleSignature(base);
    expect(puzzleSignature(turned(base))).toBe(s);
    expect(puzzleSignature(turned(turned(base)))).toBe(s);
    expect(puzzleSignature(mirrored(base))).toBe(s);
    expect(puzzleSignature(mirrored(turned(base)))).toBe(s);
  });
  it('changes when the layout, dice, ice or goals change', () => {
    const s = puzzleSignature(base);
    const d0 = base.initialDice[0]!;
    const moved = {
      ...base,
      initialDice: [
        { ...d0, x: (d0.x + 1) % base.width },
        ...base.initialDice.slice(1),
      ],
    };
    expect(puzzleSignature(moved)).not.toBe(s);
    expect(puzzleSignature({ ...base, iceCells: [{ x: 0, y: 0 }] })).not.toBe(
      s
    );
    expect(
      puzzleSignature({ ...base, objectives: [{ type: 2, count: 9 }] })
    ).not.toBe(s);
  });
  it('no two published puzzles are the same', () => {
    expect(findDuplicates([...CATALOG, ...LEVELS])).toEqual([]);
  });
});
