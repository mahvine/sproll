/** Stable pseudo-random from a string seed; decorative only (never affects rules). */
export const seedOf = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

/**
 * Art seed for one cell of a planted garden: the variant (which third of
 * [0,1)) is fixed per garden, the phase varies per cell.
 */
export const featureSeed = (featureId: string, cellIndex: number): number =>
  (Math.floor(seedOf(featureId) * 3) +
    0.1 +
    0.8 * seedOf(`${featureId}:${cellIndex}`)) /
  3;
