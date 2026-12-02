# SPROLL 🌱 Roll. Match. Grow.

**A cozy daily dice-garden puzzle on Reddit.** Every day there's a new garden to grow: roll dice across a small plot, line up matching numbers, and watch them sprout into flowers, trees, ponds, mushrooms and cherry blossoms. Everyone gets the same garden, so you can compare scores in the comments.

<p align="center"><img src="assets/share.png" alt="SPROLL: a garden board with cherry blossoms, a pond, daisies and dice" width="600"></p>

## How to play

1. **Tap a die, then tap a ghost** to roll it one step. The ghost shows the number that will land on top.
   Dice are real dice: what comes up depends on which way they're turned. A die's face is drawn turned the way it sits, with a small **sprout in one corner**, so **dice that look the same always roll the same way**.
2. **Touching dice with the same number grow a garden**, once exactly the right number of them touch:

   | Dice | Garden |
   |---|---|
   | 2 twos | 🌼 Flower bed |
   | 3 threes | 🌳 Tree grove |
   | 4 fours | 💧 Pond |
   | 5 fives | 🍄 Mushroom grove |
   | 6 sixes | 🌸 Cherry blossoms |

3. **Grow every goal** shown at the top before your **🎲 rolls** run out. The garden is finished the moment all goals are met.

Stuck? **💡** shows a good next move (following it from the start always finishes the garden), **↶** undoes, **⟲** starts over. The **How to play?** button explains it all again.

### Scoring

| | Points |
|---|---|
| 🌿 **Gardens** | 5 × N² per garden (flowers 20 · trees 45 · pond 80 · mushrooms 125 · cherry 180) |
| ✨ **Synergy** | Gardens that touch: flowers + pond 15 · trees + pond 20 · mushrooms + trees 25 · cherry + pond 30; three different kinds anywhere +20 (tap ✨ in the game for the list) |
| 🎲 **Unused rolls** | 5 points each |

### The daily rhythm

- **A new garden every day** at 00:05 UTC, the same for everyone.
- **A weekly difficulty curve:** 🌱 Mon–Tue · 🌿 Wed–Thu · 🌳 Fri–Sat (mushrooms) · 🌸 Sunday (cherry grove).
- **Your result stays:** come back to the post any time and see your finished garden and score.
- **Compare with everyone:** the results card shows the top gardeners, or your percentile once 30+ people have played (ties counted fairly).
- **Share in the comments:** pick something to sprout on your leftover dice (🐣 🍄 🐸 …), answer a playful question about it ("Three chicks hatched! What will you grow for them?") in your own words, and it's posted after your emoji: "🐣🐣🐣 a whole corn field, obviously" Tap your score to copy your garden as an emoji grid.
- **Streaks:** finish the daily on consecutive days to build a 🔥 streak.

---

## For developers

SPROLL is a [Devvit Web](https://developers.reddit.com/) app (React 19 + Vite client, Hono server, Redis) built for Reddit's Game of the Day Hackathon. The game plays inline in the post (512 px tall, expandable).

| Area | What's there |
|---|---|
| Rules engine | Pure TypeScript in `src/shared/engine`: real die orientations, roll previews, exact-size merging, objectives, scoring, replay. The server re-plays every submitted action log, so scores can't be faked |
| Puzzles | 49 daily puzzles (7 weeks, weekday difficulty curve) and a 30-level practice pack, each with a verified solution; generator, bounded solver and budget tuning in `tools/scripts` |
| Client | Wordless UI with auto-merge, auto-finish, 💡 hint (Web Worker), undo, how-to-play card, guide hand, effects, results card |
| Art and sound | Original SVG cut-out art, Fredoka font, synthesized music and sound effects (Web Audio, no audio files) |
| Reddit | Daily post cron, mod menu (post today's garden / post a level), leaderboards, save and resume, comment sharing, streaks |
| Quality | 119 automated tests, puzzle validator, GitHub Actions deploy |

## Commands

```bash
npm install
npm test                    # vitest: engine, solver, catalog, server verification
npm run test:types          # tsc --build (client, server, shared, tests)
npm run lint
npm run build               # vite build -> dist/client, dist/server
npm run dev:local           # standalone browser dev at http://localhost:5199/game.html (offline practice, no Reddit)
npm run validate:catalog    # schema + witness replay for every published puzzle (add -- --solve for solver)
npm run generate:levels     # regenerate the 30-level practice pack (levels.json), separate seeds
npm run generate            # regenerate catalog JSON + src/shared/puzzles/witnesses.json (seeded, deterministic), then tune budgets
npm run tune:budgets        # re-tune roll budgets from a hint playthrough
npm run render:marketing    # re-render assets/share.png (share preview) from the game art; assets/icon.png is a supplied illustration
npm run login               # devvit login
npm run dev                 # devvit playtest on a test subreddit
npm run deploy              # typecheck + lint + devvit upload
```

Node ≥ 22.6 works locally. The upstream template's CI uses Node 24.

## Automatic deploys (GitHub Actions)

`.github/workflows/deploy.yaml` runs on every push to `main` (and on demand from the Actions tab). It typechecks, lints, runs the tests, validates the puzzles, builds, then runs `devvit upload`. It never publishes.

One-time setup:
1. Run `npm run login` on your computer, then copy the **entire contents** of `~/.devvit/token`.
2. In GitHub: Settings → Secrets and variables → Actions → **New repository secret**, named `DEVVIT_AUTH_TOKEN`, with that value.
3. Each new version is installed on r/play_sproll_dev automatically. To use another subreddit (e.g. the judges' demo), add the **variable** `DEVVIT_SUBREDDIT` under **Variables**.

Without the secret, the workflow skips the upload with a notice. If a deploy fails with an auth error, the login has expired: run `npm run login` again and update the secret.

## Layout

```
src/shared/engine/   types, orientation (24 rotations), rules, scoring, session/undo, replay
src/shared/puzzles/  validation, solver, daily selection, catalog.json
src/server/          Hono routes: /api/init, /api/draft, /api/submit, /api/leaderboard, /api/share
                     /internal/menu (post today's garden, post a level), /internal/form (level picker), /internal/triggers (on install), /internal/scheduler (daily post 00:05 UTC)
src/client/          game.html (the post itself, inline in the feed, 512px tall; expandable), app/ (React UI)
tools/scripts/       generate.ts, validate-catalog.ts; src/shared/puzzles/witnesses.json (verified solutions; the server sends one as the 💡 hint guide)
```

## Key decisions

- **Server never trusts the client.** It receives `{dailyId, rulesetVersion, actions}`, replays them through the same engine and derives the score and first-completion milestone itself. Logs are capped at `moveBudget + floor(dice/2) + 1` actions.
- **Daily puzzles are immutable.** The first request for a date stores the definition in Redis (`nx`), so later catalog edits can't change a published day. When the catalog runs out it cycles under a new daily ID, and the UI says it's a repeat.
- **Generation by reverse scrambling.** The generator builds a solved layout, applies random legal rolls, and keeps the reversed scramble as a witness that is replayed forward. On full 5×6 boards the exact solver hits its node limit and reports `UNKNOWN`, so the generator takes the shortest *game-playable* path instead: either the 💡 hint playthrough, or the unscramble path replayed with the client's auto-merge rule (holding accidental groups). **Budgets are tight**: that path's rolls plus 3 (Mon–Tue 🌱), 2 (Wed–Thu 🌿) or 1 (Fri–Sat 🌳, Sun 🌸). The catalog has 49 puzzles (seven weeks), aligned so each date always gets its weekday's tier. `tune:budgets` re-applies the rule. Re-tuning only affects days not yet published.
- **Minimal, wordless play (deviates from GDD §5/§6, by request).** No tutorial, no Plant or Finish buttons, almost no text.
  - *Auto-merge:* when a roll leaves a connected cluster of **exactly N dice showing N**, it glows for 0.9 s and then plants itself. An oversized cluster (say five 4s touching) is ambiguous and never merges; roll the extra die away and the rest merge. Only clusters the roll just made exact merge, so groups already sitting on the board stay put. Tapping a glowing die holds the merge, and tapping any other die merges it at once. Merges are still logged as explicit `PLANT` actions, so the server replay is unchanged.
  - *Auto-finish:* the garden ends the moment every goal is met. Unused rolls are worth 5 points each.
  - *💡 Hint:* a bounded weighted search from the current state (`solveFrom`, 4k nodes, about 70 ms per board here). It highlights the die and the ghost to roll into. It is not guaranteed optimal.
  - Trade-offs: an unwanted merge can block a route, so undo is the fix. Players can no longer keep growing after the goals are met.
- **Wildcard (face 1)** is implemented behind `wildcardEnabled`, and every shipped puzzle sets it to false.
- **Renderer**: DOM + SVG with CSS transforms (GDD-sanctioned fallback). Pixi can replace `Board.tsx` without touching rules.

## Open items

See [TRACKER.md](TRACKER.md) for what's left before submission and what still needs checking on Reddit.
