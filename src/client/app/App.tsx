import { useCallback, useEffect, useRef, useState } from 'react';
import type { InitResponse } from '../../shared/api';
import type { Action, Puzzle } from '../../shared/engine/types';
import { loadPuzzles } from '../../shared/puzzles/validate';
import { puzzleTitle, sproutNumber } from '../../shared/engine/share';
import { getShareData, showToast } from '@devvit/web/client';
import { api } from './api';
import { decodeChallenge, type Challenge } from './resultAction';
import { Play } from './Play';
import { useSettings } from './settings';

type Screen =
  | { kind: 'loading' }
  | { kind: 'menu' }
  | { kind: 'daily'; run: number }
  | { kind: 'practice'; puzzle: Puzzle; run: number };

/** `2026-11-30` → `Nov 30` (UTC, the daily's own date). */
const shortDate = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
};

export const App = () => {
  const { settings, toggleMotion } = useSettings();
  const [init, setInit] = useState<InitResponse | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [offline, setOffline] = useState<string | null>(null);
  const [practice, setPractice] = useState<Puzzle[]>([]);
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });

  useEffect(() => {
    api
      .init()
      .then((r) => {
        setInit(r);
        // opened from a friend's challenge link? (hidden share data on the post link)
        let raw: string | undefined;
        try {
          raw = getShareData();
        } catch {
          raw = undefined;
        }
        const ch = decodeChallenge(raw, r.dailyId);
        if (ch) {
          setChallenge(ch);
          showToast(`🤝 u/${ch.by} challenged you to beat ★${ch.score}`);
        }
        // open straight into today's garden (resuming any saved draft)
        setScreen({ kind: 'daily', run: 0 });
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
      window.clearTimeout(timer.current); // a finished run must not leave a stale save behind
      if (!init?.canRank || finished) return;
      timer.current = window.setTimeout(() => {
        api
          .draft({ dailyId: init.dailyId, actions: [...actions] })
          .catch((err: unknown) => console.warn('draft save failed', err));
      }, 700);
    },
    [init]
  );

  // First-run guide: server flag for logged-in players, local storage otherwise.
  const [localOnboarded, setLocalOnboarded] = useState(() => {
    try {
      return localStorage.getItem('sproll:onboarded') === '1';
    } catch {
      return false;
    }
  });
  const firstRun = !localOnboarded && (init ? init.firstRun : true);
  const markOnboarded = useCallback(() => {
    setLocalOnboarded(true);
    try {
      localStorage.setItem('sproll:onboarded', '1');
    } catch {
      /* storage may be unavailable */
    }
    if (init?.canRank)
      api
        .onboarded()
        .catch((e: unknown) => console.warn('onboarded failed', e));
  }, [init]);

  // special ground already introduced: from the server, plus anything shown
  // this session (so playing again doesn't reopen how-to-play)
  const [seenNow, setSeenNow] = useState<string[]>([]);
  const seenGround = [...(init?.seenGround ?? []), ...seenNow];
  const markSeenGround = useCallback(
    (kinds: string[]) => {
      setSeenNow((s) => [...new Set([...s, ...kinds])]);
      if (init?.canRank)
        api
          .seenGround(kinds)
          .catch((e: unknown) => console.warn('seen-ground failed', e));
    },
    [init]
  );

  const common = {
    reducedMotion: settings.reducedMotion,
    onToggleMotion: toggleMotion,
    firstRun,
    onFirstMove: markOnboarded,
  };
  const toMenu = () => setScreen({ kind: 'menu' });

  if (screen.kind === 'loading')
    return (
      <div className="center">
        <span className="wordmark big">SPROLL</span>
      </div>
    );

  if (screen.kind === 'daily' && init) {
    return (
      <Play
        key={`daily-${screen.run}`}
        puzzle={init.puzzle}
        initialActions={
          screen.run === 0 ? (init.draft ?? init.bestActions) : null
        }
        guide={init.guide}
        label={
          init.kind === 'level'
            ? `Level ${init.dailyNumber}`
            : `#${init.dailyNumber} · ${shortDate(init.date)}`
        }
        ranked={{
          dailyId: init.dailyId,
          title: puzzleTitle(init.kind, init.dailyNumber),
          canRank: init.canRank,
        }}
        prior={
          screen.run === 0 && !init.draft && init.best && init.bestActions
            ? { best: init.best, rank: init.rank }
            : null
        }
        shared={init.shared}
        prev={init.prev}
        leftoverEmoji={init.leftoverEmoji}
        sproutN={sproutNumber(init.kind, init.date, init.dailyNumber)}
        seenGround={seenGround}
        onSeenGround={markSeenGround}
        username={init.username}
        subscribed={init.subscribed}
        challenge={challenge}
        onActions={saveDraft}
        onNext={() => setScreen({ kind: 'daily', run: screen.run + 1 })}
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
        {...common}
      />
    );
  }

  return (
    <main className="menu">
      <span className="wordmark big">SPROLL</span>
      {init && (
        <>
          <span className="muted">
            {puzzleTitle(init.kind, init.dailyNumber)}
            {init.best ? ` · ★ ${init.best.score}` : ''}
          </span>
          <button
            className="btn primary round big"
            onClick={() =>
              setScreen({ kind: 'daily', run: init.draft ? 0 : 1 })
            }
            aria-label="Play"
          >
            ▶
          </button>
        </>
      )}
      {offline &&
        practice.map((p, i) => (
          <button
            key={p.id}
            className="btn"
            onClick={() => setScreen({ kind: 'practice', puzzle: p, run: 0 })}
            aria-label={p.title ?? p.id}
          >
            {i + 1}
          </button>
        ))}
    </main>
  );
};
