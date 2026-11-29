import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

/** Cron: create the new UTC day's post shortly after midnight. */
scheduler.post('/daily-post', async (c) => {
  try {
    const { postId, created } = await createDailyPost();
    console.log(`daily-post: ${postId} created=${created}`);
    return c.json({ status: 'ok' }, 200);
  } catch (e) {
    console.error('daily-post failed', e);
    return c.json({ status: 'error' }, 500);
  }
});
