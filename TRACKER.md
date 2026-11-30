# SPROLL — Hackathon Submission Tracker

**Event:** [Reddit's Game of the Day Hackathon](https://redditgameofday2026.devpost.com/) (Devpost)
**Rules:** <https://redditgameofday2026.devpost.com/rules>. Re-read these before submitting. This tracker was built from search summaries because devpost.com was blocked in the build environment. Items marked ⚠️ were not confirmed against the official page.

## Key dates (Pacific Time)

| Date | What |
|---|---|
| Nov 11, 12:00 pm | Submission period opened |
| **Dec 8, 6:00 pm** | **Submission deadline** (= Dec 9, 02:00 UK) |
| Dec 9 – Dec 16 | Judging (judges play your demo post) |
| Dec 17, ~3:00 pm | Winners announced |

Prizes ⚠️: Best Daily Game $15k · Best Ported Daily Game $6k · honorable mentions (one prize per project).

---

## 1. Required for submission

- [x] App registered on Reddit's developer platform (`devvit init --force` → `play-sproll`)
- [ ] **Upload a real version**: `npm run deploy` (= `devvit upload`). A playtest build alone may not count as an uploaded app version.
- [ ] **Do NOT publish** during the event. Uploaded but unpublished (private) is allowed. Don't run `npm run launch`; it calls `devvit publish`.
- [ ] **App listing link** from developers.reddit.com (`https://developers.reddit.com/apps/play-sproll`, check the exact URL)
- [ ] **Public demo subreddit with < 200 members**, app installed, today's SPROLL post live and playable
  - [ ] Confirm the playtest subreddit is public, or create a dedicated one (e.g. r/sproll_demo)
  - [ ] Pin a "How to play" or welcome post (optional, helps judges)
- [ ] **Demo post link**: a post running the game in that subreddit
- [ ] **README in the app root that describes the game** ⚠️. The current README is developer-focused; add a player-facing section at the top (what it is, how to play, daily loop, scoring).
- [ ] **Devpost write-up**: inspiration, what it does, how we built it, challenges, accomplishments, what's next
- [ ] Optional ⚠️: demo video **under 1 minute**
- [ ] Optional: make the GitHub repo `mahvine/sproll` public and link it

## 2. Judging criteria → gaps

Judges score from the demo post, so the game must explain itself. Criteria are equally weighted ⚠️ (stage 1 is a pass/fail check on theme fit and Devvit usage).

### Delightful UX
- [x] **How-to-play card** (playtest feedback: players didn't know what to do): one screen, 2 picture steps, opens on the first visit and reopens from the **How to play?** button
- [x] **Wordless first-run guide**: a 👆 hand taps a suggested die, then its ghost, until the first roll. Tracked per account (`onboarded:{userId}`), local storage when logged out
- [x] **Synergy legend**: tap ✨ (top bar or result strip) to see the picture legend of bonus pairs and variety; earned rows light up
- [ ] Merge moment: a stronger sprout or celebration when a group merges; a celebration when the garden completes
- [ ] Consider a goal hint when a die's face matches no goal (e.g. dim goal chips that are already done)

### Polish (close to launch quality, follows Devvit rules)
- [x] **Faces turn with the die + corner leaf** (playtest feedback: two dice showing 6 rolled into different numbers, which felt random). Each die's face is drawn rotated the way it sits, with a small sprout in one corner, so same look = same roll (tested for all 24 orientations); ghosts are drawn the same way; How to play explains it. Replaces the edge numbers.
- [ ] Check with testers that the corner sprout is noticeable enough on phones
- [x] Finish celebration (petal/leaf burst, gardens hop), then a results card (score breakdown, best/rank, top 5, share, replay); ✕ shows the garden with a score strip
- [x] ✓ flies from each new goal garden to its goal chip; the chip pops when it lands
- [x] Livelier idle garden: swaying/nodding flowers, rustling trees, drifting pond waves and glints, falling cherry petals (off with Reduce Motion)
- [x] **Art pass v1** (original SVG cut-out set): paper dice with seed pips; 3 variants per plant; joined ground patches per garden (soil, moss, loam, petal carpet); pond with lily pads and reeds; mossy rocks; grass tufts and pebbles; hedge frame; leaf-pattern parchment
- [x] **Font**: Fredoka (OFL), bundled with the app
- [x] **Sound**: generative background music + roll/select/merge/goal/finish/bump/hint effects, all synthesised (no audio files); 🔊/🔇 toggle remembered per device
- [ ] Listen on real phones: music volume and mix, and whether the clack feels right
- [x] App icon (`assets/icon.png`, 1024², set as `marketingAssets.icon`) and share card (`assets/share.png`, 1200×630), rendered from the game art (`npm run render:marketing`)
- [ ] Upload `assets/share.png` to Reddit and paste its i.redd.it link into the app setting **Share image URL** (applies to new posts)
- [ ] Test inline in the feed on **iOS app, Android app, desktop web** (512px tall view, fullscreen expand)
- [ ] Check dark mode on Reddit (we force a parchment background; confirm it looks intentional)
- [ ] Logged-out viewer: game playable, ranking hidden gracefully
- [ ] Error and offline states (server error on init → currently falls back to the menu)
- [ ] Performance on a low-end Android (hint search runs in a Web Worker; confirm the worker loads in Reddit's webview)
- [ ] Review the [Devvit rules / content policy](https://developers.reddit.com/docs) for apps

### Reddit-y (community, own identity)
- [x] Comments attributed to the app account (playtest / before Reddit approval) get the player's name added: `🌱 **u/name**'s garden`
- [ ] Ask Reddit/Devvit (r/Devvit, Discord) whether hackathon apps can get user-action approval so comments come from the player during judging
- [x] Player flair shows their latest daily result and play streak (e.g. `🌿 SPROLL #12 ★295 · 🔥3`) next to their name on every comment, like other daily games
- [ ] Verify on Reddit: the app may need flair permission, and user flair must be enabled in the subreddit settings for flair to show
- [x] Results card remembers your posted comment (shows 'Posted · View'); asks again only if you beat the posted score
- [ ] **Verify share-as-comment** (`runAs: 'USER'`; needs `permissions.reddit.asUser: ["SUBMIT_COMMENT"]`, added) works on Reddit and that the spoiler rows render; it needs user consent/permissions, and falls back to clipboard if not
- [x] Wordle-style share: ↗ posts a comment as the player with a header and an emoji garden grid, each row hidden in a `>!spoiler!<`. One comment per day unless the score improves; clipboard fallback
- [ ] Leaderboard visible from the post and checked with several accounts (ties share rank)
- [ ] Ideas: daily "garden of the day" comment pinned by the app; streaks; community vote on a featured garden

### Daily content (fresh, recurring)
- [x] Server picks one puzzle per UTC day; a day's puzzle is frozen once published
- [x] Cron creates the daily post at 00:05 UTC (`devvit.json` scheduler)
- [x] **Catalog covers judging**: 49 puzzles (7 weeks from Nov 29), so no repeats until mid-January
- [x] **Weekly difficulty curve**: 🌱 Mon–Tue · 🌿 Wed–Thu · 🌳 Fri–Sat (mushrooms) · 🌸 Sun (cherry grove); tight budgets (+3/+2/+1/+1 rolls)
- [ ] Playtest the hard days (🌳/🌸) to check they're fair (the 💡 hint is guaranteed to finish from the start; off-path it falls back to a search)
- [ ] Verify the scheduler actually fires on Reddit (check the post appears at 00:05 UTC)
- [ ] Decide `LAUNCH_DATE` for the judging period (judges will see "#N"; consider day #1 on Dec 9)

## 2b. Playtest levels

- [x] 30-level practice pack (`levels.json`): 1–8 🌱, 9–16 🌿, 17–24 🌳, 25–30 🌸; separate from the dailies
- [x] Mod menu **"SPROLL: post a level"** → form (level 1–30) → a post that opens that level, with its own leaderboard and saves
- [x] 💡 hint follows each puzzle's verified solution while the player is on its path, so following it from the start always finishes (budgets stay tight)
- [ ] Post a spread of levels (e.g. 1, 5, 10, 18, 26) and collect feedback per level
- [ ] Decide whether levels stay after the hackathon (an extra mode) or are playtest-only

## 3. Verify on Reddit (written but not yet exercised there)

- [ ] Draft save/resume across reload
- [ ] Finished daily reopens to the garden and result (new; finish one fresh run to test)
- [ ] Submission verification and personal best update; concurrent submits (Redis `watch/multi`)
- [ ] Leaderboard pagination and limits with many users
- [ ] Rate limiting doesn't block normal play
- [ ] Mod menu items "SPROLL: post today's garden" and "SPROLL: post a level" work and are idempotent (re-posting opens the existing post)
- [ ] App install trigger creates the first post

## 4. Nice to have (from GDD, deferred)

- [ ] Pixi renderer (current DOM/SVG renderer may be good enough; measure first)
- [ ] Minimalist leaderboard (fewest rolls to complete; `firstCompletionMoves` is already computed server-side)
- [ ] Swipe to roll
- [ ] Wildcard rule (implemented, off on every puzzle)
- [ ] "Keep growing after goals" mode (removed when finishing became automatic)

## 5. Done so far

- [x] Pure deterministic engine plus tests (38 passing)
- [x] 14 verified daily puzzles; solver; generator; budget tuning
- [x] Wordless UI: auto-merge, auto-finish, 💡 hint, undo, restart
- [x] Inline post (no splash), finished-garden view, leaderboard, share
- [x] Server: verified submissions, best result, rank, draft, daily post cron

- [ ] Add the `DEVVIT_AUTH_TOKEN` secret so pushes to `main` upload automatically (see README → Automatic deploys)

## Submission-day checklist (Dec 8)

1. `npm test && npm run test:types && npm run lint && npm run validate:catalog`
2. `npm run deploy` (upload, not publish)
3. Open the demo subreddit and confirm today's post loads and plays on mobile and desktop
4. Fill in Devpost: app listing link, demo post link, description, (video), (repo)
5. Submit before **6:00 pm PT** (02:00 UK, Dec 9). Leave buffer.
