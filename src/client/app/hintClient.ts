import type { Ruleset } from '../../shared/engine/ruleset';
import type { Action, GameState, Puzzle } from '../../shared/engine/types';
import { findHint, type Hint } from './hint';

let worker: Worker | null | undefined;
let seq = 0;

const getWorker = (): Worker | null => {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./hint.worker.ts', import.meta.url), {
      type: 'module',
    });
  } catch {
    worker = null;
  }
  return worker;
};

/** Run the hint search off the main thread; falls back to inline if workers are unavailable. */
export const requestHint = (
  state: GameState,
  puzzle: Puzzle,
  rules: Ruleset,
  guide: readonly Action[] | null = null
): Promise<Hint> => {
  const w = getWorker();
  if (!w)
    return new Promise((resolve) =>
      setTimeout(
        () => resolve(findHint(state, puzzle, rules, undefined, guide)),
        30
      )
    );
  const id = ++seq;
  return new Promise((resolve) => {
    const fallback = () => {
      w.removeEventListener('message', onMsg);
      worker = null;
      resolve(findHint(state, puzzle, rules, undefined, guide));
    };
    const onMsg = (e: MessageEvent<{ id: number; hint: Hint }>) => {
      if (e.data.id !== id) return;
      w.removeEventListener('message', onMsg);
      w.removeEventListener('error', fallback);
      resolve(e.data.hint);
    };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', fallback, { once: true });
    w.postMessage({ id, state, puzzle, guide: guide ? [...guide] : null });
  });
};
