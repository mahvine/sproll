import { useState } from 'react';
import type { FeatureType } from '../../shared/engine/types';

export type Flight = {
  key: string;
  type: FeatureType;
  from: { x: number; y: number };
  to: { x: number; y: number };
};

const centerOf = (els: Element[]): { x: number; y: number } | null => {
  if (els.length === 0) return null;
  const rs = els.map((e) => e.getBoundingClientRect());
  const left = Math.min(...rs.map((r) => r.left));
  const right = Math.max(...rs.map((r) => r.right));
  const top = Math.min(...rs.map((r) => r.top));
  const bottom = Math.max(...rs.map((r) => r.bottom));
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
};

/** Measure a flight from a planted feature's cells to its goal chip. Null if either is missing. */
export const measureFlight = (
  featureId: string,
  type: FeatureType
): Flight | null => {
  const from = centerOf([
    ...document.querySelectorAll(
      `[data-feature-id="${CSS.escape(featureId)}"]`
    ),
  ]);
  const chip = document.querySelector(`[data-goal-type="${type}"]`);
  const to = chip ? centerOf([chip]) : null;
  return from && to
    ? { key: `${featureId}-${Date.now()}`, type, from, to }
    : null;
};

/** Pop animation trigger for a goal chip: bump a counter per type. */
export const usePops = () => {
  const [pops, setPops] = useState<Partial<Record<FeatureType, number>>>({});
  const pop = (t: FeatureType) =>
    setPops((p) => ({ ...p, [t]: (p[t] ?? 0) + 1 }));
  return { pops, pop };
};
