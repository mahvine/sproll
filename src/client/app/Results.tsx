import { useCallback, useEffect, useState } from 'react';
import { showToast } from '@devvit/web/client';
import type {
  BestResult,
  LeaderboardResponse,
  SubmitResponse,
} from '../../shared/api';
import type { Game } from './useGame';
import { api, ApiError } from './api';
import { HarmonyButton } from './HarmonyLegend';
import { Popup } from './Popup';

type Props = {
  game: Game;
  ranked: { dailyId: string; dailyNumber: number; canRank: boolean } | null;
  prior: { best: BestResult; rank: number | null } | null;
  onReplay: () => void;
};

/** Compact result strip shown under the finished garden (the board stays visible). */
export const Results = ({ game, ranked, prior, onReplay }: Props) => {
  const { score, state, puzzle, session } = game;
  const [submit, setSubmit] = useState<{
    status: 'idle' | 'sending' | 'done' | 'error';
    res?: SubmitResponse;
    error?: string;
  }>({
    ...(prior
      ? {
          status: 'done',
          res: {
            type: 'submit',
            result: prior.best,
            best: prior.best,
            improved: false,
            rank: prior.rank,
          },
        }
      : { status: ranked?.canRank ? 'sending' : 'idle' }),
  });
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [sharing, setSharing] = useState(false);
  const [showBoard, setShowBoard] = useState(false);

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
      .catch((e: unknown) =>
        setSubmit({
          status: 'error',
          error: e instanceof Error ? e.message : 'Submission failed.',
        })
      );
  }, [dailyId, rulesetVersion, actions]);

  // submit once per finished run; a garden shown again only needs the leaderboard
  useEffect(() => {
    if (!prior) {
      send();
      return;
    }
    if (dailyId)
      api
        .leaderboard(dailyId)
        .then(setBoard)
        .catch((e: unknown) => console.warn('leaderboard failed', e));
  }, [prior, dailyId, send]);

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
        showToast(
          e instanceof ApiError ? 'Copied result to clipboard' : 'Copied result'
        );
      } catch {
        showToast('Could not share right now');
      }
    } finally {
      setSharing(false);
    }
  };

  const rows: [string, string, number][] = [
    ['🌿', 'Garden', score.base],
    ['🎲', 'Unused rolls', score.efficiency],
  ];

  return (
    <section className="result-bar" aria-label="Garden complete">
      <div className="result-score">
        <span className="big-score" aria-label={`Score ${score.total}`}>
          ★ {score.total}
        </span>
        <span className="breakdown">
          {rows.map(([icon, label, v]) => (
            <span key={label} aria-label={`${label} ${v}`}>
              <span aria-hidden="true">{icon}</span>
              {v}
            </span>
          ))}
          <HarmonyButton score={score} rules={game.rules} />
        </span>
        {submit.res && (
          <span className="muted">
            {submit.res.improved ? '🏅' : `best ★${submit.res.best.score}`}
            {submit.res.rank !== null && ` · #${submit.res.rank}`}
          </span>
        )}
        {submit.status === 'sending' && (
          <span className="muted" aria-label="Verifying">
            …
          </span>
        )}
      </div>
      <div className="row">
        {submit.status === 'error' && (
          <button
            className="btn round"
            onClick={() => {
              setSubmit({ status: 'sending' });
              send();
            }}
            aria-label={`Retry: ${submit.error ?? ''}`}
          >
            ⚠
          </button>
        )}
        {board && board.entries.length > 0 && (
          <button
            className="btn round"
            onClick={() => setShowBoard(true)}
            aria-label="Leaderboard"
          >
            🏆
          </button>
        )}
        {ranked && submit.status === 'done' && (
          <button
            className="btn round"
            onClick={() => void share()}
            disabled={sharing}
            aria-label="Share"
          >
            ↗
          </button>
        )}
        <button
          className="btn round primary"
          onClick={onReplay}
          aria-label="Play again"
        >
          ↻
        </button>
      </div>
      {showBoard && board && (
        <Popup onClose={() => setShowBoard(false)} label="Leaderboard">
          <ol className="leaderboard">
            {board.entries.map((e) => (
              <li
                key={`${e.rank}-${e.username}`}
                className={board.me?.username === e.username ? 'me' : ''}
              >
                <span className="rank">{e.rank}</span>
                <span className="who">u/{e.username}</span>
                <span className="pts">{e.score}</span>
              </li>
            ))}
          </ol>
          <button
            className="btn round"
            onClick={() => setShowBoard(false)}
            aria-label="Close"
          >
            ✕
          </button>
        </Popup>
      )}
    </section>
  );
};
