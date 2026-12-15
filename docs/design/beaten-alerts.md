# "While you were away": beaten-score alerts (plan)

Status: **built.** Journey in 2.7; Endless in 2.8 (only passes that push you down from the top 10 count, a Scores board banner, and Play Endless that never throws away a saved run).

## What the player sees

**Example.** Nicole is #1 on stage 1-1 with 550. Dad posts 600. The next time Nicole opens the game, she sees this and the map changes:

1. **"While you were away…" card**: on the home screen, right after the game opens and before anything else.
   - A wobbling title, *"While you were away…"*, with a cheeky "dun-dun-DUN!" sting.
   - One row per beaten stage, newest first, showing at most 4 rows plus "and 2 more on the map":
     - **1-1 Sunny Shelf**: 👑 *Your crown was stolen!* Dad **600** vs your **550** · you're now #2 · **Get it back!**
     - **2-3 Dueling Peaks**: Nicole slipped past you: **1,712** vs your **1,697** · #2 → #3 · **Get it back!**
   - Each **Get it back!** starts that stage straight away. **Later** closes the card; the flags stay on the map.
   - Several passes on one stage show as one row: the best rival, plus "+1 more passed you".
2. **Skull flag on the map**: a little pirate flag, skull and crossbones, planted on each beaten stage and flapping gently.
   - A speech bubble from the rival rotates through friendly taunts, always with their name and score:
     - *"Beat me! Dad 600"*
     - *"Too slow! Dad 600"*
     - *"Come and get it! Dad 600"*
     - *"Mine now! 👑 Dad 600"* (when they took #1)
   - The **Journey** button on the home screen gets a small ☠ badge with the count (☠ 3).
3. **The stage sheet** (tap the stage) gets a banner: *☠ Dad beat your 550 with 600. 51 more takes it back!* (the target is their score + 1).
4. **Taking it back**: when your new best puts you back where you were (or higher), the result card cheers *"Revenge! You took back #1 from Dad"*. Next time you see the map, the flag gets yanked out and tumbles away with a pop.

Tone: playful rivalry, never mean. Taunts come from a short, curated list; there is no free text from other players beyond their (already-filtered) board name.

## How "beaten" is detected

There's no new server and no rules change. Everything runs in the game when it opens.

### What already exists

- Every Journey best is one Firestore doc per player per stage: `stages/{stage}_{uid}` with `uid, name, stage, score, stars, at` (server time).
- Players are anonymous accounts, one per device.
- Lists are capped at 100 docs per query, and a single-field index on `at` is automatic.

### The check, on each game open (throttled to once every 10 minutes)

1. **What changed?** One query: `stages where at > lastSeen, orderBy at, limit 100`, repeated for up to 3 pages. `lastSeen` is the newest `at` the device has seen. That is server time, so the phone's clock doesn't matter.
2. **Which of those matter to me?** Only posts by someone else, on a stage where *my* best is on the board, with a score above mine.
3. **Did they really pass me, or were they already above me?** Each stage keeps a small snapshot on the device: my rank and the uids above me, saved the last time I looked.
   - For each stage that matters, read its board once (the same top-50 read the map already does).
   - Compare it with the snapshot. Anyone above me now who wasn't before has **passed** me.
   - Save the new snapshot.
4. **Record the alert**: stage, rival name and score, my score, my rank before and after, and whether #1 was lost. The card and the flags read from these alerts.

**Baseline.** The first time the feature runs, and when I post a new best on a stage, the game snapshots that stage silently with no alert. So nobody gets a flood of "beaten" alerts for passes that happened before 2.7.

**Clearing a flag.** A flag is cleared when my rank on that stage is back to my rank before the pass, or better. That's checked whenever I post a new best there, or whenever that board is read: the map sheet, the result card, or the next check.

### Cost

On a typical open: one read for the change query, plus one board read (up to 50 docs) for each played stage that had activity. For a family-sized group that's well inside Firestore's free tier (50k reads a day).

### Code layout

- `net/beaten.ts`, new:
  - `checkBeaten()` runs the queries.
  - `diffBoard(snapshot, rows, me)` is pure, unit-tested logic: who passed me, my rank before and after, and whether the crown was lost.
  - It handles saving and loading alerts and snapshots in localStorage.
- `ui/awayCard.ts`, new: the "While you were away…" card.
- `ui/journeyMap.ts`: draws the skull flag and taunt bubble on beaten stage nodes, plus the yank-out animation.
- `ui/journey.ts`: the stage sheet banner.
- `ui/screens.ts`: the "Revenge!" line on the stage result card.
- `main.ts`:
  - run the check on open and when the game returns to the foreground;
  - show the card after cinematics and tips;
  - add the ☠ badge on the Journey button.
- `audio`: a short "dun-dun-DUN" sting, and a "pop" for the flag yank.

## Edge cases

| Case | Behaviour |
| --- | --- |
| Offline or no leaderboard | No check, no card; flags already recorded stay. |
| A best that isn't on the board yet (no name typed) | Not tracked until it's posted. |
| A rival renames | The alert shows their name at the time of the check. |
| Several passes on one stage | One row with the best rival, plus a "+N more" note. |
| Passed, then they're passed by a third player | That's still one alert for that stage, with the best rival shown. |
| New phone / cleared storage | New anonymous player, so no history, and no alerts until new bests are posted. |
| More than 300 changes since the last open | The first 3 pages are checked, and the rest wait for the next open. |
| I'm offline when I retake the lead | The flag clears from my local best straight away; the board catches up later. |

## Testing plan

- **Unit tests (vitest) for `diffBoard`:**
  - first baseline (no alerts);
  - one pass;
  - a pass of #1 (crown lost);
  - two passes;
  - someone already above me improving (no alert);
  - me retaking the lead (clears).
- **Rules tests:** unchanged; confirm the `at > x` query passes the existing `limit <= 100` rule.
- **Browser (Pixel 7):**
  - inject fake posts through a dev hook, then check the card, the flags, the badge, the sheet banner, and the Revenge line;
  - check the flag yank;
  - check reduced motion.
- **Live:** two devices, with you as Dad and Nicole's phone. Post a better score and reopen the other phone.

## Endless (built in 2.8)

- The same check against `scores where at > lastSeen`, for the speeds the player has runs on.
- "Passed" is judged against the player's best run on the **weekly** and **all-time** boards for that speed.
- It goes in the same card under an **Endless** heading, for example *"Dad passed your best Medium run on this week's board: 12,400 vs 11,950"*. **Play Endless** starts a run at that speed.
- There are no map flags, because Endless has no map; a ☠ badge goes on the Endless button instead.
- Weekly boards reset every Monday, so weekly alerts expire at the reset.

## Ideas for later (not in this plan)

- A **Rival of the week** on the home screen: the player who passed you most this week.
- **Challenge a friend**: share a link that opens a stage with "Beat my 600!".
- **Real push notifications** while the game is closed. This needs a server (Cloud Functions plus a notification service) and the player's permission.
