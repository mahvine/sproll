import { useCallback, useMemo, useState } from 'react';
import {
  RULESET_V1,
  calculateScore,
  canUndo,
  current,
  deriveObjectives,
  dispatch,
  findPlantCandidates,
  getRuleset,
  legalRolls,
  newSession,
  replay,
  restart,
  top,
  undo,
  validatePlant,
  type Action,
  type Direction,
  type FeatureType,
  type Puzzle,
  type Session,
} from '../../shared/engine/index';

export type Mode = 'move' | 'plant';
export type LastRoll = { dieId: string; direction: Direction; seq: number } | null;

/** Rebuild a session from a saved surviving action log. Invalid logs start fresh. */
const sessionFrom = (puzzle: Puzzle, actions: readonly Action[] | null): Session => {
  const rules = getRuleset(puzzle.rulesetVersion) ?? RULESET_V1;
  const fresh = newSession(puzzle, rules);
  if (!actions || actions.length === 0) return fresh;
  const r = replay(puzzle, rules, actions);
  if (!r.ok || r.value.state.status === 'FINISHED') return fresh;
  return { ...fresh, actions: [...actions], states: r.value.states };
};

/** Infer the target type from a plant selection (wildcards adopt the others' face). */
export const inferTarget = (faces: readonly number[]): FeatureType | null => {
  const natural = [...new Set(faces.filter((f) => f !== 1))];
  if (natural.length !== 1) return null;
  const t = natural[0];
  return t === 2 || t === 3 || t === 4 || t === 5 || t === 6 ? t : null;
};

export const useGame = (puzzle: Puzzle, initialActions: readonly Action[] | null) => {
  const [session, setSession] = useState<Session>(() => sessionFrom(puzzle, initialActions));
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('move');
  const [plantSel, setPlantSel] = useState<string[]>([]);
  const [lastRoll, setLastRoll] = useState<LastRoll>(null);
  const [message, setMessage] = useState<string | null>(null);

  const state = current(session);
  const rules = session.rules;
  const objectives = useMemo(() => deriveObjectives(state, puzzle), [state, puzzle]);
  const score = useMemo(() => calculateScore(state, puzzle, rules), [state, puzzle, rules]);
  const candidates = useMemo(() => findPlantCandidates(state, puzzle, rules), [state, puzzle, rules]);
  const remaining = puzzle.moveBudget - state.movesUsed;
  const previews = useMemo(
    () => (selected && mode === 'move' ? legalRolls(state, puzzle, selected) : []),
    [selected, mode, state, puzzle]
  );

  const plantTarget = useMemo(() => {
    const faces = plantSel.map((id) => state.dice.find((d) => d.id === id)).filter((d) => d !== undefined).map(top);
    return inferTarget(faces);
  }, [plantSel, state.dice]);

  const plantCheck = useMemo(() => {
    if (plantSel.length === 0) return { ok: false as const, message: 'Tap matching dice to choose a group.' };
    if (!plantTarget) return { ok: false as const, message: 'All chosen dice must show the same face.' };
    const r = validatePlant(state, puzzle, rules, plantSel, plantTarget);
    return r.ok ? { ok: true as const, message: '' } : { ok: false as const, message: r.error.message };
  }, [plantSel, plantTarget, state, puzzle, rules]);

  const commit = useCallback(
    (a: Action): boolean => {
      const r = dispatch(session, a);
      if (!r.ok) {
        setMessage(r.error.message);
        return false;
      }
      setSession(r.value);
      setMessage(null);
      return true;
    },
    [session]
  );

  const roll = useCallback(
    (dieId: string, direction: Direction) => {
      if (commit({ type: 'ROLL', dieId, direction })) {
        setLastRoll((p) => ({ dieId, direction, seq: (p?.seq ?? 0) + 1 }));
      }
    },
    [commit]
  );

  const tapDie = useCallback(
    (dieId: string) => {
      if (state.status !== 'ACTIVE') return;
      if (mode === 'plant') {
        setPlantSel((sel) => {
          if (sel.includes(dieId)) return sel.filter((x) => x !== dieId);
          if (sel.length === 0) {
            // jump-start with the first exact group containing this die
            const c = candidates.find((k) => k.dieIds.includes(dieId));
            if (c) return [...c.dieIds];
          }
          return [...sel, dieId];
        });
        return;
      }
      setSelected((s) => (s === dieId ? null : dieId));
    },
    [mode, candidates, state.status]
  );

  const enterPlant = useCallback(() => {
    setSelected(null);
    setMode('plant');
    setPlantSel(candidates.length === 1 ? [...candidates[0]!.dieIds] : []);
  }, [candidates]);

  const cancelPlant = useCallback(() => {
    setMode('move');
    setPlantSel([]);
  }, []);

  const confirmPlant = useCallback(() => {
    if (!plantTarget || !plantCheck.ok) return;
    if (commit({ type: 'PLANT', dieIds: [...plantSel].sort(), target: plantTarget })) {
      setPlantSel([]);
      setMode('move');
    }
  }, [plantTarget, plantCheck.ok, plantSel, commit]);

  const doUndo = useCallback(() => {
    setSession((s) => undo(s));
    setSelected(null);
    setPlantSel([]);
    setMode('move');
    setLastRoll(null);
  }, []);

  const doRestart = useCallback(() => {
    setSession((s) => restart(s));
    setSelected(null);
    setPlantSel([]);
    setMode('move');
    setLastRoll(null);
  }, []);

  const finish = useCallback(() => commit({ type: 'FINISH' }), [commit]);

  return {
    puzzle,
    session,
    state,
    rules,
    objectives,
    score,
    candidates,
    remaining,
    previews,
    selected,
    setSelected,
    mode,
    plantSel,
    plantTarget,
    plantCheck,
    lastRoll,
    message,
    canUndo: canUndo(session),
    tapDie,
    roll,
    enterPlant,
    cancelPlant,
    confirmPlant,
    undo: doUndo,
    restart: doRestart,
    finish,
  };
};

export type Game = ReturnType<typeof useGame>;
