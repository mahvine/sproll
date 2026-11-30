import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createLevelPost } from '../core/post';
import { levelCount } from '../core/store';

export const forms = new Hono();

/** Form submit: create (or open) the post for the chosen level. */
forms.post('/post-level', async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  const raw =
    typeof body === 'object' && body !== null
      ? (body as { level?: unknown }).level
      : undefined;
  const n = typeof raw === 'number' ? raw : Number(raw);
  const max = levelCount();
  if (!Number.isInteger(n) || n < 1 || n > max) {
    return c.json<UiResponse>(
      { showToast: `Pick a level from 1 to ${max}.` },
      200
    );
  }
  try {
    const res = await createLevelPost(n);
    if (!res)
      return c.json<UiResponse>({ showToast: `Level ${n} not found.` }, 200);
    return c.json<UiResponse>(
      {
        showToast: res.created
          ? `Level ${n} posted.`
          : `Level ${n} is already posted.`,
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${res.postId.replace(/^t3_/, '')}`,
      },
      200
    );
  } catch (e) {
    console.error('level post failed', e);
    return c.json<UiResponse>({ showToast: 'Failed to post the level.' }, 400);
  }
});
