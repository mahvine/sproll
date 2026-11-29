import type { Puzzle } from '../engine/types';
import catalogJson from './catalog.json';
import tutorialJson from './tutorial.json';
import { loadPuzzles } from './validate';

const load = (raw: readonly unknown[], name: string): Puzzle[] => {
  const ok = loadPuzzles(raw);
  if (ok.length !== raw.length) throw new Error(`${name}: ${raw.length - ok.length} invalid puzzle(s)`);
  return ok;
};

export const CATALOG: readonly Puzzle[] = load(catalogJson, 'catalog');
export const TUTORIAL: readonly Puzzle[] = load(tutorialJson, 'tutorial');
