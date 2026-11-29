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

  const rows: [string, number][] = [
    ['Garden', score.base],
    ['Harmony', score.harmony],
    ['Biodiversity', score.biodiversity],
    ['Efficiency', score.efficiency],
  ];

  return (
    <div className="sheet" role="dialog" aria-label="Garden complete">
      <h2>Garden complete</h2>
      <p className="big-score" aria-label={`Total score ${score.total}`}>
        {score.total}
      </p>
      <table className="breakdown">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td>+{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        {state.movesUsed} of {puzzle.moveBudget} rolls · {state.features.length} gardens · {puzzle.initialDice.length - state.dice.length} dice planted
      </p>
      {ranked && !ranked.canRank && <p className="muted">Log in to Reddit to rank today’s garden.</p>}
      {submit.status === 'sending' && <p className="muted">Verifying your garden…</p>}
      {submit.status === 'error' && (
        <p className="warn">
          {submit.error} <button
            className="link"
            onClick={() => {
              setSubmit({ status: 'sending' });
              send();
            }}
          >
            Retry
          </button>
        </p>
      )}
      {submit.res && (
        <p className="muted">
          {submit.res.improved ? 'New personal best!' : `Personal best: ${submit.res.best.score}`}
          {submit.res.rank !== null && ` · Rank #${submit.res.rank}`}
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
        {ranked && submit.status === 'done' && (
          <button className="btn" onClick={() => void share()} disabled={sharing}>
            Share
          </button>
        )}
        <button className="btn primary" onClick={onReplay}>
          {ranked ? 'Replay' : 'Next'}
        </button>
        {onClose && (
          <button className="btn" onClick={onClose}>
            Menu
          </button>
        )}
      </div>
    </div>
  );
};
