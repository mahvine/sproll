# SPROLL — Roll. Match. Grow.

A cozy daily dice-garden puzzle for Reddit, built on Devvit Web, for the Reddit × Devpost hackathon. Roll dice across a small grid, line up matching top faces and plant them into gardens. The design source of truth is the GDD (`docs/` is not in the repo yet).

## Status (MVP vertical slice)

| Area | State |
|---|---|
| Pure rules engine (roll, preview, match, plant, objectives, score, undo, replay) | ✅ `src/shared/engine`, unit-tested |
| Puzzle validation, witness replay, bounded solver | ✅ `src/shared/puzzles` |
| Offline generator: 14 daily gardens, all witness-verified | ✅ `tools/scripts` |
| Portrait React UI: icon-only, tap to roll, auto-merge, auto-finish, 💡 hint, keyboard, reduced motion | ✅ DOM/SVG renderer, placeholder art |
| Server: daily pick (UTC), save/resume, replay-verified submit, leaderboard, share-as-comment, daily post cron | ✅ written, **not yet run on Reddit** |
| PixiJS renderer, final art, sound, swipe, hints | ⏳ not started |

## Commands

```bash
npm install
npm test                    # vitest: engine, solver, catalog, server verification
npm run test:types          # tsc --build (client, server, shared, tests)
npm run lint
npm run build               # vite build -> dist/client, dist/server
npm run dev:local           # standalone browser dev at http://localhost:5199/game.html (offline practice, no Reddit)
npm run validate:catalog    # schema + witness replay for every published puzzle (add -- --solve for solver)
npm run generate            # regenerate catalog JSON + tools/witnesses.json (seeded, deterministic), then tune budgets
npm run tune:budgets        # re-tune roll budgets from a hint playthrough
npm run login               # devvit login
npm run dev                 # devvit playtest on a test subreddit
npm run deploy              # typecheck + lint + devvit upload
```

Node ≥ 22.6 works locally. The upstream template's CI uses Node 24.

## Layout

```
src/shared/engine/   types, orientation (24 rotations), rules, scoring, session/undo, replay
src/shared/puzzles/  validation, solver, daily selection, catalog.json
src/server/          Hono routes: /api/init, /api/draft, /api/submit, /api/leaderboard, /api/share
                     /internal/menu, /internal/triggers (on install), /internal/scheduler (daily post 00:05 UTC)
src/client/          game.html (the post itself, inline in the feed, 512px tall; expandable), app/ (React UI)
tools/scripts/       generate.ts, validate-catalog.ts; tools/witnesses.json (solutions, never sent to clients)
```

## Key decisions

- **Server never trusts the client.** It receives `{dailyId, rulesetVersion, actions}`, replays them through the same engine and derives the score and first-completion milestone itself. Logs are capped at `moveBudget + floor(dice/2) + 1` actions.
- **Daily puzzles are immutable.** The first request for a date stores the definition in Redis (`nx`), so later catalog edits can't change a published day. When the catalog runs out it cycles under a new daily ID, and the UI says it's a repeat.
- **Generation by reverse scrambling.** The generator builds a solved layout, applies random legal rolls, and keeps the reversed scramble as a witness that is replayed forward. On full 5×6 boards the exact solver hits its node limit and reports `UNKNOWN`, so `tune:budgets` then plays each board the way the client does (follow the 💡 hint, auto-merge, finish at goals). The budget is that roll count plus half again, with at least 4 spare (10–20 rolls today). The playthrough becomes the stored witness. Re-tuning only affects days not yet published.
- **Minimal, wordless play (deviates from GDD §5/§6, by request).** No tutorial, no Plant or Finish buttons, almost no text.
  - *Auto-merge:* when a roll completes an exact-size matching group that includes the rolled die, the group glows for 0.9 s and then plants itself. Tapping one of its dice during the glow holds it, meaning you want to keep rolling. Tapping any other die merges it at once. When a bigger cluster offers several subsets, the most compact footprint wins. Merges are still logged as explicit `PLANT` actions, so the server replay is unchanged.
  - *Auto-finish:* the garden ends the moment every goal is met. Unused rolls are worth 5 points each.
  - *💡 Hint:* a bounded weighted search from the current state (`solveFrom`, 4k nodes, about 70 ms per board here). It highlights the die and the ghost to roll into. It is not guaranteed optimal.
  - Trade-offs: an unwanted merge can block a route, so undo is the fix. Players can no longer keep growing after the goals are met.
- **Wildcard (face 1)** is implemented behind `wildcardEnabled`, and every shipped puzzle sets it to false.
- **Renderer**: DOM + SVG with CSS transforms (GDD-sanctioned fallback). Pixi can replace `Board.tsx` without touching rules.

## Open items

- Playtest on Reddit (`npm run dev`). Still unverified: `runAs: 'USER'` comments, Redis transaction conflict semantics, scheduler cron.
- Budget/scoring tuning, final art, name/trademark check, hackathon submission requirements.
