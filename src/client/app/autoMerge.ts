import type { PlantCandidate } from '../../shared/engine/engine';
import type { GameState } from '../../shared/engine/types';

/**
 * Pick the group a roll just completed: it must contain the rolled die.
 * Among subsets of a larger cluster prefer the most compact footprint,
 * then lowest sorted ids, so the choice is deterministic.
 */
export const pickAutoMerge = (
  s: GameState,
  candidates: readonly PlantCandidate[],
  rolledDieId: string
): PlantCandidate | null => {
  const pos = new Map(s.dice.map((d) => [d.id, d]));
  const scored = candidates
    .filter((c) => c.dieIds.includes(rolledDieId))
    .map((c) => {
      const cells = c.dieIds.map((id) => pos.get(id)!);
      const xs = cells.map((d) => d.x);
      const ys = cells.map((d) => d.y);
      const area =
        (Math.max(...xs) - Math.min(...xs) + 1) *
        (Math.max(...ys) - Math.min(...ys) + 1);
      return { c, area, key: c.dieIds.join('+') };
    })
    .sort((a, b) => a.area - b.area || (a.key < b.key ? -1 : 1));
  return scored[0]?.c ?? null;
};
