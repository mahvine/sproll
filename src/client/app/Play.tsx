import { useEffect, useRef, useState } from 'react';
import { FEATURE_NAMES, legalRolls } from '../../shared/engine/index';
import { requestHint } from './hintClient';
import type { BestResult } from '../../shared/api';
import type { Action, Direction, Puzzle } from '../../shared/engine/types';
import { Board } from './Board';
import { HowToPlay } from './HowToPlay';
import { HarmonyButton } from './HarmonyLegend';
import { DiePips, FeatureArt, WaterTile } from './art';
import { Results } from './Results';
import { useGame } from './useGame';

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
  /** Already-verified result being shown again; skips resubmission. */
  prior?: { best: BestResult; rank: number | null } | null;
  label: string;
  ranked: { dailyId: string; dailyNumber: number; canRank: boolean } | null;
  onActions?: (actions: readonly Action[], finished: boolean) => void;
  onNext: () => void;
  /** Show the wordless guide hand until the first roll. */
  firstRun?: boolean;
  onFirstMove?: () => void;
  reducedMotion: boolean;
  onToggleMotion: () => void;
};

const ObjectiveIcon = ({ type }: { type: 2 | 3 | 4 | 5 | 6 }) =>
  type === 4 ? (
    <WaterTile n={false} s={false} e={false} w={false} seed={0.3} />
  ) : (
    <FeatureArt type={type} seed={0.3} />
  );

export const Play = (props: Props) => {
  const { puzzle, ranked } = props;
  const game = useGame(puzzle, props.initialActions);
  const { state, objectives, score, remaining } = game;
  const [confirmRestart, setConfirmRestart] = useState(false);

  // First-run guide: a hand taps a good die, then the ghost to roll it into.
  // First visit: the how-to-play card opens by itself; the guide hand follows once it is closed.
  const [showHelp, setShowHelp] = useState(
    () => Boolean(props.firstRun) && props.initialActions === null
  );
  const guiding =
    !showHelp &&
    Boolean(props.firstRun) &&
    game.session.actions.length === 0 &&
    state.status === 'ACTIVE';
  const [suggested, setSuggested] = useState<{
    dieId: string;
    direction: Direction;
  } | null>(null);
  useEffect(() => {
    if (!guiding || suggested) return;
    let live = true;
    void requestHint(game.state, puzzle, game.rules).then((h) => {
      if (live && h.kind === 'roll')
        setSuggested({ dieId: h.dieId, direction: h.direction });
    });
    return () => {
      live = false;
    };
  }, [guiding, suggested, game.state, puzzle, game.rules]);
  const guide = (() => {
    if (!guiding || game.pending.length > 0) return null;
    if (game.selected) {
      const ghost =
        game.previews.find(
          (g) =>
            game.selected === suggested?.dieId &&
            g.direction === suggested.direction
        ) ?? game.previews[0];
      return ghost ? { x: ghost.x, y: ghost.y } : null;
    }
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
      else if (e.key === 'h') game.askHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, state.status]);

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
        <button
          className="icon-btn"
          onClick={() => setShowHelp(true)}
          aria-label="How to play"
        >
          ?
        </button>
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
              key={o.type}
              className={`goal ${o.met ? 'met' : ''}`}
              aria-label={`${FEATURE_NAMES[o.type]}: ${o.planted} of ${o.required}`}
            >
              <span className="goal-icon" aria-hidden="true">
                <ObjectiveIcon type={o.type} />
              </span>
              <span className="goal-die" aria-hidden="true">
                <DiePips face={o.type} />
              </span>
              {o.required > 1 && (
                <span className="goal-count">
                  {Math.min(o.planted, o.required)}/{o.required}
                </span>
              )}
              {o.met && (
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
            {remaining}
          </span>
          <HarmonyButton score={score} rules={game.rules} className="counter" />
          <span className="counter" aria-label={`Score ${score.total}`}>
            <span aria-hidden="true">★</span>
            {score.total}
          </span>
        </div>
      </section>

      <Board game={game} guide={guide} />

      {state.status === 'FINISHED' ? (
        <Results
          game={game}
          ranked={ranked}
          prior={props.prior ?? null}
          onReplay={props.onNext}
        />
      ) : (
        <nav className="controls" aria-label="Actions">
          <button
            className="btn round"
            onClick={game.undo}
            disabled={!game.canUndo}
            aria-label="Undo"
          >
            ↶
          </button>
          <button
            className={`btn round bulb ${game.thinking ? 'thinking' : ''} ${outOfRolls ? '' : ''}`}
            onClick={game.askHint}
            disabled={state.status !== 'ACTIVE' || outOfRolls || game.thinking}
            aria-label="Hint"
          >
            💡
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

      {showHelp && <HowToPlay onClose={() => setShowHelp(false)} />}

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
