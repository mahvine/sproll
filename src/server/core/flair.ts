import { context, reddit } from '@devvit/web/server';

/**
 * Show the player's latest daily result next to their name, like other daily
 * games do. Needs the app to have flair permission in the subreddit; failures
 * are logged and never block the result.
 */
export const setScoreFlair = async (
  username: string,
  text: string
): Promise<boolean> => {
  const subredditName = context.subredditName;
  if (!subredditName) return false;
  try {
    await reddit.setUserFlair({
      subredditName,
      username,
      text,
      backgroundColor: '#4f7a3a',
      textColor: 'light',
    });
    return true;
  } catch (e) {
    console.warn('setUserFlair failed', e);
    return false;
  }
};

export { flairText } from './streak';
