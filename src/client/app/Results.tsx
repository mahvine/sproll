import { useCallback, useEffect, useState } from 'react';
import { showToast } from '@devvit/web/client';
import type {
  BestResult,
  LeaderboardResponse,
  SubmitResponse,
} from '../../shared/api';
import type { Game } from './useGame';
import { shareText as buildShareText } from '../../shared/engine/share';
import { api, ApiError } from './api';
import { HarmonyButton } from './HarmonyLegend';
import { Popup } from './Popup';

type Props = {
  game: Game;
  ranked: { dailyId: string; title: string; canRank: boolean } | null;
  prior: { best: BestResult; rank: number | null } | null;
  onReplay: () => void;
  /** ms before the results card opens by itself; null opens it immediately. */
  cardDelay: number | null;
};

/** Compact result strip shown under the finished garden (the board stays visible). */
export const Results = ({
  game,
  ranked,
  prior,
  onReplay,
  cardDelay,
}: Props) => {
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
  // results card: opens after the celebration (or at once for a returning player)
  const [cardOpen, setCardOpen] = useState(cardDelay === null);
  useEffect(() => {
    if (cardDelay === null) return;
    const t = window.setTimeout(() => setCardOpen(true), cardDelay);
    return () => window.clearTimeout(t);
  }, [cardDelay]);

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

  const clipboardText = buildShareText(
    state,
    puzzle,
    score,
    ranked?.title ?? '',
    false
  );

  const share = async () => {
    if (!ranked) return;
    setSharing(true);
    try {
      const res = await api.share({ dailyId: ranked.dailyId });
      showToast(res.alreadyShared ? '💬 ✓' : '💬 🌱');
    } catch (e) {
      try {
        await navigator.clipboard.writeText(clipboardText);
        showToast(e instanceof ApiError ? '📋 ✓' : '📋');
      } catch {
        showToast('Could not share right now');
      }
    } finally {
      setSharing(false);
    }
  };

  const rows: [string, string, number][] = [
    ['🌿', 'Gardens', score.base],
    ['✨', 'Synergy', score.harmony + score.biodiversity],
    ['🎲', 'Unused rolls', score.efficiency],
  ];
  const standing = submit.res ? (
    <span className="muted">
      {submit.res.improved ? '🏅 New best' : `Best ★${submit.res.best.score}`}
      {submit.res.rank !== null && ` · #${submit.res.rank}`}
    </span>
  ) : submit.status === 'sending' ? (
    <span className="muted" aria-label="Verifying">
      …
    </span>
  ) : null;

  return (
    <>
      <section className="result-bar" aria-label="Garden complete">
        <div className="result-score">
          <span className="big-score" aria-label={`Score ${score.total}`}>
            ★ {score.total}
          </span>
          <span className="breakdown">
            <span aria-label={`Gardens ${score.base}`}>
              <span aria-hidden="true">🌿</span>
              {score.base}
            </span>
            <span aria-label={`Unused rolls ${score.efficiency}`}>
              <span aria-hidden="true">🎲</span>
              {score.efficiency}
            </span>
            <HarmonyButton score={score} rules={game.rules} />
          </span>
          {standing}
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
          <button
            className="btn round"
            onClick={() => setCardOpen(true)}
            aria-label="Results"
          >
            🏆
          </button>
          <button
            className="btn round primary"
            onClick={onReplay}
            aria-label="Play again"
          >
            ↻
          </button>
        </div>
      </section>

      {cardOpen && (
        <Popup
          onClose={() => setCardOpen(false)}
          label="Results"
          className="result-card"
        >
          <p className="rc-title">🌸 Garden complete</p>
          <p className="rc-score" aria-label={`Score ${score.total}`}>
            ★ {score.total}
          </p>
          <ul className="rc-rows">
            {rows.map(([icon, label, v]) => (
              <li key={label}>
                <span aria-hidden="true">{icon}</span>
                <span>{label}</span>
                <b>+{v}</b>
              </li>
            ))}
          </ul>
          <div className="rc-standing">{standing}</div>
          {board && board.entries.length > 0 && (
            <ol className="leaderboard" aria-label="Top gardeners">
              {board.entries.slice(0, 5).map((e) => (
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
          )}
          <div className="row">
            <button
              className="btn round"
              onClick={() => setCardOpen(false)}
              aria-label="See my garden"
            >
              ✕
            </button>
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
        </Popup>
      )}
    </>
  );
};
