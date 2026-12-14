# Jelly Jar: single-player design and UX review

*December 2026, at version 1.50. Solo only; versus is out of scope.*

**Goals for this review:**
- Give players reasons to come back daily.
- Make every minute of play fun.
- Fit short phone sessions.

**Audience:** both casual players and puzzle fans.

**Constraints:** no ads or purchases. Anything else is open, including the core rules.

---

## The short version

Jelly Jar's feel is already strong: the controls, the speed curve, the juice, the audio and the characters. What it lacks is **structure around the play**. There are three problems:

1. **Losing always sends you back to Level 1.**
2. **There's no reason to open the game today rather than tomorrow.**
3. **Players have little information to plan with**, so chains, the heart of the genre, happen more often than they're built.

The three core changes:

| # | Change | Fixes | Effort |
|---|---|---|---|
| 1 | **Journey mode**: Levels as a map of stages with 1–3 stars and replay, alongside today's Endless run, which gets lap checkpoints | Losing an hour of progress to one overflow; the dull Levels 1–3 on every run; no sense of mastery | Large |
| 2 | **The Daily Jar**: one seeded level a day, the same for everyone, with a daily board, a streak and a cosmetic collection | No reason to come back daily | Medium (seeds, the board and cosmetics already exist) |
| 3 | **Make every Drop a readable decision**: a two-Drop preview, landing preview on while learning, and points that show where they came from | Chains feel like luck; scoring is invisible; new players don't see their landing spot | Small to medium |

After those come smaller mechanic changes (Part 3) and UX fixes (Part 4), each with its reasoning.

---

## Part 1: What already works (keep it)

- **Controls.** Grab-and-drag, tap to turn and the held ⤓ suit one-handed portrait play better than most phone ports of the genre. Vertical finger motion is ignored, which prevents accidental drops, and few games get that right.
- **The speed curve (1.45).** Gravity resets each level, rises every 10 Drops and has a spawn hover. That is the classic falling-pill rhythm (NES Dr. Mario speeds up every 10 capsules and resets each level), tuned for phones.
- **Personality.** Moods, the last Jelly's taunt, the final bow and the Toon Blobs give the board the kind of character that makes casual players care about a puzzle. Most competitors are sterile by comparison.
- **Sugar Rush as a player-triggered power.** It has the same shape as Tetris Effect's Zone: fill a meter by clearing, then choose when to spend it. Its developers say Zone was meant to keep novices alive longer *and* let veterans pull off big combos. Rush already does the first; Part 3 suggests how it can do the second.
- **Deterministic seeds.** The same seed gives the same board and Drops. This is the technical key to a Daily Jar (core change 2) and to fair stage scores.

---

## Part 2: How it compares

| | NES Dr. Mario | Dr. Mario World (mobile) | Puyo Puyo | Tetris (guideline / Effect) | Casual match-3 (Candy Crush style) | **Jelly Jar today** |
|---|---|---|---|---|---|---|
| Structure | Pick virus level and speed, then clear | Stage map, a capsule budget per stage, stars | Story / endless | Marathon, sprint, Journey | Level map, limited moves, 1–3 stars | Endless run from Level 1 |
| What a loss costs | Retry that level | Retry that stage | Retry | Retry the mode | Retry the level | **The whole run** |
| Daily hook | None | Events, stamina | Varies | Varies by version | Daily rewards, events | **None** |
| Planning information | 1 next | 1 next | 2 next (pairs) | 5–6 next, hold, landing preview on by default | The whole board | **1 next, landing preview off by default** |
| Depth driver | Clearing order | Clearing efficiency | **Building chains** | Line setups, spins | Special pieces | Chains + Toon Blobs + Rush |
| Score legibility | On screen | Stars | Chain counter | Action text and points | Points float from pieces | Running total only |

**Takeaways:**
- Every successful game in this family lets you **retry the unit you lost**, not the whole run.
- The ones that keep people playing daily give them **a reason tied to today**.
- Puyo Puyo, the deepest chain game, shows the next **two** pieces, because chains are *planned*. The common analysis is that the core pleasure is predicting what falls after a color clears. You can only plan that with enough information.

---

## Part 3: The three core changes

### Core change 1: Journey mode, plus checkpoints for Endless

**Today:**
- Every run starts at Level 1 (4 Jellies, about 30 seconds of play).
- One overflow at Level 14 ends the run for good.

The design pays the same cost twice:
- **Casual players** lose their progress and replay trivial levels to get back. That's the biggest drop-off risk in the game.
- **Skilled players** spend the first minutes of every run on levels that test nothing.

**Proposal: two modes from Play.**

- **Journey: Levels 1–30 as a stage map.**
  - Each stage is a fixed seeded board with the current level's rules.
  - Clearing it unlocks the next stage.
  - Losing retries *that stage* at once (one tap).
  - **Stars:** ★ for clearing. ★★ for clearing within a Drop *par*, set from the seed, roughly a skilled player's Drop count + 30%. ★★★ for clearing under par *and* making a 3-chain or better.
  - Stars unlock the cosmetics in core change 2, and the stage map is a visible record of mastery.
  - Toon Blobs and Rush work as they do now.
- **Endless: today's run, with lap checkpoints.**
  - Once you've reached a lap (Level 11, 21, …), you can start a new run from that lap's first level. The score banked to that point is set to the lap's average, so the boards stay comparable.
  - The leaderboard keeps one board per starting lap, or counts runs from the lap only (simplest).
  - This mirrors Dr. Mario's virus-level select, and skilled players skip the warm-up.

**Why it's worth the size:**
- It fixes both the session-flow and the minute-to-minute goals.
- Journey stages are short, self-contained and easy to stop at: the right unit for a 3-minute phone session.
- Stars turn "I won" into "I won *well*", which is what keeps puzzle players replaying.

**Builds on:** seeded `levelgen`, `Game.snapshot()`, the stage themes, and the run save (`RunSave`).

**Risk:**
- Two modes split the menu. Keep **Play** as the main button, opening Journey at your next stage, with Endless as a second button.
- Set pars by simulation (the deterministic core can run a simple bot), not by hand.

### Core change 2: The Daily Jar

**Today:** the only reason to come back is to try to beat a score. Nothing changes from day to day.

**Proposal:**
- **One level a day**, seeded by the date (for example `seed = hash("2026-12-13")`) and the same for every player. It's a mid-game board at Medium speed, with one Toon Blob dealt.
- **One scored attempt**, then unlimited practice on the same board (practice doesn't post). One scored try makes it an *event*, and practice keeps it friendly.
- **Daily board:** the World leaderboard gets a **Today** tab. It already has This week and All time per speed, so this is one more key.
- **Streak:** a flame on the home screen with the day count. Small rewards grow over 7 days (Day 7 is a cosmetic). A missed day dents the streak rather than wiping it: the count goes back to the start of the current week rather than to zero.
- **Cosmetic collection (no purchases):**
  - Jelly accessories: the Santa hat code already handles hats that travel with a Jelly, squash and are saved.
  - Jar rims and glass tints.
  - Lolli wrappers.
  - Earned through streak days and Journey stars, and shown on the World podium next to your name.
- **Share card:** "Daily Jar #47 · cleared in 31 Drops · 4-chain 🔥". The scores share sheet already exists. It's the "share your daily puzzle" loop that word games use so well.

**Why:**
- It fixes the come-back-daily goal directly.
- The retention material is consistent: small, frequent rewards that grow with the streak and a long-term collection beat plain login gifts.
- Explicit daily goals beat empty check-ins.
- Determinism means fairness costs nothing.

**Builds on:**
- `Game` seeds.
- `net/leaderboard.ts` (Firestore, weekly reset logic).
- `Cell.hat` / `santaHat` (cosmetic drawing).
- `RunSave`-style local storage.

**Risk:**
- A streak that feels like a chore. Keep the daily level short (about 2–3 minutes) and never punish a missed day harshly.
- Time zones: use the player's local date for the streak and the UTC date for the board.

### Core change 3: Make every Drop a readable decision

**Today:**
- One Next preview.
- The landing preview is an opt-in setting (`ghost: false` by default).
- Points appear only as a running total.

Chains are the deepest thing in the game, and the scoring rewards them steeply (Jelly points double with each Jelly popped in the same cycle, up to ×32). But a player can see neither what's coming nor what earned the points.

**Proposal:**
- **Two-Drop preview:** a smaller second pill behind NEXT (Puyo Puyo's standard).
  - Planning one move ahead is what turns lucky chains into built ones, and a second preview makes that possible.
  - It costs little to show: the queue is seeded and already known.
- **Landing preview on by default for Levels 1–4 and the first Journey stages**, then left to the setting.
  - Guideline Tetris ships with it on.
  - New players misjudge landings on a stretched portrait jar, and it costs veterans nothing.
- **Points that show where they came from:**
  - Each popped Jelly floats its points ("+400 ×4") from the cell, in the chain step's color.
  - The chain label shows the multiplier.
  - Casual games teach scoring this way: points rise from the pieces that earned them.
  - Without it, players can't learn that popping three Jellies in one chain scores far more than popping them one at a time.
- **Chain potential hint (optional, Journey's early stages only):** when the Drop you're holding would set off a chain where it lands, the landing preview gets a faint ring. Turn it off after Level 5.

**Why:** it fixes the minute-to-minute goal. The game's depth is already there; this lets players *see* it. Puzzle fans get a planning tool and casual players get feedback, and nothing about the rules changes.

**Builds on:** the `DropQueue` (peek at the next two), the existing ghost drawing, `fx.wordPopup` / popups.

**Risk:** a second preview makes the strip busier. Draw it at about 60% size, dimmed, inside the existing Next box.

---

## Part 4: Changes to the current mechanics

These are ordered by impact for effort. Each is independent of the core changes unless noted.

### 4.1 Last-Jelly mercy: fix the hunt at the end of a level

**Problem.** The genre has a known dull spot: the last one or two viruses (here, Jellies) sit under a stack, and the player waits for the right color while the board fills. Jelly Jar has made that moment dramatic (glow, taunt, bow), but mechanically it can still drag. The randomizer only limits repeats (at most 3 identical in a row) and doesn't help.

**Proposal.** When 2 or fewer Jellies are left, and none of the last 4 Drops contained a remaining Jelly's color, the next Drop is guaranteed to contain one of those colors. It's invisible and deterministic, so seeds stay fair.

**Why:** it keeps the finale tense rather than tedious. Players never notice mercy; they only notice when it's missing.

### 4.2 Efficiency scoring: a level-clear bonus

**Problem.** Score comes only from popping Jellies (plus 200 for a Toon). Clearing a level fast, or cleanly, earns nothing, so the only skill that's scored is chaining.

**Proposal.**
- On clearing a level, add **Drops under par × 50 × speed multiplier**, plus a **Clean jar** bonus if nothing is left in the bottom 4 rows.
- Show it on the level-clear card as a three-line breakdown: Jellies, Speed bonus, Clean jar.

**Why:** it gives skilled players a second axis (tempo) besides chains, and it feeds the Journey stars directly. Dr. Mario World's capsule budget is the same idea made into a hard limit; a bonus is the friendlier form.

### 4.3 Sugar Rush: give it a payoff, not just a slowdown

**Today:** 3-in-a-row pops, gravity at 60%, double score. It's mostly a safety valve.

**Proposal: Sugar Crash.**
- When a Rush ends, everything popped during it is counted ("12 pops!"), and a final bonus scales with it: 50 × pops², capped.
- Lolli "crashes" with a happy sugar-slump animation.

**Why:**
- This is the second half of Tetris Effect's Zone design: the timed power ends in a big, visible cash-out, which is what makes skilled players *plan* their Zone.
- Today the best Rush strategy is "use it when in trouble". With a payoff it becomes "set up the board, then Rush", which is a decision.
- It keeps the safety-valve use for casual players.

### 4.4 Toon Blobs: let the player steer the parachute

**Today:** an earned blob lands in the shortest column, picked by the game, and you then build around it.

**Proposal.** The blob comes down under its parachute slowly (about 2 s), and the player can drag it left or right like a Drop. It lands where they choose, and the next Drop waits.

**Why:**
- Agency. The best moment in the genre is the "eureka" of seeing a big combo coming. Placing your own bomb next to a cluster is that moment.
- Being handed a blob in a corner isn't.
- It also makes the third Toon (1.47) feel earned rather than random.

**Risk:** it's slower. Keep auto-placement if the player doesn't touch it within the 2 s.

### 4.5 One rescue per run

**Problem.** In Endless, an overflow is final. For the casual half of the audience, that's the harshest moment in the game.

**Proposal.**
- Once per run, when the jar overflows, Lolli offers **Sugar Shake**: the top 3 rows of loose halves melt away (Jellies stay) and play resumes.
- It's free and once per run for everyone, so the boards stay fair.
- Journey doesn't need it, because it retries the stage.

**Why:** a near-miss followed by a second chance is one of the strongest "one more go" moments in mobile games. Without purchases it's pure goodwill, and nobody can buy an advantage.

### 4.6 Skippable cinematics after the first time

**Today:** a level change runs the final bow (1.6 s plus the ghost), the result card, the stage card (1.9 s) and the intro pop-in (up to about 1.5 s). They're delightful the first ten times.

**Proposal.** After a player has seen each once, a tap anywhere skips the rest of the current one (bow, card, intro). It's never automatic.

**Why:** in short sessions, the share of time spent *playing* matters. Players who skip are telling you something; players who don't, keep the show.

### 4.7 Smaller notes on the mechanics

- **Endless start levels:** covered by checkpoints (core change 1). If those wait, at least start Endless at Level 3; Levels 1–2 teach nothing a second time.
- **Lines with no Jelly score 0:** that's fine and keeps the focus on Jellies. Don't change it.
- **Rush recharge (20 Drops) and 3 Toons a level:** recently tuned and feeling right. Leave them until Journey pars exist to measure against.
- **Hold / stash piece:** *not* recommended. Falling-pill games (Dr. Mario, Puyo Puyo) leave it out on purpose, and with a two-Drop preview it would make planning trivial.

---

## Part 5: UI / UX notes

1. **Thumb reach for Drop.** The Drop button sits at the jar's top-right corner, the hardest spot to reach on a tall phone held in one hand. Offer a **flick down** gesture as an opt-in: a fast downward swipe of more than about 1.5 cells within 150 ms does a hard drop. Normal vertical drift is still ignored, so the accident-proofing stays.
2. **Retry is the main button on a loss.** In Journey the result card's main button should be **Retry**, one tap, with no Get ready card. Fail fast, retry fast is the most consistent rule in mobile puzzle design.
3. **An interactive first level.** The How to play comic is charming, but it's read, not played. Make Level 1 for first-time players a guided board: the landing preview on, a pulsing target column, then "now you try". Show the comic afterwards as a reference.
4. **A "Calmer effects" setting** (separate from the system's reduced motion). It turns down screen shake, confetti density and the rainbow rim. There is a lot of juice, and some players, including puzzle fans chasing high levels, want the board quieter. 1.49's calmer Rush showed the appetite for this.
5. **A home screen with a reason.** Once the Daily Jar exists, home shows three things: **Continue / Play** (Journey), **Daily Jar** with the streak flame and today's state (done ✓ / not yet), and Endless. Right now home is one Play button and a multiplayer button, so there's nothing to *check*.
6. **Pause discoverability.** The score card doubles as the pause button (with a ❚❚ pill). That's fine, but the first time a player pauses, show a "Paused, tap ❚❚ any time" tip, so players learn it's always there.

---

## Part 6: Suggested order

| Order | Item | Why then | Size |
|---|---|---|---|
| 1 | Two-Drop preview, landing preview on early, points from pieces (core change 3) | Quick, low-risk, improves every minute of play | S–M |
| 2 | Last-Jelly mercy (4.1), skippable cinematics (4.6) | Small fixes to the two slowest moments | S |
| 3 | Daily Jar + streak + first cosmetics (core change 2) | The biggest retention lever, mostly existing parts | M |
| 4 | Efficiency bonus (4.2) → Journey + stars + checkpoints (core change 1) | Pars from 4.2 feed the stars; the largest piece of work | L |
| 5 | Sugar Crash (4.3), steerable Toons (4.4), rescue (4.5) | Depth and goodwill once structure exists to measure them | M |

Each step can ship on its own as a numbered release.

---

## Sources

- Dr. Mario World stage structure (capsule budgets, stars, objectives): [MarioWiki: Dr. Mario World](https://www.mariowiki.com/Dr._Mario_World), [World 1](https://mariowiki.com/World_1_(Dr._Mario_World)), [Clinic Events](https://www.mariowiki.com/List_of_Clinic_Events_in_Dr._Mario_World)
- Tetris Effect's Zone (a player-triggered meter, built for both novices and veterans): [PlayStation Blog](https://blog.playstation.com/2018/06/25/tetris-effect-adds-a-new-strategic-layer-to-the-decades-old-game-and-it-works/), [Prima Games](https://primagames.com/tips/how-zone-mechanic-works-tetris-effect-connected), [Tetris Effect on Wikipedia](https://www.Wikipedia.org/wiki/Tetris_Effect)
- Chain planning as the core pleasure (Puyo Puyo): [Puyo Puyo vs Tetris: chains and attacks](https://skdesu.com/en/puyo-puyo-japanese-tetris/), [Game Developer: The design of combos and chains](https://gamedeveloper.com/design/the-design-of-combos-and-chains), [Game Developer: The four stages of puzzle game mastery](https://gamedeveloper.com/design/the-four-stages-of-puzzle-game-mastery), [Puyo Puyo on Wikipedia](https://en.wikipedia.org/wiki/Puyo_Puyo)
- Retention, daily missions and streaks: [Google Play: Understanding games that retain](https://medium.com/googleplaydev/understanding-games-that-retain-1847b16c86a7), [Deconstructor of Fun: Daily missions in puzzles](https://www.deconstructoroffun.com/blog/2024/9/23/daily-missions-in-puzzles-why-should-we-see-them-more-often), [ironSource: Retention framework](https://medium.com/ironsource-levelup/retention-framework-keep-your-players-forever-43fa60298abf), [Pushwoosh: retention strategies](https://www.pushwoosh.com/blog/user-retention-strategies-mobile-games/)
- NES Dr. Mario speed-up every 10 capsules: already cited in the README's *Speed crunch* entry (1.40).

---

## Decisions (follow-up, December 2026)

- **The taunt is removed:** the last Jelly no longer speaks during play (no banner, no bubble, no voice, no hop). The sting, glow and nervous look stay. The final bow stays in full, including its "last words" line, since play is stopped then.
- **Second preview:** done, layout A (stacked). The Next box shows the Drop after next underneath, smaller and dimmed, in portrait and landscape. The other mock layouts were side by side (B) and a tag hanging under the box (C).
- **Journey:**
  - **Layout:** 10 worlds × 3 stages (1-1 … 10-3), one per existing theme, each world built around one idea (basics, chains, Sugar Rush, Toon Blobs, …).
  - **Difficulty within a world:** x-1 easy, x-2 harder, x-3 a special stage with a twist.
  - **Stars:** 1–3 per stage from three score targets, Overcooked-style, with star totals opening later worlds.
  - **Speed:** set by each stage, not by the player.
  - **Map:** a vertical, scrolling cartoon map with a candy road through 10 themed islands. Stage jars show their stars, your Jelly marks where you are, and locked worlds show the stars needed.
- **Endless:** today's run (back to back, one overflow ends it, leaderboard), plus starting at a lap you've already reached. Speed stays the player's choice.
- **Journey map look and feel** (from the second mock, `journey-map-mock.html`):
  - **Hand-drawn, not generic:** thick, slightly wobbly marker outlines on the jars, stars, road and banners, as if drawn with a playful Sharpie. Stars are fat, gold and ink-outlined. Banners sit at a slight tilt.
  - **Handwriting for callouts only:** a marker font (Permanent Marker, Apache 2.0) for the title, "Next up!", the SPECIAL ribbons and the stage card flag. Fredoka stays for numbers and body text.
  - **Special stages (x-3) stand out from far away:** a bigger, golden jar on a slowly spinning pink-and-gold starburst, with a "SPECIAL!" ribbon. Their stage card opens with a striped "★ SPECIAL STAGE ★" flag and a "The twist: …" note.
  - **Always clear where to go next:**
    - The road you've walked is bright; the road ahead is a little paler.
    - Marker arrows on the road point the way up.
    - Your Jelly hops on the current stage, with a hand-lettered "Next up!" and an arrow.
    - The map opens scrolled to the current stage, and a Play button for it stays at the bottom.
  - **Locked worlds:** dimmed, with "🔒 Collect N ★ to open" in the world banner. Their special stage still shows its burst, so players can see what's coming.
  - **Animated backgrounds:** each world's decorations move in their own way (clouds drift, bubbles and fizz rise, leaves and citrus slices sway, stars twinkle), plus the spinning bursts and the pulsing current stage.
  - **Its own music:** the map gets its own theme, separate from the menu and level music, with a ♪ toggle in the top bar.

### Before the final push (kept from the review)

- Sugar Crash, a payoff for seasoned players (4.3), plus one rescue per run for new players (4.5).
- Flick-to-drop: wanted as an option, but undecided. It needs a guard against accidental flicks while moving a Drop.
- The rest:
  - the Daily Jar, streak and cosmetics;
  - Endless lap checkpoints;
  - the landing preview on in the early levels;
  - floating points;
  - last-Jelly mercy;
  - the efficiency bonus;
  - steerable Toons;
  - skippable cinematics;
  - an interactive first level;
  - a calmer-effects setting;
  - a Retry-first result card.

### The big release: scope and scoring (decided)

Everything below ships together in one release. The Daily Jar is left for a later release.

- **Modes:** Play opens Journey at your next stage; Endless is a second button.
- **Journey:**
  - 10 worlds × 3 stages, on the map described above.
  - Each stage has a fixed seed and a fixed speed, so every player gets the same board and the same Drops.
  - 1–3 stars from three score targets, set by simulation with a simple bot, not by hand.
  - Losing retries the stage at once.
  - No rescue in Journey.
- **Endless:**
  - Today's run: back to back, and one overflow ends it.
  - Speed stays the player's choice (low, medium, high).
  - **Checkpoints:** once you've reached a lap (Level 11, 21, …), you can start a run there. Nothing is banked, so the run starts at 0. Skipping the early levels saves time but gives up their points, so a run from Level 1 can always score the most.
- **Scoreboards:**
  - **Endless:** as today, one board per speed, this week and all time. A **new season** starts with this release: older runs stay in the database but are no longer shown, since they were scored without Sugar Crash or the rescue.
  - **Journey:** a top 50 per stage, shown on the stage card. Every player gets the same seed, so it's the fairest race in the game. Your best score and stars are also kept on the device.
  - The Firestore rules are updated:
    - the score ceiling now includes the Sugar Crash bonus;
    - Endless posts carry a season and a start level;
    - Journey posts go to their own collection, with a ceiling per stage.
- **Sugar Crash:**
  - When a Rush ends, its pops are counted and paid out as one bonus: pops² ÷ 5, counting at most 100 pops (2,000 at most), times the speed multiplier. A level cleared mid-Rush pays it before the win.
  - It applies in both modes, and the bonus counts toward Journey stars.
- **Sugar Shake (the rescue):**
  - Endless only.
  - Earned in the run: a Sugar Crash of 30 or more pops fills a Shake token, at most one held.
  - When the jar overflows while you hold one, the jar shakes: every loose half from the middle row up melts away (Jellies and Toon Blobs stay) and play goes on.
  - At most once per run.
  - Everyone can earn it the same way, so the boards stay fair.
- **Steerable Toons:** the Toon Blob comes down slowly under its parachute and can be dragged or moved left and right like a Drop, or dropped fast. Left alone, it lands where it was headed, as before.
- **Scoring, rescaled to a tenth** so totals stay readable on the boards: a Jelly is 10, doubling with each one popped in the same chain up to ×16; a Toon Blob blast is 20 a cell; both ×2 in a Rush and × the speed (1, 2, 3).
- **Floating points:** every pop shows its points over the jar, bigger for bigger pops, pink in a Rush.

### Journey as built (2.0)

- **Stages:** stage *n* (0–29) uses Endless Level *n*'s rules. World *w* wears theme *w*.
- **Speed by world:** worlds 1–3 slow, 4–7 medium, 8–10 fast. The specials marked "faster" go up one.
- **Special stages (x-3):**

  | Stage | Twist | What it does |
  | --- | --- | --- |
  | 1-3 | Sugar to start | The Rush meter starts full |
  | 2-3 | Dueling Peaks (was Twin towers) | Jellies only in two 2-wide towers, up to row 13 |
  | 3-3 | Solid Drops | Every Drop is one flavor, both halves |
  | 4-3 | Fizz tower | Jellies stacked up to row 14 (at most 56, as for every tall stack) |
  | 5-3 | Checkerboard | Jellies only on a checkerboard |
  | 6-3 | Speed up | One speed faster |
  | 7-3 | Sweetheart | Jellies packed into a heart |
  | 8-3 | Solid and speedy | One-flavor Drops, one speed faster |
  | 9-3 | Midnight tower | A tall stack, one speed faster |
  | 10-3 | Grand finale | A tall stack, a full Rush, top speed |

- **Stars:** ★ for clearing; ★★ and ★★★ at two score targets. A bot plays each stage at a human pace (`sim/journey.sim.ts`): ★★★ is 85% of its score, ★★ 45%. Each stage keeps the first seed the bot wins (its score at a slower pace is logged too); ★★ is never below 1.4× and ★★★ never below 2.2× the stage's plain score (every Jelly popped on its own), so ★★★ always takes popping Jellies together.
- **Worlds open** with the world before cleared and 1.6 stars a stage so far (world 2 at 5 ★, world 10 at 43 ★).
- **Boards:** each player's best per stage is one Firestore document (`stages/<stage>_<uid>`) that can only go up; the stage card shows the top 50.
- **Toon Blobs:** from stage 2-2 (Level 5), three per stage, the same for everyone.
- **Map music:** Marker March, its own tune; the ♪ in the map's top bar turns it off.
- **Par and the efficiency bonus:** each stage's par is the bot's Drops × 1.3. Clearing under par pays 20 a Drop under × the speed (capped at 2,000 × the speed); 4 loose halves or fewer left adds a Clean jar 500 × the speed. The bot's score plus the bonus it would have earned sets ★★ and ★★★. Endless uses par 10 + 3.5 a Jelly.
- **Mercy:** with 1–2 Jellies left and no Jelly color in the last 3 Drops or the Next one, the Drop after next gets a half in the top Jelly's color. Solo only, Journey and Endless.
- **Skipping:** each cinematic (the stage card and pop-in, the final bow) plays in full once on a device; after that a tap skips it.
