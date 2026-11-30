import { top } from '../../shared/engine/engine';
import type { Session } from '../../shared/engine/session';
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

/**
 * Undo one player turn. An automatic merge is part of the roll that caused
 * it, so when the latest actions are plantings of groups that roll made
 * exact, the roll is taken back together with them (restoring the roll
 * count). Anything else undoes just the last action.
 */
export const undoTurn = (s: Session): Session => {
  const n = s.actions.length;
  if (n === 0) return s;
  let k = n;
  while (k > 0 && s.actions[k - 1]!.type === 'PLANT') k--;
  let cut = n - 1;
  if (k < n && k > 0 && s.actions[k - 1]!.type === 'ROLL') {
    const made = new Set(
      newlyExact(s.states[k - 1]!, s.states[k]!).map((g) => g.dieIds.join('+'))
    );
    const allAuto = s.actions
      .slice(k)
      .every(
        (a) => a.type === 'PLANT' && made.has([...a.dieIds].sort().join('+'))
      );
    if (allAuto) cut = k - 1;
  }
  return {
    ...s,
    actions: s.actions.slice(0, cut),
    states: s.states.slice(0, cut + 1),
  };
};
