import { Hono } from 'hono';
import type { Context } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  BestResult,
  DraftResponse,
  ErrorResponse,
  InitResponse,
  LeaderboardResponse,
  ShareResponse,
  SubmitResponse,
} from '../../shared/api';
import {
  getRuleset,
  growSpots,
  replay,
  sproutNumber,
} from '../../shared/engine/index';
import { cleanEmoji, cleanWords, commentEmoji } from '../../shared/growables';
import {
  isDateString,
  nextResetUtc,
  parseLevelId,
  utcDate,
  type DailyPick,
} from '../../shared/puzzles/daily';
import { verifySubmission } from '../core/verify';
import { PERCENTILE_MIN_PLAYERS, standing } from '../../shared/standing';
import { clearOldScoreFlair } from '../core/flair';
import {
  allowRequest,
  clearDraft,
  isOnboarded,
  lastShared,
  loadSeenGround,
  markSeenGround,
  loadLeftoverEmoji,
  saveLeftoverEmoji,
  loadBestActions,
  markOnboarded,
  recordShared,
  dailyIdForPost,
  getDaily,
  getLevel,
  getLevelById,
  markSubscribed,
  subscribedViaApp,
  previousPuzzleLink,
  allScores,
  recordPlayDay,
  guideFor,
  loadBest,
  loadDraft,
  postForDaily,
  rankOf,
  saveDraft,
  submitBest,
  topEntries,
} from '../core/store';

export const api = new Hono();

const MAX_BODY_BYTES = 16_384;

const err = (
  c: Context,
  status: 400 | 401 | 404 | 413 | 429 | 500,
  code: string,
  message: string
) => c.json<ErrorResponse>({ type: 'error', code, message }, status);

/** The puzzle this post shows: a level (postData.level) or a daily; falls back to today's (UTC). */
const resolvePostPuzzle = async (): Promise<DailyPick> => {
  // a level post: the exact layout it was posted with (old layouts keep working)
  const postedId = context.postData?.dailyId;
  if (typeof postedId === 'string' && parseLevelId(postedId) !== null) {
    const p = await getLevelById(postedId);
    if (p) return p;
  }
  const lvl = context.postData?.level;
  if (typeof lvl === 'number') {
    const p = await getLevel(lvl);
    if (p) return p;
  }
  const fromData = context.postData?.date;
  if (isDateString(fromData)) return getDaily(fromData);
  if (context.postId) {
    const id = await dailyIdForPost(context.postId);
    if (id && parseLevelId(id) !== null) {
      const p = await getLevelById(id);
      if (p) return p;
    }
    const d = id?.replace(/^daily-/, '');
    if (isDateString(d)) return getDaily(d);
  }
  return getDaily(utcDate(new Date()));
};

const readJson = async (c: Context): Promise<unknown> => {
  const text = await c.req.text();
  if (text.length > MAX_BODY_BYTES) throw new Error('too large');
  return JSON.parse(text) as unknown;
};

/** Resolve the puzzle named in a request body; future dailies are never served. */
const dailyFromBody = async (body: unknown): Promise<DailyPick | null> => {
  const id =
    typeof body === 'object' && body !== null
      ? (body as { dailyId?: unknown }).dailyId
      : undefined;
  if (typeof id === 'string' && parseLevelId(id) !== null)
    return getLevelById(id);
  const date = typeof id === 'string' ? id.replace(/^daily-/, '') : null;
  if (!isDateString(date) || date > utcDate(new Date())) return null;
  return getDaily(date);
};

api.get('/init', async (c) => {
  try {
    const daily = await resolvePostPuzzle();
    const userId = context.userId;
    const username = userId
      ? ((await reddit.getCurrentUsername()) ?? null)
      : null;
    const [
      draft,
      best,
      bestActions,
      rank,
      onboarded,
      shared,
      leftoverEmoji,
      seenGround,
    ] = userId
      ? await Promise.all([
          loadDraft(daily.dailyId, userId),
          loadBest(daily.dailyId, userId),
          loadBestActions(daily.dailyId, userId),
          rankOf(daily.dailyId, userId),
          isOnboarded(userId),
          lastShared(daily.dailyId, userId),
          loadLeftoverEmoji(daily.dailyId, userId),
          loadSeenGround(userId),
        ])
      : [null, null, null, null, false, null, null, []];
    return c.json<InitResponse>({
      type: 'init',
      dailyId: daily.dailyId,
      dailyNumber: daily.number,
      kind: daily.kind ?? 'daily',
      date: daily.date,
      repeat: daily.repeat,
      nextResetUtc: nextResetUtc(new Date()),
      puzzle: daily.puzzle,
      username,
      canRank: Boolean(userId),
      draft,
      best,
      bestActions,
      rank,
      guide: guideFor(daily),
      shared,
      leftoverEmoji,
      prev: await previousPuzzleLink(daily, context.subredditName, userId),
      subscribed: userId
        ? await subscribedViaApp(context.subredditName, userId)
        : false,
      // logged-out viewers: the client decides from local storage
      firstRun: userId ? !onboarded && !best : true,
      seenGround,
    });
  } catch (e) {
    console.error('init failed', e);
    return err(c, 500, 'INIT_FAILED', 'Could not load today’s garden.');
  }
});

api.post('/draft', async (c) => {
  const userId = context.userId;
  if (!userId) return err(c, 401, 'LOGIN_REQUIRED', 'Log in to save progress.');
  if (!(await allowRequest(userId, 'draft')))
    return err(c, 429, 'RATE_LIMITED', 'Slow down a little.');
  let body: unknown;
  try {
    body = await readJson(c);
  } catch {
    return err(c, 413, 'BAD_REQUEST', 'Invalid body.');
  }
  const daily = await dailyFromBody(body);
  if (!daily) return err(c, 404, 'UNKNOWN_PUZZLE', 'Unknown puzzle.');
  const v = verifySubmission(daily.puzzle, body, { requireFinished: false });
  if (!v.ok) return err(c, 400, v.error.code, v.error.message);
  await saveDraft(daily.dailyId, userId, v.value.actions);
  return c.json<DraftResponse>({ type: 'draft', saved: true });
});

api.post('/submit', async (c) => {
  const userId = context.userId;
  if (!userId)
    return err(c, 401, 'LOGIN_REQUIRED', 'Log in to submit a ranked garden.');
  if (!(await allowRequest(userId, 'submit')))
    return err(c, 429, 'RATE_LIMITED', 'Slow down a little.');
  let body: unknown;
  try {
    body = await readJson(c);
  } catch {
    return err(c, 413, 'BAD_REQUEST', 'Invalid body.');
  }
  const daily = await dailyFromBody(body);
  if (!daily) return err(c, 404, 'UNKNOWN_PUZZLE', 'Unknown puzzle.');
  const v = verifySubmission(daily.puzzle, body, { requireFinished: true });
  if (!v.ok) return err(c, 400, v.error.code, v.error.message);
  const username = (await reddit.getCurrentUsername()) ?? 'gardener';
  const { actions, ...rest } = v.value;
  const result: BestResult = {
    ...rest,
    username,
    submittedAt: new Date().toISOString(),
  };
  try {
    const { best, improved } = await submitBest(
      daily.dailyId,
      userId,
      result,
      actions
    );
    // the run is complete: drop the in-progress save so the post reopens to the result
    await clearDraft(daily.dailyId, userId);
    const rank = await rankOf(daily.dailyId, userId);
    // score flair was removed (one flair can't match every day's comments);
    // clear any SPROLL flair set earlier, once per player. Runs BEFORE the
    // streak is recorded: an existing streak record is how we know SPROLL
    // set this player's flair, so a brand-new player's own flair is never touched.
    await clearOldScoreFlair(userId, username);
    // dailies: keep the play streak (shown on the results card)
    let streak: number | undefined;
    if ((daily.kind ?? 'daily') === 'daily')
      streak = await recordPlayDay(userId, daily.date);
    return c.json<SubmitResponse>({
      type: 'submit',
      result,
      best,
      improved,
      rank,
      ...(streak !== undefined ? { streak } : {}),
    });
  } catch (e) {
    console.error('submit failed', e);
    return err(
      c,
      500,
      'SUBMIT_FAILED',
      'Could not save your result. Please retry.'
    );
  }
});

api.get('/leaderboard', async (c) => {
  const raw = c.req.query('dailyId') ?? '';
  const lvl = parseLevelId(raw);
  const date = raw.replace(/^daily-/, '');
  if (lvl === null && !isDateString(date))
    return err(c, 400, 'BAD_REQUEST', 'Missing dailyId.');
  const dailyId = lvl !== null ? raw : `daily-${date}`;
  const { entries, total } = await topEntries(dailyId, 10);
  let me: LeaderboardResponse['me'] = null;
  if (context.userId) {
    const best = await loadBest(dailyId, context.userId);
    const rank = await rankOf(dailyId, context.userId);
    if (best && rank !== null)
      me = {
        rank,
        username: best.username,
        score: best.score,
        rollsUsed: best.rollsUsed,
        harmony: best.harmony,
      };
  }
  // with many players a top list is mostly ties: give the viewer their percentile instead
  const stand =
    me && total >= PERCENTILE_MIN_PLAYERS
      ? standing(await allScores(dailyId), me.score)
      : undefined;
  return c.json<LeaderboardResponse>({
    type: 'leaderboard',
    dailyId,
    entries,
    me,
    total,
    ...(stand ? { standing: stand } : {}),
  });
});

const isCommentId = (id: unknown): id is `t1_${string}` =>
  typeof id === 'string' && id.startsWith('t1_');

/** Explicit, user-initiated share of the verified best as a comment by the user. */
api.post('/share', async (c) => {
  const userId = context.userId;
  if (!userId) return err(c, 401, 'LOGIN_REQUIRED', 'Log in to share.');
  if (!(await allowRequest(userId, 'share')))
    return err(c, 429, 'RATE_LIMITED', 'Slow down a little.');
  let body: unknown;
  try {
    body = await readJson(c);
  } catch {
    return err(c, 413, 'BAD_REQUEST', 'Invalid body.');
  }
  const daily = await dailyFromBody(body);
  if (!daily) return err(c, 404, 'UNKNOWN_PUZZLE', 'Unknown puzzle.');
  const best = await loadBest(daily.dailyId, userId);
  if (!best) return err(c, 400, 'NO_RESULT', 'Finish a garden first.');
  const postId = context.postId ?? (await postForDaily(daily.dailyId));
  if (!postId || !postId.startsWith('t3_'))
    return err(c, 404, 'NO_POST', 'No post to comment on.');
  const rawEmoji =
    typeof body === 'object' && body !== null
      ? (body as { emoji?: unknown }).emoji
      : undefined;
  const emoji = cleanEmoji(rawEmoji) ?? undefined;
  if (rawEmoji !== undefined && rawEmoji !== '' && !emoji)
    return err(c, 400, 'BAD_EMOJI', 'Pick a single emoji.');
  // an update keeps the emoji they chose before unless they picked a new one
  const savedEmoji = await loadLeftoverEmoji(daily.dailyId, userId);
  const lineEmoji = emoji ?? cleanEmoji(savedEmoji) ?? undefined;
  const already = await lastShared(daily.dailyId, userId);
  if (already && already.score >= best.score)
    return c.json<ShareResponse>({
      type: 'share',
      commentUrl: already.url,
      alreadyShared: true,
    });
  // rebuild the garden from the verified log; never from client input
  const log = await loadBestActions(daily.dailyId, userId);
  const rules = getRuleset(daily.puzzle.rulesetVersion);
  const replayed = log && rules ? replay(daily.puzzle, rules, log) : null;
  if (!replayed?.ok || !rules)
    return err(c, 400, 'NO_RESULT', 'Finish a garden first.');
  const state = replayed.value.state;
  // the player's own words, led by what grew on their leftover dice
  const rawWords =
    typeof body === 'object' && body !== null
      ? (body as { words?: unknown }).words
      : undefined;
  // new words if they wrote some; a new best without words keeps the old ones
  const words =
    typeof rawWords === 'string' && rawWords.trim()
      ? cleanWords(rawWords)
      : (already?.words ?? null);
  if (!words)
    return err(
      c,
      400,
      'BAD_WORDS',
      typeof rawWords === 'string' && rawWords.trim()
        ? 'Links can’t go in the comment. Try just words?'
        : 'Write a few words first.'
    );
  const spots = growSpots(
    state,
    daily.puzzle,
    sproutNumber(daily.kind ?? 'daily', daily.date, daily.number)
  ).length;
  const text = `${commentEmoji(lineEmoji, spots)} ${words}`;
  const player = best.username;
  // the app account wrote it (app not yet approved): name the player in it
  const named = (asPlayer: boolean) =>
    asPlayer ? text : `🌱 **u/${player}**'s garden\n\n${text}`;
  const done = async (
    commentId: string,
    url: string | null,
    asPlayer: boolean,
    updated: boolean
  ) => {
    await recordShared(daily.dailyId, userId, {
      score: best.score,
      url,
      commentId,
      asPlayer,
      words,
    });
    if (emoji) await saveLeftoverEmoji(daily.dailyId, userId, emoji);
    return c.json<ShareResponse>({
      type: 'share',
      commentUrl: url,
      alreadyShared: false,
      asPlayer,
      updated,
    });
  };
  try {
    // a better score updates the player's comment instead of adding another
    const oldId = already?.commentId;
    // deleted or removed since: post a fresh one instead
    const old = isCommentId(oldId)
      ? await reddit.getCommentById(oldId).catch(() => null)
      : null;
    if (old && !old.removed) {
      if (already?.asPlayer === false) {
        // the app wrote it, so the app can edit it in place
        await old.edit({ text: named(false) });
        return await done(old.id, old.permalink ?? already.url, false, true);
      }
      // the player wrote it (the app can't edit theirs): reply under it
      await reddit.submitComment({
        id: old.id,
        text: `New best ⬆️ ★${best.score}! ${text}`,
        runAs: 'USER',
      });
      return await done(old.id, old.permalink ?? null, true, true);
    }
    const comment = await reddit.submitComment({
      id: postId as `t3_${string}`,
      text,
      runAs: 'USER',
    });
    // Before Reddit approves the app (playtest / unpublished), "as the user"
    // comments are attributed to the app account for everyone but the owner.
    // In that case, name the player in the comment so it's still theirs.
    const asPlayer = comment.authorName.toLowerCase() === player.toLowerCase();
    if (!asPlayer) {
      try {
        await comment.edit({ text: named(false) });
      } catch (e) {
        console.warn('could not add player name to app-attributed comment', e);
      }
    }
    return await done(comment.id, comment.permalink ?? null, asPlayer, false);
  } catch (e) {
    console.error('share failed', e);
    // pass Reddit's reason through so the player (and the dev) can see why
    const reason =
      e instanceof Error
        ? e.message.split('\n')[0]!.slice(0, 160)
        : 'unknown error';
    return err(c, 500, 'SHARE_FAILED', `Could not post the comment: ${reason}`);
  }
});

/** How-to-play shown for these special-ground kinds: don't open it for them again. */
api.post('/seen-ground', async (c) => {
  const userId = context.userId;
  if (!userId) return c.json({ type: 'seen-ground', ok: false });
  let body: unknown;
  try {
    body = await readJson(c);
  } catch {
    return err(c, 413, 'BAD_REQUEST', 'Invalid body.');
  }
  const kinds =
    typeof body === 'object' && body !== null
      ? (body as { kinds?: unknown }).kinds
      : undefined;
  await markSeenGround(userId, kinds);
  return c.json({ type: 'seen-ground', ok: true });
});

/** First move made: stop showing the guide hand for this account. */
api.post('/onboarded', async (c) => {
  const userId = context.userId;
  if (!userId) return c.json({ type: 'onboarded', ok: false });
  await markOnboarded(userId);
  return c.json({ type: 'onboarded', ok: true });
});

/** Player-initiated: join the subreddit the app is installed in. */
api.post('/subscribe', async (c) => {
  const userId = context.userId;
  const sub = context.subredditName;
  if (!userId || !sub)
    return err(c, 401, 'LOGIN_REQUIRED', 'Log in to subscribe.');
  if (!(await allowRequest(userId, 'subscribe')))
    return err(c, 429, 'RATE_LIMITED', 'Slow down a little.');
  try {
    await reddit.subscribeToCurrentSubreddit();
    await markSubscribed(sub, userId);
    return c.json({ type: 'subscribe', ok: true, subreddit: sub });
  } catch (e) {
    console.error('subscribe failed', e);
    const reason =
      e instanceof Error
        ? e.message.split('\n')[0]!.slice(0, 160)
        : 'unknown error';
    // until Reddit approves the app's user actions it may refuse this
    // ("permission not granted"); the client then opens the subreddit instead
    return err(c, 500, 'SUBSCRIBE_FAILED', `Could not subscribe: ${reason}`);
  }
});
