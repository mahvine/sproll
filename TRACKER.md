# SPROLL — Hackathon Submission Tracker

**Event:** [Reddit's Game of the Day Hackathon](https://redditgameofday2026.devpost.com/) (Devpost)
**Rules:** <https://redditgameofday2026.devpost.com/rules>. Re-read before submitting. Items marked ⚠️ come from search summaries (devpost.com was blocked in the build environment) and were not confirmed on the official page.

> **Submit, don't publish.** For the hackathon you *submit on Devpost* with links to your uploaded app and a demo post. Do **not** run `devvit publish` / `npm run launch` during the event ⚠️; an uploaded, unpublished app is allowed.

## Key dates (Pacific Time)

| Date | What |
|---|---|
| **Dec 8, 6:00 pm** | **Submission deadline** (= Dec 9, 02:00 UK) |
| Dec 9 – Dec 16 | Judging (judges play your demo post) |
| Dec 17, ~3:00 pm | Winners announced |

Judging ⚠️: equally weighted **Delightful UX · Polish · Reddit-y · Daily content**, after a pass/fail check that it fits the theme and uses Devvit.

---

> ✅ **Submitted on Devpost** (Dec 2): https://devpost.com/software/sproll

## 1. Before submitting (kept for reference)

- [ ] **Demo subreddit**: public, **fewer than 200 members**, app installed, today's post live. Create e.g. r/sproll_demo (cleaner for judges than the playtest sub) and install the app there:
  `npx devvit install r/sproll_demo`, or set the repo **variable** `DEVVIT_SUBREDDIT=sproll_demo` so every push updates it
- [ ] **Demo post link**: open the subreddit menu → "SPROLL: post today's garden", copy the post URL
- [ ] **App listing link**: `https://developers.reddit.com/apps/play-sproll` (confirm the exact URL)
- [x] **README.md** (shown on the app page): just How to play + Scoring; developer notes moved to DEVELOPMENT.md
- [ ] **Devpost write-up**: drafted in `DEVPOST.md` (paste each section into Devpost; fill in the demo post link)
- [ ] **Decide `LAUNCH_DATE`** (`src/shared/puzzles/daily.ts`): judges see "#N". Today day #1 is Nov 29, so on Dec 9 they'd see #11. Keep, or move day #1 closer to judging. *One-line change.*
- [ ] Optional ⚠️: demo video **under 1 minute**
- [ ] Optional: make the GitHub repo public and link it on Devpost

## 2. Should verify on Reddit before submitting

Written and tested in the browser, but not yet confirmed on Reddit itself.

- [ ] **Play on phones**: iOS and Android Reddit apps plus desktop (inline 512 px view, fullscreen expand, sound, the corner sprout's visibility)
- [ ] **Dark mode**: the post forces a parchment background; check it looks intentional
- [ ] **Logged-out viewer**: game playable, ranking hidden gracefully
- [ ] **Post comment**: works, inline one-line answer to a playful question, 7 random emoji + a type-your-own slot (any single emoji), posts the emoji + the player's own words (links refused), and app-attributed comments start with `🌱 **u/name**'s garden`
- [ ] **Daily post cron** fires at 00:05 UTC
- [ ] **Leaderboard** with several accounts (ties share rank; percentile view from 30 players)
- [ ] **Save and resume**: mid-round refresh resumes; a finished daily reopens to its garden and results without re-asking to comment
- [ ] **Share image**: upload `assets/share.png` to Reddit and paste its i.redd.it link into the app setting **Share image URL** (applies to new posts)
- [ ] **Hint worker** loads inside Reddit's webview (falls back to the main thread if not)
- [ ] **Results-card extra button** on a phone: 🤝 Challenge a friend opens the share sheet (Messenger/Viber), the link opens with the challenge toast and a 'You beat u/x' line; 🔔 Subscribe (**turned off**: `SUBSCRIBE_ENABLED` in Results.tsx; the rotating button is Challenge / Previous for now): Reddit currently refuses it ("permission not granted for subscribe to subreddit") until the app's user actions are approved; the button then opens the subreddit so the player can tap Join
- [ ] Ask in r/Devvit or the Devvit Discord whether hackathon apps can get user-action approval, so comments come from the player during judging
- [ ] Playtest the hard days (🌳 Fri–Sat, 🌸 Sun) and a spread of levels (e.g. 1, 5, 10, 18, 26) for fairness

## 3. Done

**Game**
- [x] Deterministic rules engine: real 3D die orientation, roll previews, exact-size auto-merge, objectives, scoring, replay verification
- [x] Wordless play: tap a die, tap a ghost; groups merge on their own; finish at goals; 💡 hint; undo (takes back a merge with its roll); restart
- [x] Faces turn with the die, with a corner sprout, so dice that look the same roll the same (playtest feedback)
- [x] 49 daily puzzles (no repeats until mid-January) on a weekly curve: 🌱 Mon–Tue · 🌿 Wed–Thu · 🌳 Fri–Sat · 🌸 Sun; tight budgets
- [x] Special ground in dailies from #9 (Dec 7), picked at random per day (seeded): ~⅓ plain, ice, mud, mixes; goo only Wed–Sun; #9 ice and #11 mud fixed (#1–#8 unchanged); levels 31–300 ramp ice → mud → goo → all
- [x] 💡 hint guaranteed to finish every board from the start (follows each puzzle's verified solution)
- [x] 30-level practice pack; mod menu "SPROLL: post a level"

**Onboarding and UX**
- [x] One-page How to play (auto on first visit, "How to play?" button); 👆 guide hand for the first roll
- [x] ✨ synergy legend; goal chips match the board art; difficulty badge; 🎲 / ✨ / ★ HUD
- [x] Effects: merge glow, sprout, ✓ flies to its goal chip, finish celebration, idle garden animation (respects Reduce Motion)
- [x] Results: the live board zooms into a wooden frame under a "Garden complete" ribbon; emoji first, then a one-line answer; score stays in the bar under the board; 🏆 opens standings (top 5, or **percentile view from 30 players**)

**Art and sound**
- [x] Original cut-out SVG art set: paper dice with seed pips, joined garden patches, pond with lily pads, hedge-framed board
- [x] Fredoka font (bundled); app icon and share card (`npm run render:marketing`)
- [x] Generative background music and synthesized sound effects (no audio files); 🔊/🔇 toggle

**Reddit-y**
- [x] Inline post (no splash); daily post cron at 00:05 UTC; mod menu items
- [x] Server-verified scores, personal best, leaderboard, save and resume, finished garden restored on return
- [x] One rotating button after answering: 🤝 Challenge a friend (share sheet + challenge link) · ◀ Try garden #N (nearest unfinished of the last 3); 🔔 Subscribe is built but turned off
- [x] Post comment: 50 honest rotating prompts; only right after finishing; remembers what was posted; leftover-dice emoji that sprouts live; emoji grid is a tap-the-score clipboard easter egg; names the player if Reddit attributes it to the app
- [x] Play streak on the results card (score flair was tried and removed: one flair can't match each day's comments)

**Engineering**
- [x] 135 automated tests; puzzle validator (79/79 valid)
- [x] Phone performance: shadows in the SVG art, idle loops pause during moves, automatic lite mode on slow devices
- [x] Auto-deploy: every push to `main` checks, builds, uploads to Reddit and installs on r/play_sproll_dev (or `DEVVIT_SUBREDDIT`)

## 4. Nice to have (after the hackathon)

- [ ] Minimalist leaderboard (fewest rolls; `firstCompletionMoves` is already computed server-side)
- [ ] Swipe to roll
- [ ] Wildcard rule (implemented, off on every puzzle)
- [ ] "Keep growing after goals" mode
- [ ] Daily "garden of the day" comment pinned by the app; community vote on a featured garden
- [ ] Pixi renderer (only if phones struggle; measure first)

## Submission-day checklist (Dec 8)

1. Push the final code to `main`, then check the **Deploy to Reddit** run is green (tests, puzzle check, upload)
2. Open the demo subreddit; confirm today's post loads and plays on mobile and desktop
3. Fill in Devpost: app listing link, demo post link, write-up, (video), (repo)
4. Submit before **6:00 pm PT** (02:00 UK, Dec 9). Leave a buffer.
