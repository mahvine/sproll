import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  undo,
  type Action,
  type Direction,
  type FeatureType,
  type Puzzle,
  type Session,
} from '../../shared/engine/index';
import { pickAutoMerge } from './autoMerge';
import type { Hint } from './hint';
import { requestHint } from './hintClient';

export type LastRoll = {
  dieId: string;
  direction: Direction;
  seq: number;
} | null;

/** How long a freshly formed group glows before it merges on its own. */
export const MERGE_DELAY_MS = 900;

/** Rebuild a session from a saved surviving action log. Invalid logs start fresh. */
const sessionFrom = (
  puzzle: Puzzle,
  actions: readonly Action[] | null
): Session => {
  const rules = getRuleset(puzzle.rulesetVersion) ?? RULESET_V1;
  const fresh = newSession(puzzle, rules);
  if (!actions || actions.length === 0) return fresh;
  const r = replay(puzzle, rules, actions);
  // a finished log is restored too, so a returning player sees their garden
  if (!r.ok) return fresh;
  return { ...fresh, actions: [...actions], states: r.value.states };
};

/** Apply actions in order, stopping at the first failure. */
const chain = (s: Session, actions: readonly Action[]): Session => {
  let cur = s;
  for (const a of actions) {
    const r = dispatch(cur, a);
    if (!r.ok) break;
    cur = r.value;
  }
  return cur;
};

/** Planting is followed by an automatic finish once every goal is met. */
const plantAndMaybeFinish = (
  s: Session,
  dieIds: readonly string[],
  target: FeatureType
): Session => {
  const planted = chain(s, [
    { type: 'PLANT', dieIds: [...dieIds].sort(), target },
  ]);
  if (planted === s) return s;
  return deriveObjectives(current(planted), planted.puzzle).allMet
    ? chain(planted, [{ type: 'FINISH' }])
    : planted;
};

export const useGame = (
  puzzle: Puzzle,
  initialActions: readonly Action[] | null
) => {
  const [session, setSession] = useState<Session>(() =>
    sessionFrom(puzzle, initialActions)
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [lastRoll, setLastRoll] = useState<LastRoll>(null);
  /** Group waiting to merge; null when none or when the player held it. */
  const [pending, setPending] = useState<{
    dieIds: string[];
    target: FeatureType;
  } | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [thinking, setThinking] = useState(false);
  const [bump, setBump] = useState(0);

  const state = current(session);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  const rules = session.rules;
  const objectives = useMemo(
    () => deriveObjectives(state, puzzle),
    [state, puzzle]
  );
  const score = useMemo(
    () => calculateScore(state, puzzle, rules),
    [state, puzzle, rules]
  );
  const remaining = puzzle.moveBudget - state.movesUsed;
  const previews = useMemo(
    () => (selected ? legalRolls(state, puzzle, selected) : []),
    [selected, state, puzzle]
  );

  const mergeNow = useCallback(() => {
    if (!pending) return;
    setSession((s) => plantAndMaybeFinish(s, pending.dieIds, pending.target));
    setPending(null);
  }, [pending]);

  // Pending group merges by itself after a short pause.
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!pending) return;
    timer.current = window.setTimeout(mergeNow, MERGE_DELAY_MS);
    return () => window.clearTimeout(timer.current);
  }, [pending, mergeNow]);

  const roll = useCallback(
    (dieId: string, direction: Direction) => {
      const r = dispatch(session, { type: 'ROLL', dieId, direction });
      if (!r.ok) {
        setBump((b) => b + 1);
        return;
      }
      const next = r.value;
      setSession(next);
      setHint(null);
      setLastRoll((p) => ({ dieId, direction, seq: (p?.seq ?? 0) + 1 }));
      const st = current(next);
      const group = pickAutoMerge(
        st,
        findPlantCandidates(st, puzzle, rules),
        dieId
      );
      if (group) {
        setSelected(null);
        setPending({ dieIds: group.dieIds, target: group.target });
      } else {
        setPending(null);
      }
    },
    [session, puzzle, rules]
  );

  const tapDie = useCallback(
    (dieId: string) => {
      if (state.status !== 'ACTIVE') return;
      setHint(null);
      if (pending) {
        if (pending.dieIds.includes(dieId)) {
          // the player wants to keep rolling this group: hold the merge
          setPending(null);
          setSelected(dieId);
          return;
        }
        mergeNow();
      }
      setSelected((s) => (s === dieId ? null : dieId));
    },
    [state.status, pending, mergeNow]
  );

  const reset = () => {
    setSelected(null);
    setPending(null);
    setLastRoll(null);
    setHint(null);
  };

  const doUndo = useCallback(() => {
    setSession((s) => undo(s));
    reset();
  }, []);

  const doRestart = useCallback(() => {
    setSession((s) => restart(s));
    reset();
  }, []);

  const askHint = useCallback(() => {
    if (state.status !== 'ACTIVE') return;
    // tapping the bulb during a merge glow merges first, then hints from there
    const base = pending
      ? plantAndMaybeFinish(session, pending.dieIds, pending.target)
      : session;
    if (pending) {
      setSession(base);
      setPending(null);
    }
    const st = current(base);
    if (st.status !== 'ACTIVE') return;
    setThinking(true);
    setSelected(null);
    void requestHint(st, puzzle, rules).then((h) => {
      setThinking(false);
      if (latest.current !== st) return; // board changed while thinking
      if (h.kind === 'plant') {
        // the best move is a group already on the board: merge it
        const c = findPlantCandidates(st, puzzle, rules).find(
          (k) => k.dieIds.join() === [...h.dieIds].sort().join()
        );
        if (c) setPending({ dieIds: c.dieIds, target: c.target });
        return;
      }
      setHint(h);
      if (h.kind === 'roll') setSelected(h.dieId);
      else setBump((b) => b + 1);
    });
  }, [state.status, session, pending, puzzle, rules]);

  return {
    puzzle,
    session,
    state,
    rules,
    objectives,
    score,
    remaining,
    previews,
    selected,
    setSelected,
    pending,
    hint,
    thinking,
    bump,
    lastRoll,
    canUndo: canUndo(session),
    tapDie,
    roll,
    undo: doUndo,
    restart: doRestart,
    askHint,
  };
};

export type Game = ReturnType<typeof useGame>;
