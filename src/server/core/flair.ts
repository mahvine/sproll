import { context, reddit, redis } from '@devvit/web/server';

/**
 * SPROLL used to set each player's subreddit flair to their latest daily
 * result. That was removed: a single flair shows on all of a player's
 * comments, so it never matched the day a comment was about. This clears
 * the old flair once per player. It only runs for players who have a SPROLL
 * streak record, i.e. exactly those whose flair SPROLL set, so a flair a
 * player chose themselves is never touched.
 */
export const clearOldScoreFlair = async (
  userId: string,
  username: string
): Promise<void> => {
  const subredditName = context.subredditName;
  if (!subredditName) return;
  const doneKey = `flaircleared:${subredditName}:${userId}`;
  try {
    if (await redis.get(doneKey)) return;
    const hadScoreFlair = Boolean(await redis.get(`streak:${userId}`));
    if (hadScoreFlair) await reddit.removeUserFlair(subredditName, username);
    await redis.set(doneKey, '1');
  } catch (e) {
    console.warn('clearing old score flair failed', e);
  }
};
