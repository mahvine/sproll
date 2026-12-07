import { areAdjacent } from './board';
import { remainingMoves } from './engine';
import type { Ruleset } from './ruleset';
import type { Feature, FeatureType, GameState, Puzzle } from './types';

export type HarmonyPair = {
  a: string;
  b: string;
  types: [FeatureType, FeatureType];
  points: number;
};

export type ScoreBreakdown = {
  base: number;
  harmony: number;
  harmonyPairs: HarmonyPair[];
  biodiversity: number;
  efficiency: number;
  total: number;
  /** True only for a FINISHED run; otherwise the score is a projection. */
  final: boolean;
};

/** Points taken off for each 💡 hint used in a run. */
export const HINT_PENALTY = 10;

/** A run's score after hints: never below zero. */
export const withHints = (total: number, hints: number): number =>
  Math.max(0, total - HINT_PENALTY * Math.max(0, Math.floor(hints)));

export const featuresAdjacent = (f: Feature, g: Feature): boolean =>
  f.cells.some((c) => g.cells.some((d) => areAdjacent(c, d)));

export const baseScore = (rules: Ruleset, type: FeatureType): number =>
  rules.baseMultiplier * type * type;

/** Score is derived entirely from canonical state. */
export const calculateScore = (
  s: GameState,
  p: Puzzle,
  rules: Ruleset
): ScoreBreakdown => {
  const base = s.features.reduce((sum, f) => sum + baseScore(rules, f.type), 0);
  const harmonyPairs: HarmonyPair[] = [];
  for (let i = 0; i < s.features.length; i++) {
    for (let j = i + 1; j < s.features.length; j++) {
      const f = s.features[i]!;
      const g = s.features[j]!;
      const rule = rules.harmony.find(
        (h) =>
          (h.a === f.type && h.b === g.type) ||
          (h.a === g.type && h.b === f.type)
      );
      if (rule && featuresAdjacent(f, g)) {
        harmonyPairs.push({
          a: f.id,
          b: g.id,
          types: [f.type, g.type],
          points: rule.points,
        });
      }
    }
  }
  const harmony = harmonyPairs.reduce((sum, h) => sum + h.points, 0);
  const distinct = new Set(s.features.map((f) => f.type)).size;
  const biodiversity =
    distinct >= rules.biodiversity.minTypes ? rules.biodiversity.points : 0;
  const efficiency =
    rules.efficiencyPerRoll * Math.max(0, remainingMoves(s, p));
  return {
    base,
    harmony,
    harmonyPairs,
    biodiversity,
    efficiency,
    total: base + harmony + biodiversity + efficiency,
    final: s.status === 'FINISHED',
  };
};
