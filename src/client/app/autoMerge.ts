import { top } from '../../shared/engine/engine';
import type { FeatureType, GameState } from '../../shared/engine/types';

export type MergeGroup = { target: FeatureType; dieIds: string[] };

const key = (g: MergeGroup) => `${g.target}:${g.dieIds.join('+')}`;

/**
 * Connected clusters of dice showing the same face N whose size is exactly N.
 * Oversized clusters are ambiguous and never merge on their own.
 */
export const exactGroups = (s: GameState): MergeGroup[] => {
  const out: MergeGroup[] = [];
  const seen = new Set<string>();
  for (const d of s.dice) {
    const face = top(d);
    if (face === 1 || seen.has(d.id)) continue;
    const comp = [d];
    seen.add(d.id);
    for (let i = 0; i < comp.length; i++) {
      const c = comp[i]!;
      for (const o of s.dice)
        if (
          !seen.has(o.id) &&
          top(o) === face &&
          Math.abs(o.x - c.x) + Math.abs(o.y - c.y) === 1
        ) {
          seen.add(o.id);
          comp.push(o);
        }
    }
    if (comp.length === face)
      out.push({ target: face, dieIds: comp.map((x) => x.id).sort() });
  }
  return out;
};

/** Groups that became exactly-sized because of the last roll (not ones already sitting there). */
export const newlyExact = (
  before: GameState,
  after: GameState
): MergeGroup[] => {
  const had = new Set(exactGroups(before).map(key));
  return exactGroups(after).filter((g) => !had.has(key(g)));
};
