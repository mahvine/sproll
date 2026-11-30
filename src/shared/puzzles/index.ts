import type { Puzzle } from '../engine/types';
import catalogJson from './catalog.json';
import levelsJson from './levels.json';
import { loadPuzzles } from './validate';

const load = (raw: readonly unknown[], name: string): Puzzle[] => {
  const ok = loadPuzzles(raw);
  if (ok.length !== raw.length)
    throw new Error(`${name}: ${raw.length - ok.length} invalid puzzle(s)`);
  return ok;
};

export const CATALOG: readonly Puzzle[] = load(catalogJson, 'catalog');
/** Standalone level pack, posted by mods (playtesting); separate from the dailies. */
export const LEVELS: readonly Puzzle[] = load(levelsJson, 'levels');
