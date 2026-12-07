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
  type Action,
  type Direction,
  type Orientation,
  type Puzzle,
  type Session,
  OPPOSITE,
} from '../../shared/engine/index';
import { mergesAfterRoll, undoTurn, type MergeGroup } from './autoMerge';
import { guidePlantsHere, shouldUndoToPath, type Hint } from './hint';
import { requestHint } from './hintClient';
import { sfx } from './sound';
import { showToast } from '@devvit/web/client';

export type LastRoll = {
  dieId: string;
  direction: Direction;
  seq: number;
  /** Orientation before the roll, so the old face can tip over while the new one rolls up. */
  from: Orientation;
  /** Cells travelled: 1 for a plain roll, more when it slid on ice. */
  cells: number;
  /** The die rolled onto fire and burned up here (it is gone from the board). */
  burnedAt?: { x: number; y: number };
} | null;

/** Extra time per cell a die glides across ice after its tumble. */
export const SLIDE_MS_PER_CELL = 110;
/** How long a roll that travels `cells` cells takes to settle. */
export const rollDuration = (cells: number) =>
  ROLL_MS + Math.max(0, cells - 1) * SLIDE_MS_PER_CELL;

/** One roll's animation length; taps on a die mid-roll are ignored. */
export const ROLL_MS = 340;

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

/** Plant groups in order, then finish automatically once every goal is met. */
const plantAllAndMaybeFinish = (
  s: Session,
  groups: readonly MergeGroup[]
): Session => {
  const planted = chain(
    s,
    groups.map((g) => ({
      type: 'PLANT',
      dieIds: [...g.dieIds].sort(),
      target: g.target,
    }))
  );
  if (planted === s) return s;
  return deriveObjectives(current(planted), planted.puzzle).allMet
    ? chain(planted, [{ type: 'FINISH' }])
    : planted;
};

export const useGame = (
  puzzle: Puzzle,
  initialActions: readonly Action[] | null,
  guide: readonly Action[] | null = null
) => {
  const [session, setSession] = useState<Session>(() =>
    sessionFrom(puzzle, initialActions)
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [lastRoll, setLastRoll] = useState<LastRoll>(null);
  // 💡 hints used this run (−10 points each). Undo doesn't give them back;
  // the count survives a reload of a run in progress, and resets on restart.
  const hintKey = `sproll:hints:${puzzle.id}`;
  const [hintsUsed, setHintsUsed] = useState(() => {
    if (!initialActions?.length) return 0;
    try {
      return Number(localStorage.getItem(hintKey) ?? 0) || 0;
    } catch {
      return 0;
    }
  });
  // a run that starts fresh starts with no hints (clear any stale count)
  const freshRun = !initialActions?.length;
  useEffect(() => {
    if (!freshRun) return;
    try {
      localStorage.setItem(hintKey, '0');
    } catch {
      /* storage may be unavailable */
    }
  }, [freshRun, hintKey]);
  const saveHints = useCallback(
    (n: number) => {
      setHintsUsed(n);
      try {
        localStorage.setItem(hintKey, String(n));
      } catch {
        /* storage may be unavailable */
      }
    },
    [hintKey]
  );
  const rollingUntil = useRef(0);
  /** Groups waiting to merge; empty when none or when the player held them. */
  const [pending, setPending] = useState<MergeGroup[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [thinking, setThinking] = useState(false);
  const [bump, setBump] = useState(0);
  // a move is animating: the garden's idle loops pause so it gets every frame
  const [moving, setMoving] = useState(false);
  const movingTimer = useRef<number | undefined>(undefined);
  const markMoving = useCallback(() => {
    setMoving(true);
    window.clearTimeout(movingTimer.current);
    movingTimer.current = window.setTimeout(() => setMoving(false), 900);
  }, []);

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
    if (pending.length === 0) return;
    setSession((s) => plantAllAndMaybeFinish(s, pending));
    setPending([]);
    sfx('merge');
  }, [pending]);

  // Pending group merges by itself after a short pause.
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (pending.length === 0) return;
    timer.current = window.setTimeout(mergeNow, MERGE_DELAY_MS);
    return () => window.clearTimeout(timer.current);
  }, [pending, mergeNow]);

  const roll = useCallback(
    (dieId: string, direction: Direction) => {
      // one roll at a time: a quick double tap can't fire two moves
      const now = performance.now();
      if (now < rollingUntil.current) return;
      const fromDie = current(session).dice.find((d) => d.id === dieId);
      const r = dispatch(session, { type: 'ROLL', dieId, direction });
      if (!r.ok) {
        setBump((b) => b + 1);
        sfx('bump');
        return;
      }
      const next = r.value;
      // ice: the die may glide several cells after its tumble; fire: it's gone
      const toDie = current(next).dice.find((d) => d.id === dieId);
      const burnedAt = toDie ? undefined : current(next).burned?.at(-1);
      const end = toDie ?? burnedAt;
      const cells =
        fromDie && end
          ? Math.abs(end.x - fromDie.x) + Math.abs(end.y - fromDie.y)
          : 1;
      const took = rollDuration(cells);
      rollingUntil.current = now + took * 0.85;
      markMoving();
      sfx('roll'); // soft tumble now, wooden clack on landing
      if (cells > 1) window.setTimeout(() => sfx('slide'), ROLL_MS - 80);
      const stuck =
        toDie !== undefined &&
        (puzzle.mudCells?.some((c) => c.x === toDie.x && c.y === toDie.y) ??
          false);
      window.setTimeout(
        () => sfx(burnedAt ? 'burn' : stuck ? 'stick' : 'land'),
        took - 50
      );
      setSession(next);
      setHint(null);
      if (fromDie)
        setLastRoll((p) => ({
          dieId,
          direction,
          seq: (p?.seq ?? 0) + 1,
          from: fromDie.orientation,
          cells,
          ...(burnedAt ? { burnedAt } : {}),
        }));
      // a cluster that just became exactly N dice showing N merges on its own
      const after = current(next);
      const onPath = guide
        ? guidePlantsHere(after, puzzle, rules, guide)
        : null;
      // on the solution path, only merge what the solution merges here
      const groups = mergesAfterRoll(current(session), after, dieId).filter(
        (g) => !onPath || onPath.has(g.dieIds.join('+'))
      );
      if (groups.length > 0) setSelected(null);
      setPending(groups);
    },
    [session, guide, puzzle, rules, markMoving]
  );

  const tapDie = useCallback(
    (dieId: string) => {
      if (state.status !== 'ACTIVE') return;
      setHint(null);
      if (pending.length > 0) {
        if (pending.some((g) => g.dieIds.includes(dieId))) {
          // the player wants to keep rolling this group: hold the merge
          setPending([]);
          setSelected(dieId);
          return;
        }
        mergeNow();
      }
      if (selected !== dieId) sfx('select');
      setSelected(selected === dieId ? null : dieId);
    },
    [state.status, pending, mergeNow, selected]
  );

  const reset = () => {
    setSelected(null);
    setPending([]);
    setLastRoll(null);
    setHint(null);
  };

  const doUndo = useCallback(() => {
    if (!canUndo(session)) return;
    // an automatic merge is undone together with the roll that caused it
    const back = undoTurn(session);
    setSession(back);
    reset();
    // 💡 pointed at undo: keep pointing until the board is back on the path
    if (
      hint?.kind === 'undo' &&
      guide !== null &&
      guidePlantsHere(current(back), puzzle, rules, guide) === null
    )
      setHint(hint);
    // undoing a roll plays the roll backwards: the die tumbles home
    const k = back.actions.length;
    const undone = session.actions[k];
    const rolled = session.states[k + 1]?.dice.find(
      (d) => undone?.type === 'ROLL' && d.id === undone.dieId
    );
    if (undone?.type === 'ROLL' && rolled) {
      const home = current(back).dice.find((d) => d.id === undone.dieId);
      const cells = home
        ? Math.abs(home.x - rolled.x) + Math.abs(home.y - rolled.y)
        : 1;
      const took = rollDuration(cells);
      rollingUntil.current = performance.now() + took * 0.85;
      markMoving();
      sfx('roll');
      if (cells > 1) window.setTimeout(() => sfx('slide'), ROLL_MS - 80);
      window.setTimeout(() => sfx('land'), took - 50);
      setLastRoll((p) => ({
        dieId: undone.dieId,
        direction: OPPOSITE[undone.direction],
        seq: (p?.seq ?? 0) + 1,
        from: rolled.orientation,
        cells,
      }));
    }
  }, [session, markMoving, hint, guide, puzzle, rules]);

  const doRestart = useCallback(() => {
    setSession((s) => restart(s));
    reset();
    saveHints(0); // a fresh run starts clean
  }, [saveHints]);

  const askHint = useCallback(() => {
    if (state.status !== 'ACTIVE') return;
    // tapping the bulb during a merge glow merges first, then hints from there
    const base =
      pending.length > 0 ? plantAllAndMaybeFinish(session, pending) : session;
    if (pending.length > 0) {
      setSession(base);
      setPending([]);
    }
    const st = current(base);
    if (st.status !== 'ACTIVE') return;
    setThinking(true);
    setSelected(null);
    void requestHint(st, puzzle, rules, guide).then((found) => {
      setThinking(false);
      if (latest.current !== st) return; // board changed while thinking
      // drifted off the verified solution: point at ↶ first (see hint.ts)
      const h: Hint = shouldUndoToPath(
        st,
        base.states.slice(0, -1),
        puzzle,
        rules,
        guide
      )
        ? { kind: 'undo' }
        : found;
      // a hint that gives away a move counts (pointing back at ↶ doesn't)
      if (h.kind === 'roll' || h.kind === 'plant') saveHints(hintsUsed + 1);
      if (h.kind === 'plant') {
        // the best move is a group already on the board: merge it
        const c = findPlantCandidates(st, puzzle, rules).find(
          (k) => k.dieIds.join() === [...h.dieIds].sort().join()
        );
        if (c) setPending([{ dieIds: c.dieIds, target: c.target }]);
        return;
      }
      setHint(h);
      if (h.kind === 'roll' || h.kind === 'undo') sfx('hint');
      // say why the bulb points at ↶ (it isn't lost, it's leading back)
      if (h.kind === 'undo') {
        try {
          showToast('💡 Off track: undo back to a winning path');
        } catch {
          /* outside Reddit (local dev) there's no toast */
        }
      }
      if (h.kind === 'roll') setSelected(h.dieId);
      else if (h.kind === 'none') setBump((b) => b + 1);
    });
  }, [
    state.status,
    session,
    pending,
    puzzle,
    rules,
    guide,
    hintsUsed,
    saveHints,
  ]);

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
    /** True briefly during a roll, undo or merge: idle animations pause. */
    moving: moving || pending.length > 0,
    lastRoll,
    canUndo: canUndo(session),
    tapDie,
    roll,
    undo: doUndo,
    restart: doRestart,
    /** 💡 hints that gave away a move this run (−10 points each). */
    hintsUsed,
    askHint,
  };
};

export type Game = ReturnType<typeof useGame>;
