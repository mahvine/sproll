import { reddit } from '@devvit/web/server';
import { utcDate } from '../../shared/puzzles/daily';
import { levelId } from '../../shared/puzzles/daily';
import { getDaily, getLevel, linkPost, postForDaily } from './store';

/** Create (or reuse) the post for a UTC date. Idempotent per day. */
export const createDailyPost = async (date = utcDate(new Date())) => {
  const daily = await getDaily(date);
  const existing = await postForDaily(daily.dailyId);
  if (existing) return { postId: existing, created: false, daily };
  const post = await reddit.submitCustomPost({
    title: `SPROLL #${daily.number} — grow today's garden (${daily.date})`,
    entry: 'default',
    postData: { dailyId: daily.dailyId, date: daily.date },
    textFallback: {
      text: `SPROLL #${daily.number}: a daily dice-rolling garden puzzle. Open on new Reddit or the app to play.`,
    },
  });
  await linkPost(post.id, daily.dailyId);
  return { postId: post.id, created: true, daily };
};

const TIER_ICON = { 1: '🌱', 2: '🌿', 3: '🌳', 4: '🌸' } as const;

/** Create (or reuse) the post for pack level N. Null when N is out of range. */
export const createLevelPost = async (n: number) => {
  const lvl = await getLevel(n);
  if (!lvl) return null;
  const id = levelId(n);
  const existing = await postForDaily(id);
  if (existing) return { postId: existing, created: false, level: lvl };
  const icon = lvl.puzzle.difficulty
    ? ` ${TIER_ICON[lvl.puzzle.difficulty]}`
    : '';
  const post = await reddit.submitCustomPost({
    title: `SPROLL Level ${n}${icon}: can you grow this garden?`,
    entry: 'default',
    postData: { level: n, dailyId: id },
    textFallback: {
      text: `SPROLL Level ${n}: a dice-rolling garden puzzle. Open on new Reddit or the app to play.`,
    },
  });
  await linkPost(post.id, id);
  return { postId: post.id, created: true, level: lvl };
};
