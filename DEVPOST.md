# SPROLL: Devpost submission text

Copy each section into the matching Devpost field. Fill in the two links at the bottom before submitting.

---

## Project name

SPROLL

## Tagline (elevator pitch)

Roll. Match. Grow. A cozy daily dice-garden puzzle: roll real dice across a little plot and grow flowers, ponds and cherry blossoms, with a new garden for all of Reddit every day.

---

## Inspiration

We love daily puzzles that a whole community plays together and then talks about in the comments. We wanted one that feels calm rather than frantic, and that rewards a bit of spatial planning rather than word knowledge.

The spark was a simple physical idea: a die rolling over its edge changes which number is on top. If you can see how a die is turned, you can plan a roll, and if matching numbers turn into something living, the board slowly becomes a garden. Old block-rolling puzzlers, cozy city builders where neighbouring buildings boost each other, and hand-cut paper art all shaped the feel. SPROLL is "sprout" + "roll".

## What it does

Every day, everyone on Reddit gets the same small garden plot scattered with dice.

- **Roll:** tap a die, then tap one of its ghosts to roll it one step. The ghost shows exactly which number will land on top. Each die is drawn turned the way it really sits, with a little sprout in one corner, so dice that look the same always roll the same way. Nothing is random.
- **Match:** when exactly N dice showing N touch, they grow into a garden: 2 twos make a flower bed, 3 threes a tree grove, 4 fours a pond, 5 fives a mushroom grove and 6 sixes a cherry blossom grove.
- **Grow:** grow every goal before your rolls run out. Gardens that touch earn ✨ synergy (trees by the pond, flowers by the water), and every unused roll is worth points.

Around the puzzle:

- **A daily ritual:** a new garden posts itself every day, with a weekly difficulty curve from a gentle 🌱 Monday to a 🌸 Sunday cherry grove.
- **Special ground keeps it fresh:** 🧊 ice is slippery (a die slides until something stops it), 🟤 mud is sticky (a die sinks in and stays) and 🟢 goo burns dice (with a little blast and a crater). They rotate through the week (ice early in the week, mud midweek, goo before the weekend, all three on Sunday), and a 300-level practice pack ramps through them.
- **Plays right in the feed:** the game runs inline in the post, with no splash screen to tap through.
- **Wordless onboarding:** a one-page picture guide ("Tap and roll the dice", "Merge by numbers to grow a 🌱") and a little 👆 hand for the first roll; a 💡 hint that always knows a way to finish; undo that tumbles the die back and takes back a whole turn.
- **A finish worth looking at:** when you complete a garden, the live board zooms into a wooden frame under a "Garden complete" ribbon, still swaying and rippling, like a painting of your morning's work.
- **Community:** players pick an emoji (or type any one) and it sprouts live on their leftover dice in the framed garden. No leftovers? It sprouts on the free cell matching the day of the month. Then they answer a playful question about it in their own words ("Two frogs hopped in! What will you name them?"), and the comment is their emoji plus what they wrote, so the thread reads like people chatting about their gardens rather than a wall of scores. Beating your score updates your comment instead of adding another.
- **Come back, bring a friend:** after answering, one button invites you onward: 🤝 Challenge a friend (a share link that opens with "u/fern challenged you to beat ★180") or ◀ Try garden #N, the nearest recent garden you haven't finished.
- **Fair, honest standings:** results are verified on the server. 🏆 shows today's top gardeners, switching to a percentile view (with an honest count of ties) once 30+ people have played. Players build a 🔥 daily streak, and tapping the score copies the garden as a Wordle-style emoji grid, a little easter egg.
- **Cozy feel:** original hand-drawn style art that sways and ripples, a tumbling roll animation, a petal burst when you finish, and gentle generated music.

## How we built it

- **Platform:** Devvit Web on Reddit: a React 19 + Vite client running inside the post, a Hono server, and Redis for saves, results, leaderboards and streaks.
- **One rules engine, used twice:** the game rules are a pure TypeScript module shared by client and server. The client plays it, and the server re-plays every submitted move log from scratch to compute the score, so results can't be faked.
- **Real dice:** each die tracks all six faces through its 24 possible orientations. The face drawing is rotated to match, with the corner sprout marking it, so the player can always read what a roll will do.
- **Puzzles that are guaranteed fair:** an offline generator builds each garden by starting from a solved layout and scrambling it with legal rolls. A search solver and a simulated playthrough, using the real game's merge rules, set each day's roll budget tightly, and every puzzle ships with a verified solution. 49 daily puzzles cover seven weeks, plus a 30-level practice pack.
- **A hint that never gets lost:** the 💡 follows the verified solution while you're on its path, and otherwise runs a bounded search in a Web Worker so the game never stutters.
- **Smooth on phones:** dice shadows are drawn into the art rather than CSS filters, the garden's idle animations pause during each move, and a quick frame-rate check switches slower phones to a calmer "lite" garden.
- **Art and sound with no assets to license:** all art is inline SVG drawn in code, the app icon and share image are rendered from the same components, and the music and sound effects are synthesized live with the Web Audio API.
- **Shipping:** 135 automated tests plus a puzzle validator. Every push to `main` runs them, then uploads and installs the app on our test subreddit via GitHub Actions.

## Challenges we ran into

Most of our design came straight from playtesters:

- **"I don't know what to do."** Our first version was almost wordless. We added a one-page picture guide, a 👆 hand for the very first roll, and a legend for the synergy bonus.
- **"The dice feel random."** Two dice both showing 6 would roll into different numbers, because their sides differed. That's correct physics, but it was invisible. Rotating each face to match the die, plus a corner sprout, made "same look = same roll" true and visible.
- **Merging without guessing:** auto-merging could plant the wrong group when five matching dice touched but only four were needed. The fix was a clear rule: a group only merges when exactly the right number touch.
- **Tight budgets vs. a helpful hint:** hard days have only a roll or two to spare, and a quick search sometimes couldn't find a finish. Guiding the hint with the verified solution kept both the challenge and the help.
- **Reddit specifics:** fitting a whole game into a 512 px tall feed card, timing a daily post with cron, and learning that before approval, "comment as the player" posts from the app account, so we name the player in the comment (and held back a Subscribe button until that permission is granted).
- **Comments that feel human:** our first share comment was a score and an emoji grid, which made the thread a wall of numbers. Asking a playful question and letting players answer in their own words turned it into conversation.
- **Android performance:** constant SVG idle animations and per-die filters made rolls stutter on mid-range Android phones; we moved shadows into the art, paused idle motion during moves, and added an automatic lite mode.

## Accomplishments that we're proud of

- A puzzle where every move is predictable, yet each daily garden still takes real planning.
- Every puzzle ships with a proven solution and a tuned roll budget; the hint is guaranteed to finish every board.
- Cheat-resistant scores, because the server re-plays every game.
- A complete feel (art, motion, music, sound) built entirely in code, with nothing to license.
- Real changes driven by real playtesters, sometimes within the same day.

## What we learned

- Fairness has to be *visible*, not just true. Players judge what they can see.
- Physical intuition beats instructions. A tumbling cube and a sprout explain more than a paragraph.
- On Reddit, the comment section is half the game: sharing results and streaks turn a solo puzzle into a daily conversation.

## What's next for SPROLL

- A "fewest rolls" leaderboard alongside the score leaderboard.
- Swipe to roll, and an optional wildcard die.
- Seasonal palettes and community-voted "garden of the day" posts.
- More level packs, and puzzles submitted by the community.

---

## Built with

devvit · reddit · react · typescript · vite · hono · redis · web-audio-api · svg · github-actions

## Links (fill in before submitting)

- **App listing:** https://developers.reddit.com/apps/play-sproll
- **Demo post:** _link to today's SPROLL post in the demo subreddit_
- **Code (optional, if the repo is public):** https://github.com/mahvine/sproll
