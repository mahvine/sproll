import { useCallback, useEffect, useRef, useState } from 'react';
import type { InitResponse } from '../../shared/api';
import type { Action, Puzzle } from '../../shared/engine/types';
import tutorialJson from '../../shared/puzzles/tutorial.json';
import { loadPuzzles } from '../../shared/puzzles/validate';
import { api } from './api';
import { Play } from './Play';
import { useSettings } from './settings';

const TUTORIAL: Puzzle[] = loadPuzzles(tutorialJson);

type Screen =
  | { kind: 'loading' }
  | { kind: 'menu' }
  | { kind: 'daily'; run: number }
  | { kind: 'tutorial'; index: number; run: number }
  | { kind: 'practice'; puzzle: Puzzle; run: number };

export const App = () => {
  const { settings, toggleMotion } = useSettings();
  const [init, setInit] = useState<InitResponse | null>(null);
  const [offline, setOffline] = useState<string | null>(null);
  const [practice, setPractice] = useState<Puzzle[]>([]);
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });

  useEffect(() => {
    api
      .init()
      .then((r) => {
        setInit(r);
        setScreen(r.draft && r.draft.length > 0 ? { kind: 'daily', run: 0 } : { kind: 'menu' });
      })
      .catch(async (e: unknown) => {
        setOffline(e instanceof Error ? e.message : 'offline');
        if (import.meta.env.DEV) {
          // Local standalone development: play the catalog without Reddit.
          const mod = await import('../../shared/puzzles/catalog.json');
          setPractice(loadPuzzles(mod.default));
        }
        setScreen({ kind: 'menu' });
      });
  }, []);

  // Debounced draft save of the surviving action log.
  const timer = useRef<number | undefined>(undefined);
  const saveDraft = useCallback(
    (actions: readonly Action[], finished: boolean) => {
      if (!init?.canRank || finished) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        api.draft({ dailyId: init.dailyId, actions: [...actions] }).catch((err: unknown) => console.warn('draft save failed', err));
      }, 700);
    },
    [init]
  );

  const common = { reducedMotion: settings.reducedMotion, onToggleMotion: toggleMotion };
  const toMenu = () => setScreen({ kind: 'menu' });

  if (screen.kind === 'loading')
    return (
      <div className="center">
        <span className="wordmark big">SPROLL</span>
        <p className="muted">Preparing the soil…</p>
      </div>
    );

  if (screen.kind === 'daily' && init) {
    return (
      <Play
        key={`daily-${screen.run}`}
        puzzle={init.puzzle}
        initialActions={screen.run === 0 ? init.draft : null}
        label={`#${init.dailyNumber} · ${init.date}`}
        ranked={{ dailyId: init.dailyId, dailyNumber: init.dailyNumber, canRank: init.canRank }}
        onActions={saveDraft}
        onNext={() => setScreen({ kind: 'daily', run: screen.run + 1 })}
        onMenu={toMenu}
        footer={init.repeat ? 'This garden is a repeat from an earlier day.' : undefined}
        {...common}
      />
    );
  }

  if (screen.kind === 'tutorial') {
    const p = TUTORIAL[screen.index]!;
    const last = screen.index >= TUTORIAL.length - 1;
    return (
      <Play
        key={`tut-${screen.index}-${screen.run}`}
        puzzle={p}
        initialActions={null}
        label={`Lesson ${screen.index + 1}/${TUTORIAL.length} · ${p.title ?? ''}`}
        ranked={null}
        onNext={() => (last ? (init ? setScreen({ kind: 'daily', run: 1 }) : toMenu()) : setScreen({ kind: 'tutorial', index: screen.index + 1, run: 0 }))}
        onMenu={toMenu}
        {...common}
      />
    );
  }

  if (screen.kind === 'practice') {
    return (
      <Play
        key={`pr-${screen.puzzle.id}-${screen.run}`}
        puzzle={screen.puzzle}
        initialActions={null}
        label={`${screen.puzzle.title ?? screen.puzzle.id} · practice`}
        ranked={null}
        onNext={toMenu}
        onMenu={toMenu}
        {...common}
      />
    );
  }

  return (
    <main className="menu">
      <span className="wordmark big">SPROLL</span>
      <p className="tagline">Roll. Match. Grow.</p>
      {init && (
        <>
          <p className="muted">
            Daily garden #{init.dailyNumber} · {init.date} (UTC)
          </p>
          {init.best && <p className="muted">Your best today: {init.best.score} pts</p>}
          <button className="btn primary wide" onClick={() => setScreen({ kind: 'daily', run: init.draft ? 0 : 1 })}>
            {init.draft ? 'Continue today’s garden' : 'Play today’s garden'}
          </button>
        </>
      )}
      <button className="btn wide" onClick={() => setScreen({ kind: 'tutorial', index: 0, run: 0 })}>
        How to play (3 short lessons)
      </button>
      {offline && (
        <>
          <p className="muted small">Offline practice — daily rankings need Reddit.</p>
          {practice.map((p) => (
            <button key={p.id} className="btn wide" onClick={() => setScreen({ kind: 'practice', puzzle: p, run: 0 })}>
              {p.title ?? p.id}
            </button>
          ))}
        </>
      )}
      {init && <p className="muted small">Resets {new Date(init.nextResetUtc).toUTCString().slice(17, 22)} UTC</p>}
    </main>
  );
};
