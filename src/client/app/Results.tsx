import { useCallback, useEffect, useState } from 'react';
import {
  navigateTo,
  showForm,
  showShareSheet,
  showToast,
} from '@devvit/web/client';
import type {
  BestResult,
  LeaderboardResponse,
  SubmitResponse,
} from '../../shared/api';
import type { Game } from './useGame';
import {
  growSpots,
  shareText as buildShareText,
  sproutCell,
} from '../../shared/engine/share';
import {
  cleanEmoji,
  commentQuestion,
  growableChoices,
} from '../../shared/growables';
import { api } from './api';
import { HarmonyButton } from './HarmonyLegend';
import { Popup } from './Popup';
import { pickPrompt } from './sharePrompts';
import {
  encodeChallenge,
  pickResultAction,
  type Challenge,
} from './resultAction';
import { StandingView } from './StandingView';
import { Board } from './Board';

type Props = {
  game: Game;
  ranked: { dailyId: string; title: string; canRank: boolean } | null;
  prior: { best: BestResult; rank: number | null } | null;
  shared: { score: number; url: string | null; words?: string } | null;
  /** Nearest earlier puzzle with a post here (opens that post). */
  prev: { label: string; url: string } | null;
  username: string | null;
  subscribed: boolean;
  challenge: Challenge | null;
  /** Emoji on the leftover dice (saved, or the one being previewed). */
  dieEmoji: string | null;
  onDieEmoji: (emoji: string | null) => void;
  sproutN: number;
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
  shared,
  prev,
  username,
  subscribed,
  challenge,
  dieEmoji,
  onDieEmoji,
  sproutN,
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
  // 🏆: today's standings, kept off the results card
  const [boardOpen, setBoardOpen] = useState(false);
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
    false,
    dieEmoji ?? undefined,
    sproutCell(state, puzzle, sproutN)
  );
  // leftover dice: pick what grows there; previewed on the board right away
  // where the emoji grows: each leftover die, or one sprout cell picked by date
  const dice = state.dice.length;
  const leftovers = growSpots(state, puzzle, sproutN).length;
  const choices = growableChoices(
    `${ranked?.dailyId ?? puzzle.id}:${score.total}`
  );
  const [savedEmoji] = useState(dieEmoji);
  const [picked, setPicked] = useState<string | null>(null);
  // choosing: the card steps aside so the dice sprout on the board in view
  const [growing, setGrowing] = useState(false);
  const pick = (e: string) => {
    setPicked(e);
    onDieEmoji(e);
    setCardOpen(false);
    setGrowing(true);
  };
  const stopGrowing = () => {
    setGrowing(false);
    setPicked(null);
    onDieEmoji(savedEmoji);
    setCardOpen(true);
  };

  // ---- post as a comment: honest prompt, explicit "Post comment" / "Not now" ----
  const [post, setPost] = useState<
    | { status: 'ask' }
    | { status: 'posting' }
    | { status: 'posted'; url: string | null; already: boolean }
    | { status: 'declined' }
    | { status: 'failed'; reason: string }
  >({ status: 'ask' });
  const prompt = pickPrompt({
    key: `${ranked?.dailyId ?? puzzle.id}:${score.total}`,
    improved: Boolean(submit.res?.improved),
    rank: submit.res?.rank ?? null,
    synergy: score.harmony + score.biodiversity,
    belowAverage:
      board !== null &&
      board.entries.length >= 3 &&
      score.total <
        board.entries.reduce((n, e) => n + e.score, 0) / board.entries.length,
  });

  // remember what's already in the thread; only ask again for a better score
  const [postedScore, setPostedScore] = useState<{
    score: number;
    url: string | null;
    words?: string;
  } | null>(shared);
  const verifiedBest = submit.res?.best.score ?? null;
  const beatPosted =
    postedScore !== null &&
    verifiedBest !== null &&
    verifiedBest > postedScore.score;
  const alreadyPosted = postedScore !== null && !beatPosted;

  // the playful question; the player answers it in their own words
  const leadEmoji = picked ?? savedEmoji ?? undefined;
  const question = commentQuestion(
    leadEmoji,
    leftovers,
    `${ranked?.dailyId ?? puzzle.id}:${score.total}`
  );
  const askWords = async (): Promise<{
    words: string;
    emoji: string | null;
  } | null> => {
    const wordsField = {
      type: 'paragraph',
      name: 'words',
      label: 'Your words',
      required: true,
      ...(postedScore?.words ? { defaultValue: postedScore.words } : {}),
    } as const;
    // leftover dice: the emoji is theirs to change to any one they like
    const emojiField = {
      type: 'string',
      name: 'emoji',
      label: 'Your emoji (change it to any one you like)',
      ...(leadEmoji ? { defaultValue: leadEmoji } : {}),
    } as const;
    const res = await showForm({
      title: question,
      description:
        leftovers > 0
          ? dice > 0
            ? 'Your comment starts with your emoji, one per leftover die'
            : 'Your comment starts with your emoji'
          : 'Your comment starts with 🌱',
      fields: leftovers > 0 ? [emojiField, wordsField] : [wordsField],
      acceptLabel: beatPosted ? 'Update comment' : 'Post comment',
      cancelLabel: 'Back',
    });
    if (res.action !== 'SUBMITTED') return null;
    const w: unknown = res.values.words;
    const e: unknown = res.values.emoji;
    if (typeof w !== 'string' || !w.trim()) return null;
    return { words: w, emoji: typeof e === 'string' ? e : null };
  };

  const postComment = async (): Promise<'posted' | 'canceled' | 'failed'> => {
    if (!ranked) return 'failed';
    let answer: Awaited<ReturnType<typeof askWords>>;
    try {
      answer = await askWords();
    } catch {
      showToast('Could not open the comment box right now');
      return 'failed';
    }
    if (answer === null) return 'canceled';
    const words = answer.words;
    // whatever they typed in the emoji box wins (if it's one emoji)
    const typed = answer.emoji?.trim() ? cleanEmoji(answer.emoji) : null;
    if (answer.emoji?.trim() && !typed) {
      showToast('That emoji box takes a single emoji 🌱');
      return 'canceled';
    }
    const emoji = typed ?? picked;
    if (typed) onDieEmoji(typed); // grows on the board right away
    setSharing(true);
    setPost({ status: 'posting' });
    try {
      const res = await api.share({
        dailyId: ranked.dailyId,
        words,
        ...(emoji ? { emoji } : {}),
      });
      setPost({
        status: 'posted',
        url: res.commentUrl,
        already: res.alreadyShared,
      });
      setPostedScore({
        score: verifiedBest ?? score.total,
        url: res.commentUrl,
        words,
      });
      showToast(
        res.alreadyShared
          ? 'Already posted today 💬'
          : res.updated
            ? 'Comment updated with your new best 💬'
            : res.asPlayer === false
              ? 'Posted by SPROLL with your name 💬'
              : 'Comment posted 💬'
      );
      return 'posted';
    } catch (e) {
      const reason = e instanceof Error ? e.message : 'Unknown error';
      setPost({ status: 'failed', reason });
      if (prior) showToast(reason); // no prompt on screen to show it
      return 'failed';
    } finally {
      setSharing(false);
    }
  };

  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(clipboardText);
      showToast('Garden copied 📋');
    } catch {
      showToast('Could not copy right now');
    }
  };

  // ---- one rotating extra button: previous · challenge a friend · subscribe · comment ----
  const [joined, setJoined] = useState(subscribed);
  const [joining, setJoining] = useState(false);
  const myBest = submit.res?.best.score ?? score.total;
  const action = pickResultAction({
    key: `${ranked?.dailyId ?? puzzle.id}:${score.total}`,
    canChallenge: Boolean(ranked && username),
    greatRound:
      Boolean(submit.res?.improved) ||
      (submit.res?.rank ?? 99) <= 3 ||
      (board?.standing ? board.standing.topPct <= 10 : false),
    canSubscribe: Boolean(ranked?.canRank) && !joined,
    hasPrevious: prev !== null,
    canComment:
      // reopened card: the post prompt isn't shown, so offer it here
      Boolean(ranked?.canRank) &&
      Boolean(prior) &&
      !alreadyPosted &&
      post.status !== 'posted',
  });

  const challengeFriend = async () => {
    if (!ranked || !username) return;
    try {
      await showShareSheet({
        title: 'SPROLL challenge',
        text: `I grew ★${myBest} in SPROLL ${ranked.title}. Can you beat it? 🌱`,
        data: encodeChallenge({
          by: username,
          score: myBest,
          id: ranked.dailyId,
        }),
      });
    } catch {
      showToast('Could not open sharing right now');
    }
  };

  const subscribe = async () => {
    setJoining(true);
    try {
      const res = await api.subscribe();
      setJoined(true);
      showToast(`Subscribed to r/${res.subreddit} 🌱`);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : 'Could not subscribe right now'
      );
    } finally {
      setJoining(false);
    }
  };

  // opened from a friend's challenge: say how it went
  const challengeLine = challenge
    ? myBest > challenge.score
      ? `🏆 You beat u/${challenge.by}'s ★${challenge.score}!`
      : myBest === challenge.score
        ? `🤝 You tied u/${challenge.by} at ★${challenge.score}`
        : `u/${challenge.by} still leads with ★${challenge.score}. Try again?`
    : null;

  // the finished garden, hung like a painting on the card
  const paintingCell = Math.max(
    16,
    Math.floor(Math.min(200 / puzzle.width, 126 / puzzle.height))
  );
  const paintingSprout =
    dieEmoji && dice === 0 ? sproutCell(state, puzzle, sproutN) : null;
  const plaque = ranked?.title
    ? `Garden ${ranked.title}`
    : (puzzle.title ?? 'My garden');
  const standing = submit.res ? (
    <span className="muted">
      {submit.res.improved ? '🏅 New best' : `Best ★${submit.res.best.score}`}
      {submit.res.rank !== null && ` · #${submit.res.rank}`}
      {submit.res.streak !== undefined &&
        submit.res.streak > 1 &&
        ` · 🔥 ${submit.res.streak}-day streak`}
    </span>
  ) : submit.status === 'sending' ? (
    <span className="muted" aria-label="Verifying">
      …
    </span>
  ) : null;

  const growBar = (
    <section className="grow-bar" aria-label="What should grow there?">
      <div
        className="emoji-pick"
        role="group"
        aria-label="Grow on leftover dice"
      >
        {choices.map((e) => (
          <button
            key={e}
            className={`emoji-opt ${picked === e ? 'on' : ''}`}
            onClick={() => {
              setPicked(e);
              onDieEmoji(e);
            }}
            aria-pressed={picked === e}
          >
            {e}
          </button>
        ))}
      </div>
      <div className="row">
        <button
          className="btn primary"
          onClick={() => {
            void postComment().then((outcome) => {
              if (outcome === 'canceled') return; // still choosing
              const ok = outcome === 'posted';
              setGrowing(false);
              // back to the results: at once on failure (to show why), else
              // after a moment to enjoy the grown garden
              window.setTimeout(() => setCardOpen(true), ok ? 900 : 0);
            });
          }}
          disabled={sharing}
        >
          {beatPosted ? '💬 Update comment' : '💬 Post comment'}
        </button>
        <button className="btn round" onClick={stopGrowing} aria-label="Back">
          ✕
        </button>
      </div>
    </section>
  );

  return (
    <>
      {growing ? (
        growBar
      ) : (
        <section className="result-bar" aria-label="Garden complete">
          <div className="result-score">
            {/* easter egg: tapping the score copies the emoji garden */}
            <button
              className="big-score egg"
              onClick={() => void copyResult()}
              aria-label={`Score ${score.total}. Copy my garden`}
            >
              ★ {score.total}
            </button>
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
              onClick={() => setBoardOpen(true)}
              aria-label="Standings"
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
      )}

      {boardOpen && (
        <Popup
          onClose={() => setBoardOpen(false)}
          label="Standings"
          className="standings-card"
        >
          <p className="rc-title">
            <span>Today's gardeners</span>
          </p>
          {board?.standing && <StandingView s={board.standing} />}
          {board && !board.standing && board.entries.length > 0 && (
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
          {!board && (
            <p className="muted">
              {ranked?.canRank ? 'Loading…' : 'Log in to see the standings.'}
            </p>
          )}
          {board && !board.standing && board.entries.length === 0 && (
            <p className="muted">You're the first gardener here 🌱</p>
          )}
          <div className="row">
            <button
              className="btn"
              onClick={() => {
                setBoardOpen(false);
                setCardOpen(true);
              }}
            >
              🖼 My garden
            </button>
            <button
              className="btn round"
              onClick={() => setBoardOpen(false)}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </Popup>
      )}

      {cardOpen && (
        <Popup
          onClose={() => setCardOpen(false)}
          label="Results"
          className="result-card"
        >
          <p className="rc-title">
            <span>Garden complete</span>
          </p>
          <figure className="painting">
            <div className="painting-frame">
              <Board
                game={game}
                fixedCell={paintingCell}
                dieEmoji={dieEmoji}
                sprout={paintingSprout}
              />
            </div>
            <figcaption className="plaque">{plaque}</figcaption>
          </figure>
          {challengeLine && <p className="challenge-line">{challengeLine}</p>}
          {/* ask right after finishing a round only; once posted, a toast is enough */}
          {ranked?.canRank &&
            submit.status === 'done' &&
            !prior &&
            !alreadyPosted &&
            post.status !== 'posted' && (
              <div className="post-ask" aria-live="polite">
                {post.status === 'ask' && (
                  <>
                    <p className="post-q">
                      {beatPosted && postedScore
                        ? `You beat your posted score (★${postedScore.score})! Update the thread?`
                        : leftovers > 0
                          ? dice > 0
                            ? `${'🎲'.repeat(Math.min(dice, 5))} ${dice === 1 ? '1 die' : `${dice} dice`} left over. What should grow there?`
                            : '🌱 Every die found a home, but one patch is free. What should grow there?'
                          : prompt}
                    </p>
                    {leftovers > 0 && (
                      <div
                        className="emoji-pick"
                        role="group"
                        aria-label="Grow on leftover dice"
                      >
                        {choices.map((e) => (
                          <button
                            key={e}
                            className={`emoji-opt ${picked === e ? 'on' : ''}`}
                            onClick={() => pick(e)}
                            aria-pressed={picked === e}
                          >
                            {e}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="row">
                      <button
                        className="btn primary"
                        onClick={() => void postComment()}
                        disabled={sharing}
                      >
                        {beatPosted ? '💬 Update comment' : '💬 Post comment'}
                      </button>
                      <button
                        className="btn"
                        onClick={() => {
                          setPost({ status: 'declined' });
                          setPicked(null);
                          onDieEmoji(savedEmoji);
                        }}
                      >
                        Not now
                      </button>
                    </div>
                  </>
                )}
                {post.status === 'posting' && (
                  <p className="post-q">Posting…</p>
                )}
                {post.status === 'declined' && (
                  <button
                    className="link"
                    onClick={() => setPost({ status: 'ask' })}
                  >
                    Post a comment after all?
                  </button>
                )}
                {post.status === 'failed' && (
                  <div>
                    <p className="post-q warn">{post.reason}</p>
                    <div className="row">
                      <button
                        className="btn"
                        onClick={() => void postComment()}
                      >
                        Try again
                      </button>
                      <button className="btn" onClick={() => void copyResult()}>
                        📋 Copy instead
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          <div className="row">
            {action === 'previous' && prev && (
              <button
                className="btn prev-link"
                onClick={() => navigateTo(prev.url)}
              >
                ◀ {prev.label}
              </button>
            )}
            {action === 'challenge' && (
              <button
                className="btn prev-link"
                onClick={() => void challengeFriend()}
              >
                🤝 Challenge a friend
              </button>
            )}
            {action === 'comment' && (
              <button
                className="btn prev-link"
                onClick={() => void postComment()}
                disabled={sharing}
              >
                {beatPosted ? '💬 Update comment' : '💬 Post comment'}
              </button>
            )}
            {action === 'subscribe' && (
              <button
                className="btn prev-link"
                onClick={() => void subscribe()}
                disabled={joining}
              >
                🔔 Subscribe
              </button>
            )}
            <button
              className="btn round"
              onClick={() => setCardOpen(false)}
              aria-label="See my garden"
            >
              ✕
            </button>
          </div>
        </Popup>
      )}
    </>
  );
};
