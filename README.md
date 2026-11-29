# SPROLL — Roll. Match. Grow.

A cozy daily dice-garden puzzle for Reddit, built on Devvit Web, for the Reddit × Devpost hackathon. Roll dice across a small grid, line up matching top faces and plant them into gardens. The design source of truth is the GDD (`docs/` is not in the repo yet).

## Status (MVP vertical slice)

| Area | State |
|---|---|
| Pure rules engine (roll, preview, match, plant, objectives, score, undo, replay) | ✅ `src/shared/engine`, unit-tested |
| Puzzle validation, witness replay, bounded solver | ✅ `src/shared/puzzles` |
| Offline generator: 3 tutorial lessons + 14 daily gardens, all witness-verified | ✅ `tools/scripts` |
| Portrait React UI (tap controls, ghost previews, plant mode, keyboard, reduced motion) | ✅ DOM/SVG renderer, placeholder art |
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
npm run generate            # regenerate tutorial/catalog JSON + tools/witnesses.json (seeded, deterministic)
npm run login               # devvit login
npm run dev                 # devvit playtest on a test subreddit
npm run deploy              # typecheck + lint + devvit upload
```

Node ≥ 22.6 works locally. The upstream template's CI uses Node 24.

## Layout

```
src/shared/engine/   types, orientation (24 rotations), rules, scoring, session/undo, replay
src/shared/puzzles/  validation, solver, daily selection, catalog.json, tutorial.json
src/server/          Hono routes: /api/init, /api/draft, /api/submit, /api/leaderboard, /api/share
                     /internal/menu, /internal/triggers (on install), /internal/scheduler (daily post 00:05 UTC)
src/client/          game.html (expanded view), splash.html (feed view), app/ (React UI)
tools/scripts/       generate.ts, validate-catalog.ts; tools/witnesses.json (solutions, never sent to clients)
```

## Key decisions

- **Server never trusts the client.** It receives `{dailyId, rulesetVersion, actions}`, replays them through the same engine and derives the score and first-completion milestone itself. Logs are capped at `moveBudget + floor(dice/2) + 1` actions.
- **Daily puzzles are immutable.** The first request for a date stores the definition in Redis (`nx`), so later catalog edits can't change a published day. When the catalog runs out it cycles under a new daily ID, and the UI says it's a repeat.
- **Generation by reverse scrambling.** The generator builds a solved layout, applies random legal rolls, and keeps the reversed scramble as a witness that is replayed forward. The exact solver proves optimality on tutorials. On full 5×6 boards it hits its node limit and reports `UNKNOWN`, so daily budgets are the witness length + 8. That is generous, and playtesting should tighten it.
- **Wildcard (face 1)** is implemented behind `wildcardEnabled`, and every shipped puzzle sets it to false.
- **Renderer**: DOM + SVG with CSS transforms (GDD-sanctioned fallback). Pixi can replace `Board.tsx` without touching rules.

## Open items

- Playtest on Reddit (`npm run dev`). Still unverified: `runAs: 'USER'` comments, Redis transaction conflict semantics, scheduler cron.
- Budget/scoring tuning, final art, name/trademark check, hackathon submission requirements.
