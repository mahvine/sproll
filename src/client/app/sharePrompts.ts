/**
 * Rotating, honest yes/no prompts for posting your result as a comment.
 * The answer buttons never change meaning: "Post comment" posts, "Not now"
 * doesn't. The prompt only sets the mood, chosen to fit the result.
 */
import { seedOf } from './seed';

export type PromptMood = 'best' | 'top' | 'synergy' | 'rough' | 'any';

const PROMPTS: Record<PromptMood, readonly string[]> = {
  best: [
    'New personal best! Want the thread to see it?',
    'That’s your best garden yet. Post it?',
    'A personal record! Plant it in the comments?',
    'Best bloom so far. Share it with the gardeners?',
    'You outgrew yourself today. Show it off?',
    'New high score! Let the thread admire it?',
    'Record-breaking garden. Post your result?',
    'Your best yet. Worth a comment, right?',
    'Personal best unlocked. Share the moment?',
    'Nothing has grown this well before. Post it?',
  ],
  top: [
    'Top of the leaderboard material. Brag a little?',
    'That’s a podium garden. Post it for the others?',
    'You’re near the top today. Share your result?',
    'Leaderboard-worthy! Leave your mark in the comments?',
    'Top gardeners post their plots. Join them?',
    'A garden the others will want to beat. Post it?',
    'Up there with the best today. Share it?',
    'Challenge the thread with this one?',
  ],
  synergy: [
    'Your gardens worked together beautifully. Share it?',
    'Lovely synergy today! Post your garden?',
    'Everything touched just right. Show the thread?',
    'That pond made friends. Post your garden?',
    'Harmony achieved. Share it in the comments?',
    'Your plot is buzzing with synergy. Post it?',
    'Neighbourly gardens score big. Show how you did it?',
    'A well-planned plot. Share your result?',
  ],
  rough: [
    'Not your best bloom, but it grew! Post it anyway?',
    'Every gardener has off days. Share yours?',
    'Tough garden today. Want to compare notes in the thread?',
    'Scrappy but finished! Post your result?',
    'It’s about the gardening, not the score. Share it?',
    'Underdog gardens deserve love too. Post it?',
    'A humble harvest. Share it with the others?',
    'Tomorrow’s garden will be better. Post today’s?',
  ],
  any: [
    'Plant a flag in today’s thread?',
    'Want to post your garden as a comment?',
    'Share your garden with today’s gardeners?',
    'Leave your result in the comments?',
    'Show the thread what you grew?',
    'Post your garden for others to see?',
    'Add your plot to today’s collection?',
    'Fancy sharing your garden?',
    'Post your result and see how others did?',
    'Let the comments see your garden?',
    'Join today’s garden thread?',
    'Drop your garden in the comments?',
    'Want to share how your garden turned out?',
    'Post your result? The grid stays hidden under a spoiler.',
    'Share your garden? Others can tap to reveal it.',
    'Add your garden to the community wall?',
  ],
};

/** All prompts (for tests and review). */
export const ALL_PROMPTS: readonly string[] = Object.values(PROMPTS).flat();

/** Pick the mood from the result, then a stable prompt for this puzzle + score. */
export const pickPrompt = (o: {
  key: string;
  improved: boolean;
  rank: number | null;
  synergy: number;
  belowAverage: boolean;
}): string => {
  const mood: PromptMood = o.improved
    ? 'best'
    : o.rank !== null && o.rank <= 3
      ? 'top'
      : o.belowAverage
        ? 'rough'
        : o.synergy > 0
          ? 'synergy'
          : 'any';
  const list = PROMPTS[mood];
  return list[Math.floor(seedOf(`${o.key}:${mood}`) * list.length)]!;
};
