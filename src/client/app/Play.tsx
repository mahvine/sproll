import { useEffect, useRef, useState } from 'react';
import { FEATURE_NAMES, baseScore } from '../../shared/engine/index';
import type { Action, Direction, Puzzle } from '../../shared/engine/types';
import { Board } from './Board';
import { DiePips, FeatureArt, WaterTile } from './art';
import { Results } from './Results';
import { TUTORIAL_TIPS } from './tutorial';
import { useGame } from './useGame';

const KEY_DIR: Record<string, Direction> = { ArrowUp: 'N', ArrowDown: 'S', ArrowLeft: 'W', ArrowRight: 'E' };

type Props = {
  puzzle: Puzzle;
  initialActions: Action[] | null;
  label: string;
  ranked: { dailyId: string; dailyNumber: number; canRank: boolean } | null;
  onActions?: (actions: readonly Action[], finished: boolean) => void;
  onNext: () => void;
  onMenu?: () => void;
  footer?: string | undefined;
  reducedMotion: boolean;
  onToggleMotion: () => void;
};

const ObjectiveIcon = ({ type }: { type: 2 | 3 | 4 | 5 | 6 }) =>
  type === 4 ? <WaterTile n={false} s={false} e={false} w={false} seed={0.3} /> : <FeatureArt type={type} seed={0.3} />;

export const Play = (props: Props) => {
  const { puzzle, ranked } = props;
  const game = useGame(puzzle, props.initialActions);
  const { state, objectives, score, remaining, candidates, mode } = game;
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);
  const tips = TUTORIAL_TIPS[puzzle.id];

  const onActions = props.onActions;
  const lastLen = useRef(game.session.actions.length);
  useEffect(() => {
    if (game.session.actions.length !== lastLen.current) {
      lastLen.current = game.session.actions.length;
      onActions?.(game.session.actions, state.status === 'FINISHED');
    }
  }, [game.session.actions, state.status, onActions]);

  // Keyboard: arrows roll selected die, Enter contextual action, Escape deselect.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (state.status !== 'ACTIVE') return;
      const dir = KEY_DIR[e.key];
      if (dir && game.selected && mode === 'move') {
        e.preventDefault();
        game.roll(game.selected, dir);
      } else if (e.key === 'Escape') {
        if (mode === 'plant') game.cancelPlant();
        else game.setSelected(null);
      } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        if (mode === 'plant') game.confirmPlant();
        else if (candidates.length > 0) game.enterPlant();
        else if (objectives.allMet) game.finish();
      } else if ((e.key === 'z' || e.key === 'u') && game.canUndo) game.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, mode, state.status, candidates.length, objectives.allMet]);

  const stuck = remaining <= 0 && !objectives.allMet && candidates.length === 0;
  const plantLabel = game.plantTarget ? `Plant ${FEATURE_NAMES[game.plantTarget]} (+${baseScore(game.rules, game.plantTarget)})` : 'Plant';

  return (
    <div className="play">
      <header className="top">
        <div className="brand">
          <span className="wordmark">SPROLL</span>
          <span className="daily">{props.label}</span>
        </div>
        <button className="icon-btn" onClick={props.onToggleMotion} aria-label={props.reducedMotion ? 'Enable motion' : 'Reduce motion'} title="Motion">
          {props.reducedMotion ? '◌' : '≋'}
        </button>
      </header>

      <section className="goals" aria-label="Objectives">
        {objectives.items.map((o) => (
          <div key={o.type} className={`goal ${o.met ? 'met' : ''}`} aria-label={`${FEATURE_NAMES[o.type]}: ${o.planted} of ${o.required}${o.met ? ', done' : ''}`}>
            <span className="goal-icon" aria-hidden="true">
              <ObjectiveIcon type={o.type} />
            </span>
            <span className="goal-die" aria-hidden="true">
              <DiePips face={o.type} />
            </span>
            <span className="goal-count">
              {Math.min(o.planted, o.required)}/{o.required}
            </span>
          </div>
        ))}
      </section>

      <section className="stats" aria-live="polite">
        <div>
          <span className="stat-num">{remaining}</span>
          <span className="stat-label">rolls left</span>
        </div>
        <div>
          <span className="stat-num">{score.total}</span>
          <span className="stat-label">{score.final ? 'final score' : 'projected'}</span>
        </div>
        <div className="mini">
          🌿{score.base} · ♥{score.harmony + score.biodiversity} · ⏱{score.efficiency}
        </div>
      </section>

      {tips && (
        <button className="tip" onClick={() => setTipIdx((i) => (i + 1) % tips.length)} aria-label={`Tip: ${tips[tipIdx]}. Tap for next tip.`}>
          {tips[tipIdx]}
        </button>
      )}

      <Board game={game} />

      <div className="status" role="status">
        {game.message ??
          (mode === 'plant'
            ? game.plantCheck.ok
              ? 'Ready to plant. Planting is free.'
              : game.plantCheck.message
            : stuck
              ? 'Out of rolls — undo or restart.'
              : objectives.allMet
                ? 'Goals met! Finish now, or keep growing for more points.'
                : game.selected
                  ? 'Tap a ghost die to roll there.'
                  : 'Tap a die to roll it.')}
      </div>

      <nav className="controls" aria-label="Actions">
        {mode === 'plant' ? (
          <>
            <button className="btn" onClick={game.cancelPlant}>
              Cancel
            </button>
            <button className="btn primary grow" onClick={game.confirmPlant} disabled={!game.plantCheck.ok}>
              {plantLabel}
            </button>
          </>
        ) : (
          <>
            <button className="btn" onClick={game.undo} disabled={!game.canUndo} aria-label="Undo">
              ↶ Undo
            </button>
            <button
              className="btn"
              onClick={() => (game.session.actions.length > 0 ? setConfirmRestart(true) : undefined)}
              disabled={game.session.actions.length === 0}
              aria-label="Restart"
              title="Restart"
            >
              ⟲
            </button>
            <button className={`btn grow ${candidates.length > 0 ? 'primary pulse' : ''}`} onClick={game.enterPlant} disabled={candidates.length === 0 || state.status !== 'ACTIVE'}>
              🌱 Plant{candidates.length > 0 ? ` (${candidates.length})` : ''}
            </button>
            <button className={`btn ${objectives.allMet ? 'finish' : ''}`} onClick={game.finish} disabled={!objectives.allMet || state.status !== 'ACTIVE'}>
              Finish
            </button>
          </>
        )}
      </nav>
      {props.footer && <p className="footer muted">{props.footer}</p>}

      {confirmRestart && (
        <div className="sheet small" role="alertdialog" aria-label="Restart garden?">
          <p>Restart this garden from the beginning?</p>
          <div className="row">
            <button className="btn" onClick={() => setConfirmRestart(false)}>
              Keep going
            </button>
            <button
              className="btn primary"
              onClick={() => {
                game.restart();
                setConfirmRestart(false);
              }}
            >
              Restart
            </button>
          </div>
        </div>
      )}

      {state.status === 'FINISHED' && (
        <div className="overlay">
          <Results game={game} ranked={ranked} onReplay={props.onNext} {...(props.onMenu ? { onClose: props.onMenu } : {})} />
        </div>
      )}
    </div>
  );
};
