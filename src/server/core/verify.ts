import {
  calculateScore,
  getRuleset,
  isActionShape,
  replay,
  type Action,
  type Puzzle,
} from '../../shared/engine/index';

export type Verified = {
  actions: Action[];
  score: number;
  base: number;
  harmony: number;
  biodiversity: number;
  efficiency: number;
  rollsUsed: number;
  firstCompletionMoves: number;
  features: number;
};

export type VerifyError = { code: string; message: string };

/**
 * Re-derive everything from the immutable puzzle + action log. Client score,
 * remaining moves and layout are never trusted.
 */
export const verifySubmission = (
  puzzle: Puzzle,
  body: unknown,
  opts: { requireFinished: boolean }
): { ok: true; value: Verified } | { ok: false; error: VerifyError } => {
  if (typeof body !== 'object' || body === null)
    return {
      ok: false,
      error: { code: 'BAD_REQUEST', message: 'Body must be an object.' },
    };
  const b = body as Record<string, unknown>;
  if (b.dailyId !== puzzle.id)
    return {
      ok: false,
      error: { code: 'WRONG_PUZZLE', message: 'Puzzle mismatch.' },
    };
  if (opts.requireFinished && b.rulesetVersion !== puzzle.rulesetVersion)
    return {
      ok: false,
      error: { code: 'WRONG_RULESET', message: 'Ruleset mismatch.' },
    };
  const rules = getRuleset(puzzle.rulesetVersion);
  if (!rules)
    return {
      ok: false,
      error: { code: 'WRONG_RULESET', message: 'Unknown ruleset.' },
    };
  if (!Array.isArray(b.actions) || !b.actions.every(isActionShape))
    return {
      ok: false,
      error: { code: 'BAD_REQUEST', message: 'Malformed action log.' },
    };
  const actions: Action[] = b.actions;
  const r = replay(puzzle, rules, actions);
  if (!r.ok)
    return {
      ok: false,
      error: { code: r.error.code, message: r.error.message },
    };
  const s = r.value.state;
  if (opts.requireFinished && s.status !== 'FINISHED')
    return {
      ok: false,
      error: { code: 'NOT_FINISHED', message: 'Run is not finished.' },
    };
  const sc = calculateScore(s, puzzle, rules);
  return {
    ok: true,
    value: {
      actions,
      score: sc.total,
      base: sc.base,
      harmony: sc.harmony,
      biodiversity: sc.biodiversity,
      efficiency: sc.efficiency,
      rollsUsed: s.movesUsed,
      firstCompletionMoves: s.firstCompletionMoves ?? -1,
      features: s.features.length,
    },
  };
};
