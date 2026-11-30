import type { FeatureType } from './types';

export type HarmonyRule = {
  readonly a: FeatureType;
  readonly b: FeatureType;
  readonly points: number;
};

export type Ruleset = {
  readonly version: string;
  /** Base points per planted group = baseMultiplier × N². */
  readonly baseMultiplier: number;
  readonly harmony: readonly HarmonyRule[];
  readonly biodiversity: { readonly minTypes: number; readonly points: number };
  readonly efficiencyPerRoll: number;
  /** Smallest group size in which a wildcard (face 1) may substitute. */
  readonly wildcardMinGroup: number;
};

export const RULESET_V1: Ruleset = {
  version: '1',
  baseMultiplier: 5,
  harmony: [
    { a: 2, b: 4, points: 15 }, // flowers ↔ water
    { a: 3, b: 4, points: 20 }, // trees ↔ water
    { a: 5, b: 3, points: 25 }, // mushrooms ↔ trees
    { a: 6, b: 4, points: 30 }, // cherry ↔ water
  ],
  biodiversity: { minTypes: 3, points: 20 },
  efficiencyPerRoll: 5,
  wildcardMinGroup: 3,
};

export const RULESETS: Readonly<Record<string, Ruleset>> = {
  [RULESET_V1.version]: RULESET_V1,
};

export const getRuleset = (version: string): Ruleset | undefined =>
  RULESETS[version];

export const FEATURE_NAMES: Readonly<Record<FeatureType, string>> = {
  2: 'Flower bed',
  3: 'Tree grove',
  4: 'Water',
  5: 'Mushroom grove',
  6: 'Cherry blossom grove',
};

export const FEATURE_TYPES: readonly FeatureType[] = [2, 3, 4, 5, 6];
