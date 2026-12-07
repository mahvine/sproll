import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  context,
  navigateTo,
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
import { HINT_PENALTY, withHints } from '../../shared/engine/score';
import {
  cleanEmoji,
  cleanWords,
  commentQuestion,
  WORDS_MAX,
  growableChoices,
} from '../../shared/growables';
import { api, ApiError } from './api';
import { HarmonyButton } from './HarmonyLegend';
import { Popup } from './Popup';
import { pickPrompt } from './sharePrompts';
import {
  encodeChallenge,
  pickResultAction,
  type Challenge,
} from './resultAction';
import { StandingView } from './StandingView';
import type { Slot } from './Board';
import { createPortal } from 'react-dom';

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
  /** Card open: where to hang the live board (null puts it back). */
  onFrame: (frame: { slot: Slot; plaque: string } | null) => void;
  onReplay: () => void;
  /** ms before the results card opens by itself; null opens it immediately. */
  cardDelay: number | null;
};

/** The 🔔 Subscribe option in the rotating button (see canSubscribe). */
const SUBSCRIBE_ENABLED = false;

/** The subreddit this post lives in (unknown outside Reddit). */
const currentSubreddit = (): string | undefined => {
  try {
    return context.subredditName ?? undefined;
  } catch {
    return undefined;
  }
};

/** The last single emoji in what was typed (keyboards may add more than one). */
const lastEmoji = (text: string): string | null => {
  const parts = [...new Intl.Segmenter().segment(text)].map((p) => p.segment);
  for (let i = parts.length - 1; i >= 0; i--) {
    const e = cleanEmoji(parts[i]);
    if (e) return e;
  }
  return null;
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
  onFrame,
}: Props) => {
  const { score: rawScore, state, puzzle, session, hintsUsed } = game;
  // 💡 hints cost points: a reopened result uses what the server recorded
  const hints = prior ? (prior.best.hints ?? 0) : hintsUsed;
  const score = { ...rawScore, total: withHints(rawScore.total, hints) };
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

  // read when submitting (the count can't change once the garden is finished)
  const hintsRef = useRef(hintsUsed);
  useEffect(() => {
    hintsRef.current = hintsUsed;
  }, [hintsUsed]);
  const send = useCallback(() => {
    if (!dailyId) return;
    api
      .submit({
        dailyId,
        rulesetVersion,
        actions: [...actions],
        hints: hintsRef.current,
      })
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
  }, [dailyId, rulesetVersion, actions, setSubmit]);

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
  // a fresh random handful each time the card opens; the last slot takes any emoji
  const [choices] = useState(() => growableChoices(String(Math.random()), 7));
  const [custom, setCustom] = useState('');
  const [savedEmoji] = useState(dieEmoji);
  const [picked, setPicked] = useState<string | null>(null);
  // choosing: it sprouts right away on the board hanging in the card's frame
  const pick = (e: string) => {
    setPicked(e);
    onDieEmoji(e);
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
  // the comment prompt: right after finishing, or when asked for from the card
  const [askOpen, setAskOpen] = useState(false);
  const showAsk =
    Boolean(ranked?.canRank) &&
    submit.status === 'done' &&
    (!prior || askOpen) &&
    !alreadyPosted &&
    post.status !== 'posted';
  // while it waits for an answer, the other buttons stay out of the way
  const asking =
    showAsk &&
    (post.status === 'ask' ||
      post.status === 'posting' ||
      post.status === 'failed');
  // their own words, typed right on the card; the box (with the playful
  // question as its placeholder) appears once there's something to answer
  const [words, setWords] = useState(postedScore?.words ?? '');
  const [wordsError, setWordsError] = useState<string | null>(null);
  const wordsRef = useRef<HTMLTextAreaElement>(null);
  const composing = leftovers === 0 || picked !== null || beatPosted;
  const notNow = () => {
    setPost({ status: 'declined' });
    setPicked(null);
    setWordsError(null);
    onDieEmoji(savedEmoji);
  };
  const postComment = async (): Promise<'posted' | 'canceled' | 'failed'> => {
    if (!ranked) return 'failed';
    // problems show right under the box, which keeps focus for the fix
    const invalid = !words.trim()
      ? 'Write a few words first 🌱'
      : !cleanWords(words)
        ? 'Links can’t go in the comment. Try just words?'
        : null;
    if (invalid) {
      setWordsError(invalid);
      wordsRef.current?.focus();
      return 'canceled';
    }
    const emoji = picked;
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
    // off until Reddit approves the app's user actions (it refuses to
    // subscribe for the player)
    canSubscribe: SUBSCRIBE_ENABLED && Boolean(ranked?.canRank) && !joined,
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
      // Reddit can refuse the app subscribing for the player (user actions
      // not approved yet): open the subreddit so they can tap Join themselves
      const sub = currentSubreddit();
      if (e instanceof ApiError && e.code === 'SUBSCRIBE_FAILED' && sub) {
        showToast(`Opening r/${sub}: tap Join there 🌱`);
        navigateTo(`https://www.reddit.com/r/${sub}/`);
      } else {
        showToast(
          e instanceof Error ? e.message : 'Could not subscribe right now'
        );
      }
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

  // the finished garden, hung like a painting: the card leaves a slot in
  // its middle and the live board scales into it (see Board's `frame`)
  const plaque = ranked?.title
    ? `Garden ${ranked.title}`
    : (puzzle.title ?? 'My garden');
  const slotRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = slotRef.current;
    if (!cardOpen || !el) {
      onFrame(null);
      return;
    }
    const report = () => {
      const b = el.getBoundingClientRect();
      onFrame({
        slot: { x: b.left, y: b.top, width: b.width, height: b.height },
        plaque,
      });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cardOpen, plaque, onFrame]);
  useEffect(() => () => onFrame(null), [onFrame]);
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

  return (
    <>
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
            {hints > 0 && (
              <span
                className="hint-cost"
                aria-label={`Hints minus ${hints * HINT_PENALTY}`}
              >
                <span aria-hidden="true">💡</span>−{hints * HINT_PENALTY}
              </span>
            )}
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

      {cardOpen &&
        createPortal(
          // the live board slides into the empty slot and is framed there
          <div
            className="frame-overlay"
            role="dialog"
            aria-label="Results"
            onClick={() => setCardOpen(false)}
          >
            <p className="rc-title">
              <span>Garden complete</span>
            </p>
            <div className="frame-slot" ref={slotRef} />
            <div
              // once answered, no card: just the one button under the painting
              className={`result-card frame-panel ${asking ? 'sheet' : 'bare'}`}
              onClick={(e) => e.stopPropagation()}
            >
              {challengeLine && (
                <p className="challenge-line">{challengeLine}</p>
              )}
              {/* ask right after finishing a round only; once posted, a toast is enough */}
              {showAsk && (
                <div className="post-ask" aria-live="polite">
                  {post.status === 'ask' && (
                    <>
                      {/* once an emoji is picked, its question (in the box) takes over */}
                      {!(picked && !beatPosted) && (
                        <p className="post-q">
                          {beatPosted && postedScore
                            ? `You beat your posted score (★${postedScore.score})! Update the thread?`
                            : leftovers > 0
                              ? dice > 0
                                ? `${'🎲'.repeat(Math.min(dice, 5))} ${dice === 1 ? '1 die' : `${dice} dice`} left over. What should grow there?`
                                : '🌱 Every die found a home, but one patch is free. What should grow there?'
                              : prompt}
                        </p>
                      )}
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
                          {/* a box shaped like the emoji buttons, with the input filling it
                              (phones size bare inputs their own way and overflowed the row) */}
                          <label
                            className={`emoji-opt emoji-own ${custom && picked === custom ? 'on' : ''}`}
                          >
                            <input
                              size={1}
                              value={custom}
                              placeholder="＋"
                              aria-label="Or type any emoji"
                              inputMode="text"
                              enterKeyHint="done"
                              onChange={(ev) => {
                                // keep just the newest emoji typed
                                const e = lastEmoji(ev.target.value);
                                setCustom(e ?? '');
                                if (e) pick(e);
                              }}
                            />
                          </label>
                        </div>
                      )}
                      {composing ? (
                        <>
                          <textarea
                            ref={wordsRef}
                            className={`words-input ${wordsError ? 'error' : ''}`}
                            rows={2}
                            value={words}
                            maxLength={WORDS_MAX}
                            placeholder={
                              beatPosted ? 'Say something new…' : question
                            }
                            aria-label={question}
                            aria-invalid={Boolean(wordsError)}
                            enterKeyHint="send"
                            onChange={(ev) => {
                              setWords(ev.target.value);
                              setWordsError(null);
                            }}
                            onKeyDown={(ev) => {
                              if (ev.key === 'Enter' && !ev.shiftKey) {
                                ev.preventDefault();
                                void postComment();
                              }
                            }}
                          />
                          {wordsError && (
                            <p className="words-error" role="alert">
                              {wordsError}
                            </p>
                          )}
                          <div className="row">
                            <button
                              className="btn primary"
                              onClick={() => void postComment()}
                              disabled={sharing}
                            >
                              {beatPosted
                                ? '💬 Update comment'
                                : '💬 Post comment'}
                            </button>
                            <button className="btn" onClick={notNow}>
                              Not now
                            </button>
                          </div>
                        </>
                      ) : (
                        <button className="link" onClick={notNow}>
                          Not now
                        </button>
                      )}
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
                        <button
                          className="btn"
                          onClick={() => void copyResult()}
                        >
                          📋 Copy instead
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {!asking && (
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
                      onClick={() => {
                        setAskOpen(true);
                        setPost({ status: 'ask' });
                      }}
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
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
