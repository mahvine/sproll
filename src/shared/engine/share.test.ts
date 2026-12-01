import { describe, expect, it } from 'vitest';
import witnesses from '../puzzles/witnesses.json';
import { CATALOG } from '../puzzles/index';
import {
  RULESET_V1,
  calculateScore,
  gardenRows,
  replay,
  puzzleTitle,
  resultLine,
  sproutCell,
  sproutNumber,
  growSpots,
  shareText,
  type Action,
} from './index';

const p = CATALOG[0]!;
const log = (witnesses as Record<string, { witness: Action[] }>)[p.id]!.witness;
const r = replay(p, RULESET_V1, log);
if (!r.ok) throw new Error(r.error.message);
const s = r.value.state;

describe('share text', () => {
  it('draws one emoji row per board row, every cell accounted for', () => {
    const rows = gardenRows(s, p);
    expect(rows).toHaveLength(p.height);
    for (const row of rows)
      expect([...new Intl.Segmenter().segment(row)]).toHaveLength(p.width);
    const all = rows.join('');
    expect(all).toContain('🟦'); // a water feature exists in this puzzle's solution
  });
  it('wraps rows in Reddit spoilers with hard line breaks; header carries the score', () => {
    const text = shareText(s, p, calculateScore(s, p, RULESET_V1), '#7');
    const lines = text.split('\n');
    expect(puzzleTitle('level', 7)).toBe('Level 7');
    expect(lines[0]).toMatch(/^SPROLL #7 ★\d+ · 🎲\d+\/\d+ · ✨\d+$/);
    expect(lines.slice(2)).toHaveLength(p.height);
    for (const l of lines.slice(2)) expect(l).toMatch(/^>!.+!< {2}$/);
    expect(
      shareText(s, p, calculateScore(s, p, RULESET_V1), 'Level 7', false)
    ).not.toContain('>!');
  });
  it('grows the chosen emoji on leftover dice', () => {
    const rows = gardenRows(s, p, '🌻').join('');
    expect(rows).not.toContain('🎲');
    expect([...rows.matchAll(/🌻/gu)]).toHaveLength(s.dice.length);
  });
  it('posts a single result line, led by the chosen emoji', () => {
    const sc = calculateScore(s, p, RULESET_V1);
    expect(resultLine(s, p, sc, '#7')).toMatch(/^SPROLL #7 ★\d+/);
    expect(resultLine(s, p, sc, '#7', '🍄')).toMatch(/^🍄 SPROLL #7 ★\d+/);
    expect(resultLine(s, p, sc, '#7')).not.toContain('\n');
  });
  it('sprouts on cell N by date, or the nearest free one', () => {
    expect(sproutNumber('daily', '2026-12-02', 5)).toBe(2);
    expect(sproutNumber('level', '2026-12-02', 7)).toBe(7);
    const empty = { ...s, dice: [], features: [] };
    const open = { ...p, blockedCells: [] };
    expect(sproutCell(empty, open, 1)).toEqual({ x: 0, y: 0 });
    expect(sproutCell(empty, open, 2)).toEqual({ x: 1, y: 0 });
    expect(sproutCell(empty, open, open.width + 1)).toEqual({ x: 0, y: 1 });
    // wraps on small boards
    const total = open.width * open.height;
    expect(sproutCell(empty, open, total + 2)).toEqual({ x: 1, y: 0 });
    // cell 2 taken: the next free one, later first
    const blocked = { ...open, blockedCells: [{ x: 1, y: 0 }] };
    expect(sproutCell(empty, blocked, 2)).toEqual({ x: 2, y: 0 });
    // never on a garden, rock or die
    const c = sproutCell(s, p, 2);
    expect(c).not.toBeNull();
    const taken = new Set([
      ...p.blockedCells.map((b) => `${b.x},${b.y}`),
      ...s.dice.map((d) => `${d.x},${d.y}`),
      ...s.features.flatMap((f) => f.cells.map((x) => `${x.x},${x.y}`)),
    ]);
    expect(taken.has(`${c!.x},${c!.y}`)).toBe(false);
    // leftover dice take precedence
    expect(growSpots(s, p, 2)).toHaveLength(Math.max(s.dice.length, 1));
  });
});
