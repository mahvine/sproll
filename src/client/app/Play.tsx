import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FEATURE_NAMES, legalRolls } from '../../shared/engine/index';
import { requestHint } from './hintClient';
import type { BestResult } from '../../shared/api';
import type {
  Action,
  Direction,
  FeatureType,
  Puzzle,
} from '../../shared/engine/types';
import { Board, type Slot } from './Board';
import { HowToPlay, type Ground } from './HowToPlay';
import { Celebration, FlyingChecks } from './Effects';
import { measureFlight, usePops, type Flight } from './effectsUtil';
import { DiePips, GardenIcon } from './art';
import { featureSeed } from './seed';
import { Results } from './Results';
import { sproutCell } from '../../shared/engine/share';
import { useGame } from './useGame';
import type { Challenge } from './resultAction';
import { SoundButton } from './SoundButton';
import { sfx } from './sound';

const TIER_ICONS = { 1: '🌱', 2: '🌿', 3: '🌳', 4: '🌸' } as const;
const TIER_NAMES = { 1: 'easy', 2: 'medium', 3: 'hard', 4: 'hardest' } as const;

const KEY_DIR: Record<string, Direction> = {
  ArrowUp: 'N',
  ArrowDown: 'S',
  ArrowLeft: 'W',
  ArrowRight: 'E',
};

type Props = {
  puzzle: Puzzle;
  initialActions: Action[] | null;
  /** Verified solution; the 💡 hint follows it while the player is on its path. */
  guide?: Action[] | null;
  /** Already-verified result being shown again; skips resubmission. */
  prior?: { best: BestResult; rank: number | null } | null;
  /** Comment already posted for this puzzle (score shown in it). */
  shared?: { score: number; url: string | null; words?: string } | null;
  prev?: { label: string; url: string } | null;
  /** Emoji already growing on this player's leftover dice. */
  leftoverEmoji?: string | null;
  /** Special ground this player has already been shown how-to-play for. */
  seenGround?: readonly string[];
  /** Remember that how-to-play was shown for these kinds (server + app state). */
  onSeenGround?: (kinds: string[]) => void;
  /** Cell number for the sprout when no dice are left over (day of month / level). */
  sproutN?: number;
  username?: string | null;
  subscribed?: boolean;
  /** Opened from a friend's challenge link for this puzzle. */
  challenge?: Challenge | null;
  label: string;
  ranked: { dailyId: string; title: string; canRank: boolean } | null;
  onActions?: (actions: readonly Action[], finished: boolean) => void;
  onNext: () => void;
  /** Show the wordless guide hand until the first roll. */
  firstRun?: boolean;
  onFirstMove?: () => void;
  reducedMotion: boolean;
  onToggleMotion: () => void;
};

const GROUND_KINDS = ['ice', 'mud', 'fire'] as const;
const groundSeen = (kind: (typeof GROUND_KINDS)[number]): boolean => {
  try {
    return localStorage.getItem(`sproll:seen-${kind}`) === '1';
  } catch {
    return false;
  }
};

/** How long the 💡 takes to refill after each hint. */
const HINT_COOLDOWN_MS = 7000;

export const Play = (props: Props) => {
  const { puzzle, ranked } = props;
  const game = useGame(puzzle, props.initialActions, props.guide ?? null);
  const { state, objectives, remaining } = game;
  const [confirmRestart, setConfirmRestart] = useState(false);

  // 💡 cooldown: after a hint, the bulb refills over HINT_COOLDOWN_MS
  const [hintCooling, setHintCooling] = useState(false);
  const [hintUses, setHintUses] = useState(0);
  const hintTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hintTimer.current), []);
  const askHint = game.askHint;
  const takeHint = useCallback(() => {
    if (hintCooling) return;
    askHint();
    setHintUses((n) => n + 1);
    setHintCooling(true);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(
      () => setHintCooling(false),
      HINT_COOLDOWN_MS
    );
  }, [hintCooling, askHint]);

  // First-run guide: a hand taps a good die (the ghosts then speak for themselves).
  // First visit: the how-to-play card opens by itself; the guide hand follows once it is closed.
  // special ground (ice, mud, fire): the first time a player meets a kind,
  // the how-to-play card (with a line for it) opens by itself
  const ground: Ground = {
    ice: (puzzle.iceCells?.length ?? 0) > 0,
    mud: (puzzle.mudCells?.length ?? 0) > 0,
    fire: (puzzle.fireCells?.length ?? 0) > 0,
  };
  // seen = remembered on the server for this player (or, logged out, this browser)
  const alreadyShown = (k: (typeof GROUND_KINDS)[number]) =>
    (props.seenGround?.includes(k) ?? false) || groundSeen(k);
  const newGround = GROUND_KINDS.filter((k) => ground[k] && !alreadyShown(k));
  const [showHelp, setShowHelp] = useState(
    () =>
      (Boolean(props.firstRun) && props.initialActions === null) ||
      newGround.length > 0
  );
  const markGroundSeen = () => {
    const kinds = GROUND_KINDS.filter((k) => ground[k]);
    if (kinds.length === 0) return;
    try {
      for (const k of kinds) localStorage.setItem(`sproll:seen-${k}`, '1');
    } catch {
      /* storage may be unavailable */
    }
    props.onSeenGround?.(kinds);
  };
  const guiding =
    !showHelp &&
    Boolean(props.firstRun) &&
    game.session.actions.length === 0 &&
    state.status === 'ACTIVE';
  const [suggested, setSuggested] = useState<{
    dieId: string;
    direction: Direction;
  } | null>(null);
  const solution = props.guide ?? null;
  useEffect(() => {
    if (!guiding || suggested) return;
    let live = true;
    void requestHint(game.state, puzzle, game.rules, solution).then((h) => {
      if (live && h.kind === 'roll')
        setSuggested({ dieId: h.dieId, direction: h.direction });
    });
    return () => {
      live = false;
    };
  }, [guiding, suggested, game.state, puzzle, game.rules, solution]);
  const guide = (() => {
    if (!guiding || game.pending.length > 0) return null;
    if (game.selected) return null;
    const die =
      state.dice.find((d) => d.id === suggested?.dieId) ??
      state.dice.find((d) => legalRolls(state, puzzle, d.id).length > 0);
    return die ? { x: die.x, y: die.y } : null;
  })();

  const onFirstMove = props.onFirstMove;
  const firstMoveSent = useRef(false);
  useEffect(() => {
    if (
      props.firstRun &&
      !firstMoveSent.current &&
      game.session.actions.length > 0
    ) {
      firstMoveSent.current = true;
      onFirstMove?.();
    }
  }, [props.firstRun, game.session.actions.length, onFirstMove]);

  const onActions = props.onActions;
  const lastLen = useRef(game.session.actions.length);
  useEffect(() => {
    if (game.session.actions.length !== lastLen.current) {
      lastLen.current = game.session.actions.length;
      onActions?.(game.session.actions, state.status === 'FINISHED');
    }
  }, [game.session.actions, state.status, onActions]);

  // Keyboard: arrows roll the selected die, Escape deselects, Z undoes, H hints.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (state.status !== 'ACTIVE') return;
      const dir = KEY_DIR[e.key];
      if (dir && game.selected) {
        e.preventDefault();
        game.roll(game.selected, dir);
      } else if (e.key === 'Escape') game.setSelected(null);
      else if ((e.key === 'z' || e.key === 'u') && game.canUndo) game.undo();
      else if (e.key === 'h') takeHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, state.status, takeHint]);

  // ---- effects: ✓ flies from a new goal garden to its chip; finish → celebration → results card ----
  const motion = !props.reducedMotion;
  const goalTypes = useMemo(
    () => new Set(puzzle.objectives.map((o) => o.type)),
    [puzzle]
  );
  const [flights, setFlights] = useState<Flight[]>([]);
  const [inFlight, setInFlight] = useState<
    Partial<Record<FeatureType, number>>
  >({});
  const { pops, pop } = usePops();
  const seen = useRef(new Set(state.features.map((f) => f.id)));
  const bumpFlight = useCallback(
    (t: FeatureType, d: number) =>
      setInFlight((m) => ({ ...m, [t]: Math.max(0, (m[t] ?? 0) + d) })),
    []
  );
  useEffect(() => {
    const prevCount = seen.current.size;
    const added = state.features.filter((f) => !seen.current.has(f.id));
    seen.current = new Set(state.features.map((f) => f.id));
    if (state.features.length < prevCount) {
      // undo/restart: drop anything still flying
      setFlights([]);
      setInFlight({});
      return;
    }
    const goalAdds = motion ? added.filter((f) => goalTypes.has(f.type)) : [];
    if (goalAdds.length === 0) return;
    for (const f of goalAdds) bumpFlight(f.type, 1);
    // wait for the sprout to pop up, then launch from where it grew
    window.setTimeout(() => {
      const launched: Flight[] = [];
      for (const f of goalAdds) {
        const fl = measureFlight(f.id, f.type);
        if (fl) launched.push(fl);
        else bumpFlight(f.type, -1);
      }
      setFlights((cur) => [...cur, ...launched]);
    }, 420);
  }, [state.features, motion, goalTypes, bumpFlight]);
  const land = useCallback(
    (f: Flight) => {
      setFlights((cur) => cur.filter((x) => x.key !== f.key));
      bumpFlight(f.type, -1);
      pop(f.type);
      sfx('goal');
    },
    [bumpFlight, pop]
  );

  // a garden restored already finished (returning player) skips the celebration
  const [startedFinished] = useState(() => state.status === 'FINISHED');
  const finishedHere = state.status === 'FINISHED' && !startedFinished;
  const [celebrating, setCelebrating] = useState(false);
  useEffect(() => {
    if (!finishedHere) return;
    const t = window.setTimeout(() => {
      sfx('finish');
      if (motion) setCelebrating(true);
    }, 1000);
    return () => window.clearTimeout(t);
  }, [finishedHere, motion]);
  const endCelebration = useCallback(() => setCelebrating(false), []);
  // leftover dice: the emoji growing there (saved, or previewed while choosing)
  // results card open: the board hangs, framed, in the card's middle
  const [frame, setFrame] = useState<{ slot: Slot; plaque: string } | null>(
    null
  );
  const [dieEmoji, setDieEmoji] = useState<string | null>(
    props.leftoverEmoji ?? null
  );
  const cardDelay = !finishedHere ? null : motion ? 2400 : 300;

  // chips lag behind until the flying ✓ lands
  const shownPlanted = (o: { type: FeatureType; planted: number }) =>
    Math.max(0, o.planted - (inFlight[o.type] ?? 0));
  const shownMet = (o: {
    type: FeatureType;
    planted: number;
    required: number;
  }) => shownPlanted(o) >= o.required;

  // a goal chip shows the variant you actually grew (first garden of that type), else the default
  const chipSeed = (t: FeatureType): number => {
    const f = state.features.find((x) => x.type === t);
    return f ? featureSeed(f.id, 0) : 0.1;
  };

  const outOfRolls =
    remaining <= 0 && !objectives.allMet && game.pending.length === 0;

  return (
    <div className={`play ${state.status === 'FINISHED' ? 'finished' : ''}`}>
      <header className="top">
        <div className="brand">
          <span className="wordmark">SPROLL</span>
          <span className="daily">
            {props.label}
            {puzzle.difficulty && (
              <span
                className="tier"
                aria-label={`Difficulty ${TIER_NAMES[puzzle.difficulty]}`}
              >
                {' '}
                {TIER_ICONS[puzzle.difficulty]}
              </span>
            )}
          </span>
        </div>
        <button className="help-btn" onClick={() => setShowHelp(true)}>
          How to play?
        </button>
        <SoundButton />
        <button
          className="icon-btn"
          onClick={props.onToggleMotion}
          aria-label={props.reducedMotion ? 'Enable motion' : 'Reduce motion'}
        >
          {props.reducedMotion ? '◌' : '≋'}
        </button>
      </header>

      <section className="hud" aria-live="polite">
        <div className="goals" aria-label="Goals">
          {objectives.items.map((o) => (
            <div
              key={`${o.type}-${pops[o.type] ?? 0}`}
              data-goal-type={o.type}
              className={`goal ${shownMet(o) ? 'met' : ''} ${pops[o.type] ? 'pop' : ''}`}
              aria-label={`${FEATURE_NAMES[o.type]}: ${o.planted} of ${o.required}`}
            >
              <span className="goal-icon" aria-hidden="true">
                <GardenIcon type={o.type} seed={chipSeed(o.type)} />
              </span>
              <span className="goal-die" aria-hidden="true">
                <DiePips face={o.type} />
              </span>
              {o.required > 1 && (
                <span className="goal-count">
                  {Math.min(shownPlanted(o), o.required)}/{o.required}
                </span>
              )}
              {shownMet(o) && (
                <span className="goal-check" aria-hidden="true">
                  ✓
                </span>
              )}
            </div>
          ))}
        </div>
        <div className="counters">
          <span
            className={`counter ${outOfRolls ? 'empty' : ''}`}
            aria-label={`${remaining} rolls left`}
          >
            <span aria-hidden="true">🎲</span>
            <span className="num n2">{remaining}</span>
          </span>
        </div>
      </section>

      <Board
        game={game}
        guide={guide}
        celebrate={celebrating}
        dieEmoji={state.status === 'FINISHED' ? dieEmoji : null}
        sprout={
          state.status === 'FINISHED' && dieEmoji && state.dice.length === 0
            ? sproutCell(state, puzzle, props.sproutN ?? 1)
            : null
        }
        frame={state.status === 'FINISHED' ? frame : null}
      />

      {state.status === 'FINISHED' ? (
        <Results
          cardDelay={cardDelay}
          game={game}
          ranked={ranked}
          prior={props.prior ?? null}
          shared={props.shared ?? null}
          prev={props.prev ?? null}
          username={props.username ?? null}
          subscribed={props.subscribed ?? false}
          challenge={props.challenge ?? null}
          dieEmoji={dieEmoji}
          sproutN={props.sproutN ?? 1}
          onFrame={setFrame}
          onDieEmoji={setDieEmoji}
          onReplay={props.onNext}
        />
      ) : (
        <nav className="controls" aria-label="Actions">
          <button
            // 💡 says: you've drifted off every sure way to finish, undo back
            className={`btn round ${game.hint?.kind === 'undo' ? 'hint-undo' : ''}`}
            onClick={game.undo}
            disabled={!game.canUndo}
            aria-label="Undo"
          >
            ↶
          </button>
          <button
            className={`btn round bulb ${game.thinking ? 'thinking' : ''} ${hintCooling ? 'cooling' : ''}`}
            onClick={takeHint}
            disabled={
              state.status !== 'ACTIVE' ||
              outOfRolls ||
              game.thinking ||
              hintCooling
            }
            aria-label={hintCooling ? 'Hint recharging' : 'Hint'}
          >
            {/* after each hint the bulb fills with light again over 7 s */}
            {hintCooling && (
              <span
                key={hintUses}
                className="bulb-fill"
                style={{ animationDuration: `${HINT_COOLDOWN_MS}ms` }}
                aria-hidden="true"
              />
            )}
            <span className="bulb-icon">💡</span>
          </button>
          <button
            className={`btn round ${outOfRolls ? 'primary' : ''}`}
            onClick={() => setConfirmRestart(true)}
            disabled={game.session.actions.length === 0}
            aria-label="Restart"
          >
            ⟲
          </button>
        </nav>
      )}

      <FlyingChecks flights={flights} onLand={land} />
      {celebrating && <Celebration onDone={endCelebration} />}
      {showHelp && (
        <HowToPlay
          onClose={() => {
            setShowHelp(false);
            markGroundSeen();
          }}
          ground={ground}
        />
      )}

      {confirmRestart && (
        <div className="sheet small" role="alertdialog" aria-label="Restart?">
          <div className="row">
            <button
              className="btn round"
              onClick={() => setConfirmRestart(false)}
              aria-label="Cancel"
            >
              ✕
            </button>
            <button
              className="btn round primary"
              onClick={() => {
                game.restart();
                setConfirmRestart(false);
              }}
              aria-label="Restart"
            >
              ⟲
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
