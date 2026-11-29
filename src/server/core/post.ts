import { reddit } from '@devvit/web/server';
import { utcDate } from '../../shared/puzzles/daily';
import { getDaily, linkPost, postForDaily } from './store';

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
