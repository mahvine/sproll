import { useCallback, useEffect, useState } from 'react';
import { showToast } from '@devvit/web/client';
import type { LeaderboardResponse, SubmitResponse } from '../../shared/api';
import type { Game } from './useGame';
import { api, ApiError } from './api';

type Props = {
  game: Game;
  ranked: { dailyId: string; dailyNumber: number; canRank: boolean } | null;
  onReplay: () => void;
  onClose?: () => void;
};

export const Results = ({ game, ranked, onReplay, onClose }: Props) => {
  const { score, state, puzzle, session } = game;
  const [submit, setSubmit] = useState<{ status: 'idle' | 'sending' | 'done' | 'error'; res?: SubmitResponse; error?: string }>({
    status: ranked?.canRank ? 'sending' : 'idle',
  });
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [sharing, setSharing] = useState(false);

  const dailyId = ranked?.canRank ? ranked.dailyId : null;
  const actions = session.actions;
  const rulesetVersion = puzzle.rulesetVersion;

  const send = useCallback(() => {
    if (!dailyId) return;
    api
      .submit({ dailyId, rulesetVersion, actions: [...actions] })
      .then(async (res) => {
        setSubmit({ status: 'done', res });
        setBoard(await api.leaderboard(dailyId));
      })
      .catch((e: unknown) => setSubmit({ status: 'error', error: e instanceof Error ? e.message : 'Submission failed.' }));
  }, [dailyId, rulesetVersion, actions]);

  // submit once per finished run
  useEffect(send, [send]);

  const shareText = `🌱 SPROLL${ranked ? ` #${ranked.dailyNumber}` : ''} — ${score.total} pts · ${state.movesUsed}/${puzzle.moveBudget} rolls · ${state.features.length} gardens · harmony +${score.harmony}`;

  const share = async () => {
    if (!ranked) return;
    setSharing(true);
    try {
      await api.share({ dailyId: ranked.dailyId });
      showToast('Shared to the comments 🌿');
    } catch (e) {
      try {
        await navigator.clipboard.writeText(shareText);
        showToast(e instanceof ApiError ? 'Copied result to clipboard' : 'Copied result');
      } catch {
        showToast('Could not share right now');
      }
    } finally {
      setSharing(false);
    }
  };

  const rows: [string, string, number][] = [
    ['🌿', 'Garden', score.base],
    ['♥', 'Harmony', score.harmony + score.biodiversity],
    ['🎲', 'Unused rolls', score.efficiency],
  ];

  return (
    <div className="sheet" role="dialog" aria-label="Garden complete">
      <p className="big-score" aria-label={`Score ${score.total}`}>
        ★ {score.total}
      </p>
      <div className="breakdown">
        {rows.map(([icon, label, v]) => (
          <span key={label} aria-label={`${label} ${v}`}>
            <span aria-hidden="true">{icon}</span> {v}
          </span>
        ))}
      </div>
      {submit.status === 'sending' && <p className="muted" aria-label="Verifying">…</p>}
      {submit.status === 'error' && (
        <button
          className="btn"
          onClick={() => {
            setSubmit({ status: 'sending' });
            send();
          }}
          aria-label={`Retry: ${submit.error ?? ''}`}
        >
          ⚠ ↻
        </button>
      )}
      {submit.res && (
        <p className="muted">
          {submit.res.improved ? '🏅' : `★ ${submit.res.best.score}`}
          {submit.res.rank !== null && ` · #${submit.res.rank}`}
        </p>
      )}
      {board && board.entries.length > 0 && (
        <ol className="leaderboard" aria-label="Top gardeners">
          {board.entries.map((e) => (
            <li key={`${e.rank}-${e.username}`} className={board.me?.username === e.username ? 'me' : ''}>
              <span className="rank">{e.rank}</span>
              <span className="who">u/{e.username}</span>
              <span className="pts">{e.score}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="row">
        {onClose && (
          <button className="btn round" onClick={onClose} aria-label="Menu">
            ☰
          </button>
        )}
        {ranked && submit.status === 'done' && (
          <button className="btn round" onClick={() => void share()} disabled={sharing} aria-label="Share">
            ↗
          </button>
        )}
        <button className="btn round primary" onClick={onReplay} aria-label="Play again">
          ↻
        </button>
      </div>
    </div>
  );
};
