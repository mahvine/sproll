import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/post';
import { levelCount } from '../core/store';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const { postId, created } = await createDailyPost();
    return c.json<UiResponse>(
      {
        showToast: created
          ? "Today's garden is posted."
          : "Today's garden already exists.",
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create post' }, 400);
  }
});

/** Mod menu: ask which pack level to post. */
menu.post('/post-level', async (c) => {
  const max = levelCount();
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'levelForm',
        form: {
          title: 'Post a SPROLL level',
          description: `Pick a level from 1 to ${max}. Levels ramp from easy (1) to hardest (${max}).`,
          fields: [
            {
              name: 'level',
              label: `Level (1-${max})`,
              type: 'number',
              defaultValue: 1,
              required: true,
            },
          ],
          acceptLabel: 'Post level',
        },
      },
    },
    200
  );
});
