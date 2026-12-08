# SPROLL: developer notes

SPROLL is a [Devvit Web](https://developers.reddit.com/) app (React 19 + Vite client, Hono server, Redis) built for Reddit's Game of the Day Hackathon. The game plays inline in the post (512 px tall, expandable).

| Area | What's there |
|---|---|
| Rules engine | Pure TypeScript in `src/shared/engine`: real die orientations, roll previews, exact-size merging, objectives, scoring, replay. The server re-plays every submitted action log, so scores can't be faked |
| Puzzles | 49 daily puzzles (7 weeks, weekday difficulty curve) and a 30-level practice pack, each with a verified solution; generator, bounded solver and budget tuning in `tools/scripts` |
| Client | Wordless UI with auto-merge, auto-finish, 💡 hint (Web Worker), undo, how-to-play card, guide hand, effects, results card |
| Art and sound | Original SVG cut-out art, Fredoka font, synthesized music and sound effects (Web Audio, no audio files) |
| Reddit | Daily post cron, mod menu (post today's garden / post a level), leaderboards, save and resume, comment sharing, streaks |
| Quality | 135 automated tests, puzzle validator, GitHub Actions deploy |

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
3. Each new version is installed on r/play_sproll_dev automatically. To use another subreddit (e.g. the judges' demo), add the **variable** `DEVVIT_SUBREDDIT` under **Variables**. It can list several, separated by commas, e.g. `play_sproll_dev, sproll`.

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
- **Generation by reverse scrambling.** The generator builds a solved layout, applies random legal rolls, and keeps the reversed scramble as a witness that is replayed forward. On full 5×6 boards the exact solver hits its node limit and reports `UNKNOWN`, so the generator takes the shortest *game-playable* path instead: either the 💡 hint playthrough, or the unscramble path replayed with the client's auto-merge rule (holding accidental groups). **Budgets leave room for more than one route**: that path's rolls plus 6 (Mon–Tue 🌱), 5 (Wed–Thu 🌿) or 7 (Fri–Sat 🌳, Sun 🌸). The catalog has 49 puzzles (seven weeks), aligned so each date always gets its weekday's tier. `tune:budgets` re-applies the rule. Re-tuning only affects days not yet published.
- **Minimal, wordless play (deviates from GDD §5/§6, by request).** No tutorial, no Plant or Finish buttons, almost no text.
  - *Auto-merge:* when a roll leaves a connected cluster of **exactly N dice showing N**, it glows for 0.9 s and then plants itself. An oversized cluster (say five 4s touching) is ambiguous and never merges; roll the extra die away and the rest merge. Only clusters the roll just made exact merge, so groups already sitting on the board stay put. Tapping a glowing die holds the merge, and tapping any other die merges it at once. Merges are still logged as explicit `PLANT` actions, so the server replay is unchanged.
  - *Auto-finish:* the garden ends the moment every goal is met. Unused rolls are worth 5 points each.
  - *💡 Hint:* a bounded weighted search from the current state (`solveFrom`, 4k nodes, about 70 ms per board here). It highlights the die and the ghost to roll into. It is not guaranteed optimal.
  - Trade-offs: an unwanted merge can block a route, so undo is the fix. Players can no longer keep growing after the goals are met.
- **Wildcard (face 1)** is implemented behind `wildcardEnabled`, and every shipped puzzle sets it to false.
- **Renderer**: DOM + SVG with CSS transforms (GDD-sanctioned fallback). Pixi can replace `Board.tsx` without touching rules.

## Open items

See [TRACKER.md](TRACKER.md) for what's left before submission and what still needs checking on Reddit.

## Special ground and the level pack (1–300)

All optional on `Puzzle`; puzzles without them play exactly as before (dailies and levels 1–30 have none).

- **Ice** (`iceCells`): a die that rolls onto ice keeps sliding the same way, on the same face, until the next cell is blocked, a die or a garden, or it reaches normal ground.
- **Mud** (`mudCells`): a die that lands in mud (or slides into it) is stuck for good: it can't roll, but it can still be planted. No die starts in mud.
- **Goo** (`fireCells` in the data, drawn as green chemical goo): a die that lands in goo (or slides into it) burns up (it chars, then pops) and the goo is used up, leaving a blast mark (`GameState.burned`), which is ordinary ground. No die starts in goo. (The data keeps the name `fireCells` so puzzles already stored on Reddit still load.)
- Ghost previews carry `burns` / `sticks` from `legalRolls`, so the board warns before a move.
- **Levels:** 31–90 ice · 91–150 mud (+ some ice) · 151–210 goo (+ some ice) · 211–300 two kinds (ice+mud / ice+goo / mud+goo, rotating), tiers 1→4. No puzzle ever has all three kinds; dailies from #9 pick none, one or two at random (seeded). Where there's ice, the verified solution slides; some goo levels' solutions burn a spare die on purpose. Regenerate with `GEN_LEVELS_FROM=30 GEN_LEVELS_TO=300 npx tsx tools/scripts/generate.ts` (deterministic: 31–90 came out identical when mud and fire were added); add more with a higher `GEN_LEVELS_TO`.
- **Generating** with special ground scrambles backwards exactly: for each die and direction it lists every cell from which one forward roll (slides, mud, goo included) lands where the die is, each checked with the engine; dice can't start in mud or goo; solutions are capped at 24 rolls.
- **Signatures** (`src/shared/puzzles/signature.ts`): `sp-` + 16 hex digits from the board size, rocks, ice, mud, goo, dice (position and turn) and goals, ignoring ids, titles and budget; the same for rotated or mirrored copies. The generator skips any candidate whose signature already exists, `npm run validate:catalog` prints each and fails on duplicates, and a test checks no two published puzzles match.
