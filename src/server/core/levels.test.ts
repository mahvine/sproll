import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../../shared/puzzles/index';
import { parseLevelId } from '../../shared/puzzles/daily';

// an in-memory stand-in for Reddit's Redis (get / set with nx)
const mem = new Map<string, string>();
vi.mock('@devvit/web/server', () => ({
  redis: {
    get: async (k: string) => mem.get(k),
    set: async (k: string, v: string, o?: { nx?: boolean }) => {
      if (o?.nx && mem.has(k)) return;
      mem.set(k, v);
    },
  },
}));
const { getLevel, getLevelById } = await import('./store');

describe('level layouts are versioned when the pack changes', () => {
  beforeEach(() => mem.clear());
  it('first post: the plain id, saved with the current layout', async () => {
    const p = await getLevel(91);
    expect(p?.dailyId).toBe('level-091');
    expect(p?.puzzle.initialDice).toEqual(LEVELS[90]!.initialDice);
  });
  it('after the pack changed that level: a fresh versioned id with the new layout', async () => {
    // level 91 was first posted with an older (ice-only) layout
    const old = {
      ...LEVELS[90]!,
      id: 'level-091',
      mudCells: [],
      iceCells: [{ x: 0, y: 0 }],
    };
    mem.set('puzzle:level-091', JSON.stringify(old));
    const p = await getLevel(91);
    expect(p?.dailyId).toMatch(/^level-091-[0-9a-f]{8}$/);
    expect(parseLevelId(p?.dailyId)).toBe(91);
    expect(p?.puzzle.mudCells).toEqual(LEVELS[90]!.mudCells);
    // the old post still loads its own layout
    const before = await getLevelById('level-091');
    expect(before?.puzzle.iceCells).toEqual([{ x: 0, y: 0 }]);
    // and the new id is stable
    expect((await getLevel(91))?.dailyId).toBe(p?.dailyId);
  });
  it('unknown level numbers and ids are refused', async () => {
    expect(await getLevel(0)).toBeNull();
    expect(await getLevel(301)).toBeNull();
    expect(await getLevelById('level-999-deadbeef')).toBeNull();
    expect(parseLevelId('level-091-XYZ')).toBeNull();
  });
});
