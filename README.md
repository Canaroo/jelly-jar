# Jelly Jar

Solo and 2–4 player versus, in a phone browser or as an Android app. TypeScript + PixiJS v8 + Vite, npm workspaces.

```
npm install
npm run dev        # http://localhost:5173 (also exposed on your LAN for phone testing)
npm test           # rules engine unit tests (Vitest)
npm run typecheck
npm run build
npm run serve      # production build + room server on one port (PORT, default 8080)
npm run app:apk    # Android debug APK (needs Android Studio; see "Android app")
```

## Layout

```
packages/
  core/     Pure rules engine — no rendering, no DOM. Deterministic 60 Hz fixed-step sim.
    src/constants.ts   every tuning number (lock delay, DAS-free timers, speeds, garbage cap)
    src/piece.ts       rotation states, kicks, quick-turn 180°
    src/match.ts       4+ run detection (L/T = 2 lines), clear + sever
    src/gravity.ts     cascade fall: 1×1, horizontal pair, vertical pair
    src/levelgen.ts    seeded Jelly layout, no pre-existing 3-in-a-row
    src/randomizer.ts  seeded Drop queue, max 3 identical in a row
    src/garbage.ts     lines → attack, placement in hidden rows
    src/game.ts        state machine: falling → settling ⇄ clearing → garbage → spawn
    test/              56 tests
  client/   Pixi renderer + input + DOM menus
    src/render/jar.ts  jar, Jellies, Drops, Next preview, danger rim, warning droplets
    src/input/         keyboard (DAS 150 ms / ARR 33 ms) and touch gestures
    src/ui/screens.ts  menu, pause, win/lose
    src/ui/lobby.ts    versus: find a room, room lobby (code + QR), round and match cards
    src/net/net.ts     relay connection: auto-reconnect, rejoin with the saved seat
    src/render/opp.ts  opponent mini-jar
  protocol/ Wire messages shared by client and server, board snapshot codes
  server/   Room referee (rooms.ts) + WebSocket relay (relay.ts) + standalone server (main.ts)
    test/              21 tests (fake clock, plus one real-socket test)
```

## Controls

Touch has two schemes, picked with the **Buttons** setting (menu or pause screen):

| Keyboard | Touch: finger-follow (default) | Touch: Buttons | Action |
|---|---|---|---|
| ← → / A D | touch anywhere to grip the Drop, then drag: it moves exactly as far as your finger | ◀ ▶ (hold to repeat) | move |
| ↑ / X / W | quick tap anywhere | ▲ or ⟳ | rotate CW |
| Z / Q | — | ⟲ | rotate CCW |
| ↓ / S | — by default (up/down finger motion is ignored); with **Hold to drop faster** on (Settings, since 1.17, off by default), keep a finger still on the screen ~0.4 s | ▼ (hold) | soft drop (10×, keeps lock delay) |
| Space | hold ⤓ (jar's top-right corner since 1.16; bottom-right before) ~0.25 s | Drop | hard drop (slams down, locks ~0.33 s later; press again to lock now) |
| P / Esc | ❚❚ / tap the Level box | ❚❚ / tap the Level box | pause |
| G | — | — | debug: receive a test garbage attack |

- **Grab-and-drag** ([input/touch.ts](packages/client/src/input/touch.ts), since 1.5): touching anywhere grips the falling Drop where it is (nothing jumps; a light haptic tick and the grab brackets confirm the grip). The Drop then moves exactly as far as the finger, one column per column-width, with a little stickiness at column edges. Vertical finger motion is ignored, so a drag can never speed the piece up or shift it by accident; fast drop is only the ⤓ button (hold ~0.25 s, a ring fills). At a wall the grip slides with the finger, so reversing moves the piece at once, and a new Drop that spawns while you're still touching is gripped where it appears. A quick tap rotates. The jar uses the whole screen.
- **Hold to drop faster** (since 1.17, a setting, off by default, like Landing preview): in finger-follow mode, a finger held still on the screen for about 0.4 s after gripping the Drop soft-drops it (10× speed) until the finger lifts or slides; a light haptic tick marks the start. A finger still down when that Drop locks can't speed up the next one: lift and hold again. Also a chip on the pause screen. The ⤓ button still works as before.
- **Buttons** ([input/buttons.ts](packages/client/src/input/buttons.ts)): an on-screen game pad under the jar (the jar shrinks to make room): a cross d-pad on the left (▲ rotates like the ↑ key, ◀ ▶ move and repeat while held, ▼ soft drops while held), and round ⟲ ⟳ rotate buttons with a Drop bar on the right. Gestures are off in this mode. (1.4 fixed the pad not responding: the jar canvas kept its old size and covered it.)
- Each column step gives a light haptic tick. Ghost (landing preview) stays an opt-in setting.

Rotate twice within 250 ms in a 1-wide gap to swap a vertical Drop's colors.

## Rule decisions baked in (from the design review)

- Garbage (since 1.5): any Drop cycle that pops a Jelly sends at least one segment, in the popping line's color. Chains and multi-line clears send one segment per line across the whole cycle (simultaneous L = 2), max 4, colored by the lines. A single line that pops no Jelly sends nothing.
- Incoming garbage lands after your cascades, before the next spawn — one queued attack per Drop.
- **Spawn hover** (since 1.5): each new Drop waits at the top before it starts falling, about 0.67 s on Low, 0.6 s on Med and 0.4 s on Hi (0.2 s in versus overtime). It can be moved and turned while it hovers; soft drop ends the hover and hard drop works at once. This keeps thinking time the same however high the stack gets.
- **Hard-drop grace** (since 1.6): a hard drop slams the Drop to the bottom but it waits 20 frames (~0.33 s) before locking, so it can still be turned or nudged. A second hard-drop press while it rests locks it at once.
- **Level start** (since 1.6): during the stage card the Next box shows the Drop you start with. When the card goes, that Drop hops from the box into the jar (0.42 s), hangs there for 0.5 s, then falls, and the Next box shows the one after it.
- Lock delay 0.8 s on Level 1, tightening evenly to 0.6 s by Level 20 (since 1.45; to 0.5 s in 1.40–1.44, 0.8 s at every level before, 300 ms before 1.5, 500 ms in 1.5), refreshed only by successful moves/rotations, max 8 refreshes (3 before 1.5, 6 in 1.5), so after sliding a Drop into place there is time to notice it needs turning, and one that lands on a high stack can still be slid along.
- Gravity speeds up ×1.14 every 10 Drops (every 8 in 1.40–1.44, ×1.12 before 1.15), reset each level, on top of a per-level factor (see Stages). Base gravity since 1.45: Low 1.65, Med 2.85, Hi 4.5 rows/s (1.8 / 3.2 / 5 in 1.40–1.44, 1.5 / 2.5 / 4 before), still a little under NES-era falling-pill puzzlers.
- Same seed → identical Jelly layout and Drop sequence (ready for versus fairness).

## Phase 2: juice (done)

All event-driven: the core emits `lock`, `clear`, `pop`, `hardDrop`, `speedUp`, … and the client turns them into effects. The rules engine is unchanged apart from the new `pop` event and read-only helpers.

- **Jellies**: per-color silhouettes (Ruby crown tuft, Cobalt droopy ears, Amber swaying antenna), async blinking, bob on the music's downbeat.
  Moods: *worried* (sweat drop) when a matching half hovers above, *panic* when it's the last of its color or the jar is in danger, *happy* grins when you lose.
- **Feel**: 3-frame squash + spring on lock; 120 ms swell + white flash on matched cells; radial juice droplets; 1.5 s splatter stains on the glass; brief liquid tint in the popped color; hard-drop trails; GDD screen-shake scale (2px/80ms → 6px/180ms); "Double!" / "N Chain!" / "Speed up!" popups; Next-preview bounce; HUD number bump; ambient bubbles that speed up in danger.
- **Telegraph**: incoming garbage shows as bobbing droplets above the target columns with a faint column guide.
- **Audio** ([src/audio/audio.ts](packages/client/src/audio/audio.ts)), fully procedural, no asset files: marimba rotation clicks, move ticks, lock thud, hard-drop whoosh, cascade arpeggio C5→D5→E5→G5→A5→C6 with random detune, wet pops, pneumatic garbage chime, win/lose stings.
  Music is a 4-bar lead + synth-bass loop. Since 1.11 it heats up by steps (up to +30 BPM over the stage's resting tempo), as the jar fills (row 7 up to the danger rows) or Jellies run low, and (since 1.26) one step with every "Speed up!" so the music keeps pace with the drops. Since 1.26 each level also starts at its resting tempo: before, a level began at the previous level's end-of-level heat and slowed once play started. With shakers from about a third of the way, offbeat sparkles and extra hats from 60%, and an extra kick from 80%. In danger a low pulse throbs on every eighth and the key lifts a semitone. When one Jelly is left it hushes to a heartbeat kick, a tick-tock and a creeping two-note riff. Tempo changes land on bar lines; the danger pulse and suspense groove come in on the next beat. When danger passes there is a soft "phew".
- **Haptics** ([src/haptics.ts](packages/client/src/haptics.ts)): named patterns (move, rotate, lock, clear, chain, garbageWarn, garbageLand, win, lose). Android web only until the Capacitor wrapper.
- **Settings**: Music / Sound / Haptics / Ghost toggles on the menu and pause screens, saved locally.
- Dev builds expose `__jj()` in the console to inspect or stage the live Game.

### Personality pass

Presentation only. The rules and their timing are unchanged, except for a short intro at the start of each level.

- **Jellies have moods** ([render/jelly.ts](packages/client/src/render/jelly.ts)):
  - **Calm:** eyes follow the falling Drop, blinks, idle hops.
  - **Worried:** brows and sweat when a matching half hovers above.
  - **Surprised:** jumps and widens its eyes when something pops nearby, and gasps just before it pops itself.
  - **Panic:** when it's the last of its color.
  - **Glee:** cackles and bounces when you're in danger or have lost.
  - **Per-color touches:** Ruby's crown perks up, Cobalt's ears flap, Amber's antenna boings.
- **Jelly trio** ([render/trio.ts](packages/client/src/render/trio.ts)): three big specimens with live counts.
  - They dance on the beat, flinch when their color is hit, and panic at 1.
  - They cackle when you're in danger.
  - When their color is wiped out, they keel over dizzy with orbiting stars and stay as a faded silhouette.
- **Level intro:** Jellies pop in one by one with rising blips under a bouncy "Level N", then "Go!". The simulation waits for it.
- **Drop:** slides and swings smoothly between cells (visual smoothing only), pops in on spawn and wiggles while falling.
- **Chains** (since 1.6): each chain step slams in a "2× CHAIN!" label that squashes into place, fires shockwave rings and a confetti-and-stars cannon from the cleared cells, flashes the jar, and runs the rim rainbow for a moment. All of it grows with the chain step, as do the pop bursts, the screen shake, a rising slide-whistle swoop with sparkle notes, and a longer haptic buzz.
- **Start screen** (since 1.8): a gooey logo (rounded letters through an SVG blur-and-threshold filter, one layer per color so colors never bleed, with drips and a gloss; poke it and it wobbles), a name chip with your best score, one big **Continue** (or **Play**) button, then **New game** and **With a friend**, and a row of **Scores**, **Settings** and **How to play** sheets. Speed lives in New game (every run starts at Level 1, since 1.12); switches and your name live in Settings.
- **Full-screen home** (since 1.28): no card any more. The menus sit on a candy-plum sky where Drops drift and tumble down (tap one and it pops, with a sound) and a row of Jellies bobs along the bottom ([ui/menubg.ts](packages/client/src/ui/menubg.ts)). Home is the logo, one big **Play** (or **Continue**, with a small "Start over at Level 1" link under it when a run is saved) and **Multiplayer** ("Host or join a game with friends"), with Scores, Settings and How to play as icons (since 1.29 each is its own outlined tile, with a white label and its icon in a game color, yellow, blue and pink, so they read on the dark sky without competing with Play). **Play** opens a **Get ready!** card with two rows of big picks: **Speed** (Slow, Medium, Fast) and **Music** (Original, Fever, Off); tapping a track plays an 8-second sample. **Let's go!** starts Level 1. Music style moved out of Settings into this card.
- **Squish-O slam** (1.39): Squish-O now packs the whole jar down. After its slam, every pair still splits, and then everything with room under it drops straight down its column to the first thing below, Jellies included (normally Jellies never move; this is the one exception, and they stay put again once they land). If that lines up colors, they pop as the next steps of the chain, with the usual chain bonus. The Jellies get squashed flat by the slam, then drop and land with a heavy, slow bounce, a puff of dust and an "oof", the jar wobbles, and a deep thud plays (`squishLandings`, `Game.squishFall`, the `squishLand` event).
- **Free grip** (1.38): Dizzy-Tick's 3 frozen Drops can now go anywhere there's room, not just left and right: up and down too, around stacks and tucked in under overhangs (never through Jellies or walls, and no higher than where Drops appear). Each is frozen for 8 s (was 6 s). When time resumes (the timer runs out, or ⤓ / Space / Drop releases it early) it falls from exactly where you left it: it sets at once if something's under it. The finger follows it fully in both directions (only during these Drops: ordinary Drops still ignore up/down finger motion, and a quick tap still turns it); on a keyboard ↑/↓ (or W/S) move it and X/Z turn it; with Buttons, ▲/▼ move it and ⟲/⟳ turn it. Soft drop doesn't end the freeze. A ring around the pocket-watch pill runs down the seconds left, flashing pink in the last 2 (`Game.frozen`, `'up'`/`'down'` commands).
- **Menu music** (1.37, [audio/themes.ts](packages/client/src/audio/themes.ts)): the menus have their own calm, low, bubbly tune, **Bubble Bath** (84 BPM, F major, lightly swung): a warm pad, a lazy low marimba, a soft round bass, a sleepy marimba melody and bubbles that "bloop" up off the beat, 8 bars looped. Browsers won't play sound before the player's first touch, so the first touch anywhere wakes the audio and it fades in over 1.6 s (the Android app starts it at once). It follows the Music switch, plays on every menu screen, steps aside for the Get ready card's music samples and comes back after, and fades out when a level or a multiplayer round starts. It was picked from three (Bubble Bath, Jelly Lullaby, Lava Lamp Lounge). `menuVolume` in the tune panel sets its level under the music volume.
- **Cartoon logo and a playful home** (since 1.30): the gooey SVG logo is replaced by crisp cartoon lettering, each letter of "Jelly Jar" in a game color with a thick ink outline, a gloss and a couple of drips. The letters drop in on first load and squash with a boing when tapped. Big Drops bounce off the tops of the letters with a squeak (twice at most, then they slip past) and skitter sideways. Popping Drops shows a **🍬 N popped** counter under the name chip; the bottom Jellies look toward each pop and cheer, and every 10th pop sets off confetti and a fanfare. First-time players get a "Psst… tap the falling Drops!" hint that goes away after their first pop (`jellyjar.seen.popdrops`). The Drops now move with a small physics loop that stops whenever the menus are hidden ([ui/menubg.ts](packages/client/src/ui/menubg.ts)).
- **Drops stay out of the way** (since 1.32): on the cards (Get ready, Settings, Scores, How to play) every Drop, the pop counter and the confetti fall *behind* the card. On home, near Drops still tumble in front of the title, but the name chip, Play, Multiplayer, the tiles and the version line sit above them.
- **Score box in full screen** (fixed in 1.32): level and score sit in the jar's top-right box at any top safe-area inset. The HUD had been placed in the page's first grid row, so a phone's top inset (which appears in true full screen) was added twice and the numbers slid below their box. The overlays are now placed from the canvas's measured position and laid out again after full screen, window and viewport changes.
- **How to play** (since 1.27): a swipeable comic strip instead of a page of rules. Five ink-outlined panels, one action each, each a small looping cartoon with a speech bubble and a short caption: **Slide** (drag), **Turn** (tap), **Drop** (hold ⤓), **Match** (line up 4, POP!) and **Win** (empty the jar). Keyboard players see ← → / ↑ / Space instead. Swipe, use the arrows or dots; **Skip** goes home and the last panel's **Let's play!** starts the game. Sugar Rush, Toon Blobs and chains are left to their own cards in play ([ui/howto.ts](packages/client/src/ui/howto.ts)).
- **Level-clear cheers** (since 1.33): the word that pops up when the jar is cleared is dealt from a shuffled pool of 12 (Jar-velous!, Un-jelly-ievable!, Wobble-tastic!, That was sweet!, Jam-packed!, Pure jelly genius!, Pop goes the jar!, Smooth as jam!, Jelly good!, Spread-tacular!, Pop-tastic!, Sweet as pie!), never the same twice in a row; long ones shrink to fit the jar.
- **Jelly voices** (since 1.33): the Jellies talk in a tiny synthesized cartoon voice (a buzzy tone through vowel formants, pitched up so it sounds small and squishy): a startled "eek!" when the stack reaches danger height (it replaced the beepy giggle), an "ooh!" from a few of them on a chain (more voices on longer chains), a happy "aaah~" chorus when the jar is cleared, and "eep!" waves then an awed "ooooh" during a Toon Blob (since 1.35 they scream on the bang and react to what the blob did; see Toon Blobs). They're spaced at least about half a second apart and sit under the pop sounds.
- **Sugar Rush** (since 1.13, solo only): popping Jellies and making chains fills a candy meter (the pink button tucked into the jar's top-left corner, out of the stack's way; since 1.14, when it's full it pulses slowly until tapped; since 1.16 it also glows a brighter pink, and a short music-box chime in the stage's key rings out as it fills, a quick sparkle up the scale then a "ding-ding", with the music dipping for a moment so it's heard). Each line cleared adds 3.5%, each Jelly 3.5%, and each chain step past the first 6.5% (since 1.45; 5% / 5% / 10% before) (`RUSH_*` in [constants.ts](packages/core/src/constants.ts)). Since 1.45, after a Rush ends the meter recharges for 20 Drops before it can fill again (see **Rush recharge** below). When it's full, tap it or press **R**: for 30 seconds **3 in a row pops instead of 4**, the Drop falls at 60% speed and pops score double. 3s already in the jar pop on the next landing. The meter carries over between levels of a run (it's saved with the run) and is off in friend matches.
  - **Showing it:** the meter fills from the bottom; when full it bounces with a "RUSH!" tag and a sparkly chime. During a Rush the jar gets a spinning candy-striped rim, a pink glow and sparkles, the Jellies look worried, the button turns into a striped countdown, and (since 1.33) the music hands over to Sugar Rush's own track on the next beat: an original, hurried, tiptoeing celesta tune in E minor (in the spirit of a sugar-plum dance, chromatic creeps and quick little runs) over pizzicato bass and a ticking beat at 152 BPM, with a high echo every other pass. When the Rush ends the stage music comes back. Since 1.37 the Rush plays **Candy Gallop** instead ([audio/themes.ts](packages/client/src/audio/themes.ts)), picked from three new tunes: a sparkly E-major celesta gallop ("da-di-di") at 168 BPM over an oom-pah bass, a gallop shaker and glockenspiel sparkles, with a dash up the scale every 8 bars. It follows the stage's key like the old one (still in the code as the fallback). "SUGAR RUSH! / 3 in a row pops!" opens it, in the last 3 seconds the rim flickers and "Rush ending!" pops up, and "Rush over" closes it.
  - **Teaching it:** the first time the meter starts filling, a toast points at it. The first time it's full, the game pauses, lets the button light up for a beat, then eases in a short card (since 1.14): "Instead of 4, you only need 3 to pop the blobs", a 3-Jelly picture, one line on how long it lasts and where the button is, and **Rush now!** or **Save it for later**. Tapping the meter before it's full says how to fill it.
- **Runs and saving** (since 1.8, [ui/profile.ts](packages/client/src/ui/profile.ts)): a run is levels played in a row. The HUD shows the run's total score. Each level start saves the run on the device (level, speed, banked score), so **Continue** picks up after the app is closed, restarting the level you were on. Clearing a level banks its score. Runs are endurance (since 1.12): every run starts at Level 1, and overflowing ends it for good. It goes on the local score board (top 10, with your name), the saved run is cleared, and the result card offers **New run from Level 1** (plus Menu and Share). **End run** on the pause screen (two taps, so a stray tap can't do it) ends the run the same way, so quitting can't be used to dodge an overflow; the result card says "Run ended" and the quit game can't be resumed. There is no start-level picker. A saved run from before 1.12 that was left at a later level with nothing banked (the old "retry the level you died on") is ignored.
- **Save & exit** (1.36): the pause screen has **Save & exit** between Resume and End run. It freezes the level exactly as it is (the board, the falling Drop, timers, score, Sugar Rush, the Toon Blobs it can still earn, even the Drops to come) and goes to the menu, where Continue reads "saved mid-level" and picks up right there, after a Get ready card and a half-second hang before the Drop falls. The save is used once: resuming clears it, so it can't be reloaded to undo a mistake. The game also saves this way by itself whenever the app goes to the background or the page closes, so a phone that kills the app doesn't lose the level. `Game.snapshot()` / `Game.restore()` in [game.ts](packages/core/src/game.ts) do the freezing; [snapshot.test.ts](packages/core/test/snapshot.test.ts) saves every few frames through long games (and through each Toon Blob going off) and checks a restored game plays on identically, event for event.
- **World leaderboard** (1.36, [net/leaderboard.ts](packages/client/src/net/leaderboard.ts), setup in [docs/leaderboard-setup.md](docs/leaderboard-setup.md)): finished runs post to Firebase Firestore with the player's name, and **Scores → World** shows top 50 boards for **This week** (resets Monday, UTC) and **All time**, one per speed (Low, Med, Hi), opening on the speed you play, with your own rows tagged "you". **This phone** keeps the local top 10. The result screen says where a run landed ("#3 in the world this week on Med · #12 all time!"); a player with no name types one there and the run posts when they leave. Runs that can't post (offline) wait on the phone and go up later. Players sign in anonymously (no account). **Settings → World scores** turns posting off. Firestore rules ([firebase/firestore.rules](firebase/firestore.rules), tested by `npm run test:rules` on the emulator) allow reading up to 100 rows, posting only as yourself and never editing, an exact shape, no impossible score for the level reached (561,600 a level × the speed multiplier), and one post per 20 s. The Firebase code loads only when it's first needed. It all stays hidden until [firebaseConfig.ts](packages/client/src/net/firebaseConfig.ts) has the project's config.
- **Podium and prizes** (1.36, [ui/podium.ts](packages/client/src/ui/podium.ts)): the World board's top 3 stand on a candy podium (2nd, 1st, 3rd; gold, silver and bronze blocks that pop in, champion last). **#1** is a yellow Jelly wearing the gooey gold **Jelly Crown** (sparkles, a spotlight glow), **#2** a blue Jelly holding up the **Silver Spoon**, **#3** a red Jelly hoisting the **Bronze Plunger** like a scepter. Your own spot gets a gold ring and a "you" pill; empty spots say "Up for grabs!"; ranks 4–50 are plain rows. When a finished run makes the top 3 (this week or all time; the all-time place wins a tie), the result screen celebrates: the place's Jelly pops up with its prize, two confetti bursts, a title ("Crowned!", "Silver Spoon!", "Bronze Plunger!") with a one-liner, a fanfare that climbs higher the better the place (bells for the crown), the Jellies' "yaaay!" and "woo!"s (`audio.prize`), and a happy buzz. Drawn in inline SVG in the menus' Jelly style; reduced motion keeps it still.
- **Didn't-pass sting** (since 1.8): overflowing, ending the run from the pause screen, losing a friend match or walking out of one mid-round plays a jelly "wah wah wah waaah": three muted-brass wahs sliding down a semitone each, a long droopy one with a wobbly vibrato, then a sad little bloop. It wakes the audio if the game was paused.
- **Sharing scores** (since 1.8): the Share button on a result or on any score opens the phone's share sheet (or copies the text where there isn't one), e.g. "Sam scored 12,340 in Jelly Jar, reaching Level 7 on Med speed. Can you beat it?" with the game link. Nothing is sent anywhere unless the player shares it.
- **Goo feel** (since 1.7): presentation only, no rule changes.
  - **Moves:** the Drop leans into each sideways step and springs back. Since 1.8 both halves share one transform, so the pill leans, squishes and splats as one piece and never comes apart.
  - **Walls:** a blocked sideways move squishes the Drop against the glass with a rubbery squeak (a `bump` event from the core, rate-limited).
  - **Landing:** the Drop splats wider as it touches down, with a wet "blorp" and two droplets. When it locks, a shine sweeps across each half.
  - **Ripples:** a lock or a garbage landing sends a wobble out through nearby pieces and Jellies (about 3 cells).
  - **Goodbyes:** each popped Jelly leaves a little ghost that floats up, sways and waves. When one Jelly is left, a nervous two-note sting plays and that last Jelly starts to glow and panic: it shivers, darts its eyes around, gulps, sweats and leans away from a falling Drop, getting more jittery the closer the Drop comes.
  - **Reactions (1.11):** Jellies next to a popped Jelly get over their fright, then turn sad, watch its ghost float away and wave goodbye. A Drop landing right on a Jelly's head makes it squash with its eyes squeezed shut ("oof"). As the stack climbs, Jellies glance up more and wobble faster, and near the top some start to look worried. When danger passes, everyone takes a breath and lets out a deflating sigh. Two nearby Jellies of the same color now and then glance at each other and bob together.
  - **Curtain call:** clearing the jar makes the remaining pieces bounce in a wave, twice, before the result card.
  - **Final bow** (1.41, solo): the pop that clears the last Jellies plays slowly (`FINALE_FRAMES`, 1.6 s instead of the usual clear). The jar dims and a spotlight falls on the last Jelly. It gulps, says some last words in a speech bubble with its own babble voice ("Tell my mom I wobbled!", "Say cheese!", …), trembles and swells under a drumroll, squeezes its eyes shut and goes off in a double confetti burst with a cymbal. Its big ghost does a loop-de-loop, waves, blows a kiss of hearts and floats off before the result card, which waits a little longer. Versus and Toon Blob clears are unchanged (`GameOptions.finale`, `Game.finaleNow`).
  - **Ghost personalities** (1.41): about one ghost in ten wears a halo, one in ten tips a top hat, and one in ten shoots up too fast, bonks its head on the jar lid, sees stars and drifts off rubbing it. Jellies that pop together line up side by side and float away holding hands, bobbing in turn.
  - **Readable blob bubbles** (1.41): a Toon Blob's arrival line and its catchphrase are longer and larger in a comic bubble, and the words type out in step with its babble. The next Drop waits while the arrival line is said (`TOON_ENTRY_FRAMES` 30 → 75), and the catchphrase has half a second to itself before the blob acts (`TOON_FIRE_FRAMES` 96 → 126). The first time a blob appears in a run, a name tag says what it does ("Zap-Zany · zaps its whole row and column"); the run remembers which blobs it has met (`RunSave.toonsMet`). The run's blob bag also now carries over between levels (before, it was reshuffled after each level).
  - **Last one standing** (1.44, solo): when only one Jelly is left, it says one line to you in a speech bubble with its babble voice. Since 1.46 it lets the moment sink in first: the "last one" sting and glow, a nervous look round, then it turns to face you and, 1.5 s in, hops and says its line in character (Ruby gleeful, Cobalt fretting, Amber beaming; 0.4 s and no build-up in 1.44–1.45). Each color has its own 12 lines: Ruby trash-talks ("You call that aiming?", "Bring it, pill-pusher!"), Cobalt pleads and bargains ("I'll do your homework!", "Should we call it a tie?"; since 1.45 nothing darker than sarcasm), Amber cracks citrus puns ("Orange you glad I'm here?", "Peel free to miss!"). Lines are dealt so each color goes through all 12 before repeating. Versus jars stay quiet (`LAST_ONE_LINES`, dev stage "Last one"). Since 1.48, on phones held upright the line is said from a fixed banner above the jar instead of a bubble (see **Taunt banner**). **Removed in 1.51**: the last Jelly no longer says anything during play. The "last one" sting, the glow and the nervous look stay, and so does the final bow with its last words (see **Quiet last Jelly**).
  - **Roll call** (1.41): each Jelly waves as it pops in at the start of a level, and up to five of them say hello in their babble voices: "hi!" in most roll calls, mixed with "hola!", "howdy!", "ahoy!", "bonjour!", "g'day!" and others, never the same one twice in a roll call (since 1.42; just "hi!" in 1.41).
  - **Bored Jellies** (1.41): after 5 s without moving, turning or dropping, a few Jellies at a time yawn, blow a bubble-gum bubble until it pops, or duck down and spring up for peekaboo ("boo!"). Any move stops it.
  - **Sugar Rush zoomies** (1.41): during a Rush the Jellies go wide-eyed and grinning, hopping and jittering in place, and fizz with sparkles (they used to look worried). Since 1.49 they're calmer (see **Glittery Sugar Rush**).
  - **Trio cheers:** the three big Jellies jump for joy on chains, higher for bigger chains.
  - **UI:** buttons squish on press and boing back on release; setting chips wobble when toggled; the title letters bob and wobble when poked; the score and Jelly count bounce like jelly.
  - **Sound:** soft squelches on moves with a voice per color (Ruby low, Cobalt middle, Amber high), a bloop on turns, a tiny "set" glint on lock.
- **Jar jiggle:** the whole jar squashes like jelly on hard drops, chains, garbage, wins and losses.
- **Words:** "Nice!" / "Jiggly!" / "Gelicious!" / "Jam-tastic!" for chains, plus "Double!", "Bye Ruby!" (since 1.43 often "Adiós Ruby!", "See ya, Cobalt!", "Sayonara, Amber!" and other goodbyes instead; long ones shrink to fit), "Speed up!", "Jar-velous!" and "Overflow!". Rapid chains replace each other instead of piling up.
- **Incoming garbage** droplets have little angry eyes.
- **Opponent cleared their jar** (versus, since 1.5): a gold flash with spinning rays and a slam-in banner naming the winner covers the other players' screens, their jars grey out and shake, and they hear the lose sting, before the round card.
- **Touch grab cue:** while a finger holds the Drop, white corner brackets pinch around it, a faint lane shows where it will land and a hairline crosses the jar. The Drop lifts 5%. It fades out on release and changes nothing in the rules.
- **Next preview** stands apart: a larger pill in a box with the stage's accent outline, a soft halo and a "NEXT" caption.
- **Portrait phones:** Next, the Jelly trio and a Level/Score box share one strip above the jar, replacing the separate score bar, so the jar gets that height and therefore more width. Tap the Level/Score box to pause. The level and score text is re-placed after every jar layout (resize, theme change, leaving a friend match, which narrows that box), is clipped to its box, and shrinks to fit long scores or large phone font settings (since 1.14). Cells stretch sideways (up to 1.35×) so the jar reaches about 10px from the screen edges; the rules are unchanged.
- **Thumb pad** (replaced in 1.1 by finger-follow and the Buttons setting; see Controls).
  - The Drop swings round its centre on each turn, with a small "click" pop, instead of sliding into place.
- **Backdrop:** drifting polka dots, with a pulsing red glow in danger and a gold glow on a win.
- **New sounds:** intro blips, "Go!", a giggle when danger starts, a slide-whistle when a color is wiped out, and a rubbery boing for jar jiggles.

### Tuning the juice

Press **`** (backquote) or open `/?tune` to show the **Juice tuning** panel. Dev builds only (`npm run dev`); it is left out of production builds.

- **Test stages** set up a scenario instantly: 2-chain, 4-chain, L double, Danger, Last of color, Worried, and Garbage. The chain stages hard-drop automatically.
- **Sliders** for every effect number: shake, squash, swell, flash, wobble, beat bob, panic, droplet count, speed and life, splatter, jar tint, trail, bubbles, popup size, music and SFX volume, haptic strength, and the move tick. They apply live and are saved on that device.
- **Copy JSON** copies only the values you changed. Paste them into `DEFAULTS` in [src/tuning.ts](packages/client/src/tuning.ts) to make them the new defaults for everyone.
- Screen shake is turned off automatically when the OS "reduce motion" setting is on.

## Stages

Levels are shown 1-based; the engine keeps the GDD's 0-based level internally. You reach the next level by popping every Jelly. Each level has its own backdrop, jar rim color, music key and (since 1.11) music flavor: the same tune on its own lead instrument with its own rhythm and swing (marimba, bubbly blips, soft pluck, fizzy pop, steel pan, kalimba, music box, soda organ, bells, shimmery chimes), and the stage-opening flourish plays on it, from [src/ui/stages.ts](packages/client/src/ui/stages.ts). Since 1.15 each stage also has its own chord progression, bass line, drum groove and resting tempo to suit its theme: e.g. Lime Fizz is a fast four-on-the-floor rock progression, Citrus Grove a calypso shuffle, Grape Soda a jazzy organ turnaround, Blueberry Night a slow, minor-leaning half-time groove under a soft pad, Sprinkle Galaxy a dreamy floating one. Levels 11–20 (the second pass through the stages) play 4 BPM faster and add a quiet harmony line over the lead (`STAGE_SOUND` in [audio.ts](packages/client/src/audio/audio.ts)).

**Fever music** (since 1.18): a second soundtrack the player can pick under *Music style* in Settings (Original is the default), or with the *Fever music* chip on the pause screen. A one-time tip at the start of a level and a "New" tag in Settings point it out. Fever is an original 8-bar tune written for Jelly Jar in the spirit of fast NES puzzle music (none of it is taken from any existing game's track): about 160 BPM, G major, a low walking bass doubled in octaves, an even off-beat chord pulse and a tune that always lands on the beat, so it keeps a steady pulse that doesn't break the player's rhythm. Each stage keeps the tune but gives it its own key (kept low), lead instrument (piano, square, vibes, clav, organ, brass), chord pulse (on the "and" or on the beat), kick pattern and tempo (150–162 BPM). Heat adds at most +15 BPM (Original: +30); danger, the one-Jelly-left suspense groove and Sugar Rush (+2 semitones, twinkly 8th-note arpeggio) work as in Original. Levels 11–20 add 4 BPM and a soft octave over the tune. Switching style mid-game takes effect at the next bar line (`FEVER_*` in [audio.ts](packages/client/src/audio/audio.ts)).

| Level | Theme | Backdrop motif | Jellies | Start rows | Speed × |
|---|---|---|---|---|---|
| 1 | Sunny Shelf | clouds on sky blue | 4 | 10 | 1.00 |
| 2 | Bubble Lagoon | bubbles on teal | 8 | 10 | 1.07 |
| 3 | Mint Meadow | leaves on green | 12 | 10 | 1.14 |
| 4 | Lime Fizz | sparkles on lime | 16 | 10 | 1.21 |
| 5 | Citrus Grove | orange slices on amber | 20 | 10 | 1.28 |
| 6 | Berry Patch | berries on raspberry | 24 | 10 | 1.35 |
| 7 | Cotton Candy | hearts on pink | 28 | 10 | 1.42 |
| 8 | Grape Soda | grape bunches on purple | 32 | 10 | 1.49 |
| 9 | Blueberry Night | stars and moon on indigo | 36 | 10 | 1.56 |
| 10 | Sprinkle Galaxy | colored sprinkles on near-black | 40 | 10 | 1.63 |
| 11–20 | themes 1–10 again, with a "Lap 2" badge | | 44–80 | 10, then 11 (16–17), 12 (18–19), 13 (20) | 1.70–2.33 |
| 21+ | keep cycling (Lap 3 …), up to level 99 | | 84 | 13 | ×2.4 (the cap) from Level 21 |

- **Speed** multiplies the player's Low/Med/Hi base gravity: ×(1 + 0.06 × (level − 1)), capped at ×2.2, so Level 20 is about ×2.14 (since 1.45; 0.07 and a ×2.4 cap in 1.40–1.44, 0.045 and a ×2 cap before, 0.035 before 1.15). The in-level ×1.14 speed-up every 10 Drops applies on top. The pause before a new Drop starts falling shortens evenly each level to 60% by Level 20 (since 1.45, Hi 0.4 s → 0.24 s, Low 0.67 s → 0.4 s; half in 1.40–1.44; before, it shrank a frame every 2 levels to at most 25%), and the landing grace goes from 0.8 s to 0.6 s over the same levels (0.5 s in 1.40–1.44) (`spawnHoverFrames`, `lockDelayFrames`).
- **Speed crunch** (1.40): skilled players were rolling through high levels, so the curve is steeper. Seconds for a Drop to fall the whole jar at the start of a level, before → after: Hi Level 1 3.8 → 3.0, Level 10 2.7 → 1.8, Level 20 2.0 → 1.3; Med Level 1 6.0 → 4.7, Level 10 4.3 → 2.9, Level 20 3.2 → 2.0. The researched comparison: NES Dr. Mario starts its capsules at roughly 2 / 4.3 / 6 rows a second and speeds up every 10 capsules, resetting each level; modern Tetris gives about 0.5 s of lock delay. Sugar Rush still slows gravity to 60%, Dizzy-Tick's freeze is unchanged, and scoring and the leaderboard cap are unchanged.
- **Easing off, and Rushes spaced out** (1.45): players found the 1.40 crunch too fast too soon, and on fast levels they leaned on Sugar Rush refilling right away. Speed comes about halfway back. Seconds for a Drop to fall the whole jar at the start of a level, before 1.40 → 1.40 → now: Hi Level 1 3.8 → 3.0 → 3.3, Level 10 2.7 → 1.8 → 2.2, Level 20 2.0 → 1.3 → 1.6; Med Level 1 6.0 → 4.7 → 5.3, Level 10 4.3 → 2.9 → 3.4, Level 20 3.2 → 2.0 → 2.5. Speed-ups come every 10 Drops again, the landing grace bottoms out at 0.6 s and the spawn pause at 60%.
  - **Lolli** (1.45): the Sugar Rush button is now a swirl lollipop with a face. Its candy fills in pink-and-white stripes round the swirl, like a clock hand, as the meter fills. When it's full it grins, wobbles on its stick, glows and sparkles, with the "RUSH!" tag. During a Rush the candy spins like mad and it jitters with wide eyes. Since 1.46 the time left is a big pink badge under it ("21s", about twice the old size, and still readable when the stack is under the button); in the last 5 seconds it pulses with a soft tick each second, and in the last 3 it turns red-and-white, grows and shakes (it was a small number on the stick). While recharging it's grey and dozing ("z z"), with the Drops left on its stick and the stripes creeping back (`#rushbtn` in [style.css](packages/client/src/style.css)).
  - **Rush countdown and a dramatic pause** (1.46): the Sugar Rush time left became a big pink badge under Lolli with a ticking, pulsing final 5 seconds and a red, shaking final 3 (see **Lolli**), and the last Jelly's taunt now comes after a 1.5 s build-up (see **Last one standing**).
  - **Third Toon and Santa hats** (1.47): each level can earn a third Toon Blob, spaced out: after the second has gone off, one combo is skipped and the next brings the third (see **Toon Blobs**). In December, solo levels put a Santa hat on one or two random Jellies. It's only for looks and travels with the Jelly. When a piece sits on it (or a Drop is about to land on it) the hat squashes flat with its pom-pom hanging down, then pops back up once the piece clears (`Cell.hat`, `santaHat` in [render/jelly.ts](packages/client/src/render/jelly.ts); dev: `?santa` forces them, and the **Santa hats** test stage).
  - **Taunt banner** (1.48): on phones held upright, the last Jelly's taunt drops into a comic banner in the gap between the top strip and the jar, instead of a speech bubble that had to dodge the falling Drop. It has a small portrait of the speaker (in its color, wearing its taunt face, bobbing as it talks) and a notch pointing down at its column. The line types out with the babble, shrinks to fit two lines if it's long, and stays up 5 s (the bubble lasted 2.8 s). It slides away early if the last Jelly pops. It never covers the jar. Wider screens have no strip above the jar, so they keep the bubble ([render/banner.ts](packages/client/src/render/banner.ts)).
  - **Glittery Sugar Rush** (1.49): the Jellies no longer bounce non-stop during a Rush. They sway gently with starry eyes and a big grin, and each does a small happy hop about every 2.6 s, staggered so only one or two are up at once (`ZOOM_HOP_S`). Ears and antennae sway slowly instead of flapping. The level goes glittery instead: pink, gold and white stars twinkle on and off all over the jar, behind the pieces, fading in as the Rush starts and out as it ends (`GLITTER_N`). The random sparkle bursts across the jar are gone, and the Jellies fizz less often.
  - **Music back to full volume** (1.50): fixes music that played at about 15% volume. Since 1.41 the last Jelly's final bow turns the music down for its drumroll, but nothing turned it back up, so every level after the first one cleared, and the menu, played quietly until music was switched off and on in Settings. Starting a level or the menu music now restores the volume (`unduck` in [audio.ts](packages/client/src/audio/audio.ts)).
  - **Quiet last Jelly** (1.51): the last Jelly's taunt is gone. Players went past it too quickly for it to land, and it put one more thing on screen at a tense moment. The last Jelly still gets its sting, glow and nervous darting eyes, and the final bow is unchanged, last words included. The taunt banner (1.48) and the per-color taunt lines were removed.
  - **Two Drops ahead** (1.51): the Next box now also shows the Drop after next, smaller and dimmed underneath, so you can plan one move further. Looking ahead never changes which Drops you get (a test checks this over thousands of Drops).
  - **Journey** (1.51): **Play** now opens a map of 30 stages, 10 worlds of 3, one world per theme. Every player gets the same jar, the same Drops and the same speed on a stage, so its scores compare fairly. Clearing a stage earns ★, and its two score targets ★★ and ★★★ (set by a bot that plays every stage, `sim/journey.sim.ts`). Losing offers **Retry** first, one tap. Each world's third stage is a **special stage** with a twist (a full Sugar Rush to start, two towers of Jellies, one-flavor Drops, a heart-shaped jar, …): a golden jar on a spinning burst with a SPECIAL! ribbon. Worlds open with the one before cleared and enough stars. The map is drawn as if with a marker (Permanent Marker for the callouts), its decorations drift, bob and twinkle, your Jelly hops on the next stage, and it has its own tune, Marker March, with a ♪ switch. Each stage has a world top 50 on its card (your best per stage, only ever raised).
  - **Endless** (1.51): the old run, now the second button. Once you've reached Level 11, 21, … you can start a run there ("Start at"); it starts at 0 points, so a full run from Level 1 can always score the most. **Season 2:** with the rescaled scoring the world boards start over; older runs stay in the database but aren't shown.
  - **Sugar Crash** (1.51): when a Sugar Rush ends, its pops are added up and paid out as one bonus: pops² ÷ 5 (at most 100 pops counted, so up to 2,000) × the speed. A level cleared mid-Rush pays it before the win.
  - **Sugar Shake** (1.51, Endless only): a Sugar Crash of 30 pops or more earns one Shake (a SHAKE badge on the Rush button). The next time the jar overflows, it shakes instead: every loose half from the middle row up melts and play goes on. One a run, earned the same way by everyone.
  - **Steer the Toon Blobs** (1.51): a Toon Blob coming down under its parachute can be moved left and right, like a Drop (◀ ▶ arrows show while it can), or dropped fast. Left alone it lands where it was going.
  - **Scoring at a tenth** (1.51): a Jelly is 10 points, doubling with each one in the same chain up to ×16; a Toon Blob blast is 20 a cell; both ×2 in a Rush and × the speed. Totals stay in the thousands to hundreds of thousands. **Floating points** show every pop's score over the jar, bigger for bigger pops, pink in a Rush.
  - **Efficiency bonus** (1.51): every level has a **par**, a number of Drops. Clearing it in fewer Drops pays 20 points for each Drop under par × the speed (at most 2,000 × the speed), shown as "N under par +X" over the jar and on the result card. Leave 4 loose halves or fewer in the jar and **Clean jar!** adds 500 × the speed. Endless par is 10 + 3.5 a Jelly; a Journey stage's par is the Drops the tuning bot needed × 1.3, and its star targets include the bonus (`PAR_POINTS`, `PAR_CAP`, `CLEAN_POINTS`, `CLEAN_MAX`, the `levelBonus` event).
  - **Last-Jelly mercy** (1.51, solo): with 1 or 2 Jellies left, if none of the last 3 Drops nor the one in the Next box had a half in a Jelly's color, the Drop coming into the preview gets one (in the color of the highest Jelly). It's dealt that way before it shows, so nothing in the preview ever changes in front of you; versus is untouched (`MERCY_JELLIES`, `MERCY_WINDOW`).
  - **Skippable cinematics** (1.51): the stage card and Jelly pop-in at the start of a level, and the final bow, play in full the first time on a device. After that, a tap (or Enter or Space) skips the rest: the first Drop comes straight in, or the result card comes up right away. Versus never skips.
  - **Drop button** (1.45): a glossy jelly droplet with a down chevron instead of "⤓". It squishes down while you hold it, the ring that fills is candy-striped, and it hops when it fires.
  - **Away from the screen edges** (1.45): the Drop and Sugar Rush buttons keep at least 40 px from the sides of the screen, so a thumb going for them doesn't start the phone's back or app-switch swipe (before, they sat about 16 px from the edge). On wider screens nothing moves (`EDGE_GAP`).
  - **Speech bubbles stay out of the way** (1.45): while a Drop is falling, a speech bubble keeps out of its lane, from the top of the jar down to where it will land. It steps to the nearer side; if it's too wide for either side it re-wraps narrower to fit; if even that won't fit, it fades to 20% and waits (its clock stops, up to 4 s) until the Drop has passed, so the line isn't missed. Bubbles while play is paused (blob catchphrases, last words, the final bow) are unchanged.
  - **Rush recharge:** when a Rush ends, the meter recharges for 20 Drops before it can fill again. The button goes grey with a grey fill creeping up and the Drops left in the middle, and "Rush recharged" pops up when it's ready. The meter also fills about 35% slower. Together that roughly doubles the play between Rushes: about 7 matches from one to the next before, about 17 now (a rough estimate, from about 2–3 Drops per match). The recharge carries over to the next level of the run (`RUSH_COOLDOWN_DROPS`, `Game.rushCooldown`, the `rushRecharged` event).
  - **Dizzy-Tick** still adds half a meter or 8 s to a running Rush, and is now also the one way to cut a recharge short: it ends it on the spot ("Rush recharged!") and then fills the meter.
- **Gradual but obvious:** hues walk round the color wheel one step per level and darken toward level 10, so no two neighbours look alike but nothing jumps.
- **On a new level:**
  - The new backdrop floods out of the jar as a wobbly jelly blob with a ripple ring (a plain crossfade with reduced motion).
  - A bouncy stage card shows "LEVEL n", the theme name, the Jelly count, the speed and the lap.
  - The jar jiggles and a rising four-note flourish plays in the new key.
  - The result screen already says what's next ("Next: Level 3 · Mint Meadow").
- **Menu:** the start-level slider shows the theme name and previews its backdrop.
- **Tuning panel:** "Next level ▸" jumps straight to the next stage, to preview the transitions.

## Phase 3: 2-player versus (done)

**Try it:** run `npm run dev` on the PC. The room server runs inside the dev server.
Open `http://<PC's Wi-Fi address>:5173` on both phones (the dev server prints the address).
Tap **Play with a friend**.
One phone creates a room; the other scans the QR code, types the 4-letter code, or taps the room under "Rooms nearby".

Versus can't run inside the published Claude artifact, because its sandbox blocks connections to other servers.
Solo play still works there.

- **Rooms:** 4-letter codes with no I or O. The QR code links straight into the room.
  "Rooms nearby" lists open rooms on the same network.
- **Handicaps:** each player picks their own level (1–21) and speed. Both get the same Drop sequence.
  The host picks best of 3, 5 or (since 1.19) 7 (first to 2, 3 or 4 wins); the server falls back to best of 3 for any other value (`toBestOf` in [protocol](packages/protocol/src/index.ts)).
- **Who sent it** (since 1.19): when garbage is on its way to you, a shooting star with a rainbow tail zips across the top of your jar towing a "from Dad" name tag, pauses a beat mid-jar so you can read it, then zooms off (about 1.7 s, with a quick sparkly "wheee"). It's one thin, see-through lane over the top of the jar; if several attacks arrive at once they stack in up to three lanes. The garbage telegraph and landing are unchanged. Uses the `from` the server already sends with each attack.
- **Your name** (fixed in 1.20): Settings, the score board and the friend screen all keep the name under one key in one format (`jellyjar.name`, a JSON string, via [nameStore.ts](packages/client/src/ui/nameStore.ts)). Before 1.20 the friend screen saved plain text and Settings saved JSON, so a name could show up in rooms with quote marks or vanish from the home screen; names saved either way by older versions still load.
- **Polish** (1.21): in-game tips (controls, Fever, Rush) appear as a glass card inside the jar's empty upper part instead of over the Next box and counts, and go away on the first touch or key ([tip.ts](packages/client/src/ui/tip.ts)). On phones the score card shows a ❚❚ pill so it reads as the pause button (the whole card still pauses). Each Jelly and its count sit 4px apart as one pair, and shrink together in narrow versus strips. The Rush button has a 6px larger touch target than its circle, and the Rush and Drop corner buttons fade to see-through while Jellies or a Drop are under them. The jar mouth (the two spawn columns, where an overflow happens) glows amber once either column is 11 high, pulsing red as it nears the top. During a Rush the time left drains down the left wall, with a gold halo outside the candy-striped rim. Pause-screen toggles show a ✓ and a blue tint when on. New game has a Back button and sheet back arrows are 44px. Room lobby: tap the code or QR to share the join link (share sheet on phones, else copied with a "Link copied!" note), the hint says friends can scan with their phone camera, and −/+ buttons beside the level slider set an exact handicap. The 1-opponent mini-jar fills the strip's height (about 40×80 on a phone).
- **Toon Blobs** (1.22, solo only, Level 5 and up): a chain of 2 or more earns a Toon Blob, which parachutes into the shortest column (never the two spawn columns). It never joins a normal match, but since 1.26 it is a wildcard for its own trigger: 2 Jellies of one color in a straight line with it (both on one side, or one each side) make 3 and set it off. A straight run of 3 of one color (2 during a Sugar Rush) touching any side of it still does too. The line, the blob and its power pop as one more chain step. **Boom-Boom** blasts the 3×3 around it. **Zap-Zany** zaps its whole row and its whole column at once, in a lightning cross. **Ka-Poof** magics away up to 4 Jellies of the trigger color, lowest first. Since 1.24 a level can earn more than one, one at a time: once the first has gone off, the next chain of 2 earns a second, always a different one. Since 1.47 a level can earn a third: after the second has gone off, the next combo is skipped and the one after that brings it (`TOON_PER_LEVEL` 3, `TOON_SKIP_FROM` 2, `Game.toonSkipped`). A run deals them from a shuffled bag so the same one never comes twice in a row, within a level or across levels; a "Meet the Toon Blobs!" card shows once, on the first Level 5. The other Jellies react: while a blob winds up they cower in terror (pale, shaking, huge pinprick-pupil eyes locked on it, screaming, leaning away, with a chorus of frightened "eep!"s), and once it goes off a shockwave rolls out through the stack, pushing everything away from the blast, while they stare at the spot with starry eyes and dropped jaws to an awed "ooooh". Since 1.26 the blast is a show: the blob's name lights up, it ducks in a startled crouch, then goes into its act under a spotlight that dims the rest of the jar, to waves of "eep!"s and a drumroll that climbs into the bang (1.6 s in all). The board then holds for a second, holes open and the spotlight fading, so the awed faces can be seen before everything falls. Rules are in [toon.ts](packages/core/src/toon.ts), drawing in [render/toon.ts](packages/client/src/render/toon.ts). Versus has none.
  - **1.33 changes:** Boom-Boom's blast is a diamond 2 steps out (the 3×3 plus two more cells each straight way, 12 cells around it; `BOOM_REACH`), and Ka-Poof takes up to **6** Jellies (`SLICK_MAX`). A blob now lands in a random safe column within 3 rows of the lowest (`TOON_LAND_SLACK`), not always the single shortest one; spawn columns and nearly full columns are still out. Boom-Boom's arrival says "Coming in hot!". The Level 5 card is shorter and plainer ("Make a chain and a zany helper parachutes in…", one short line per blob, "Got it, let's play!").
  - **Rename** (1.34): Slick-O is now **Ka-Poof**, a name that says what it does (makes Jellies vanish) and no longer sounds like the upcoming Squish-O. Only the on-screen name changed: the internal id stays `slick`, so saved runs carry on.
  - **Six blobs** (1.34): three more join the bag, so a run meets all six within three levels (rules in [toon.ts](packages/core/src/toon.ts), design notes in [docs/design/toon-blobs-expansion.md](docs/design/toon-blobs-expansion.md)). **Squish-O**, a smug gunmetal squeezebox, stretches up tall and slams down: every Drop pair in the jar comes apart and the loose halves fall into the gaps, which can set off new matches (`unlinkAll`; since 1.39 everything floating drops, Jellies too, see **Squish-O slam** below). The Jellies brace with eyes squeezed shut, get squashed flat as pancakes by the slam, and see stars. **Dizzy-Tick**, a pewter alarm clock with spiral eyes, rings itself silly: it adds half a Sugar Rush meter (or 8 s to a running Rush, up to a full one), and the next 3 Drops hover at the top until you drop them, up to 6 s each (`TICK_*`; since 1.38 they're frozen for 8 s and can be moved freely, see **Free grip** below). A pocket-watch pill by the jar mouth counts them down (×3, ×2, ×1). The Jellies go spiral-eyed, float frozen in slow motion when it goes off, then get sleepy. **Copy-Cat**, a striped mime chameleon in a beret, paints every cell in its 3×3 the trigger color one splat at a time, then pops the joined cluster of that color, up to 14 cells, nearest first (`COPY_MAX`). Each repainted Jelly does a double-take at itself; the rest end up quietly relieved. Ka-Poof's finale word is now "POOF!". The "Toon Blob earned!" popup is gone: the blob's arrival line says it.
  - **Toons of Interest** (1.34, [ui/screens.ts](packages/client/src/ui/screens.ts)): the first Level 5 now opens a police lineup instead of the three-blob card. All six stand against a height chart holding numbered placards, each with its own pose; tapping one fires a flash bulb and reads a deadpan hint ("Anger issues. Big ones.", "Identity theft is not a joke. It's a hobby."). It teases instead of explaining: "Chains attract them. Whatever you do, don't line up 2 Jellies with them." Button: "I didn't see nothin'." It has its own seen key (`jellyjar.seen.toons6`), so players who saw the old card see it once.
  - **One-liners** (1.34, [render/bubble.ts](packages/client/src/render/bubble.ts)): each blob talks in a small speech bubble by its head, like an artillery tank's taunt before it fires: short, readable, gone before the action lands. It replaces the 1.33 comic cut-in strip, which swiped across the jar. When a blob parachutes in it says its arrival line (`TOON_ARRIVAL`, 1.9 s): "Coming in hot!", "New sheriff in town!", "For my next trick…", "Scooch over!", "Did I miss anything?", "Don't mind me…". When it goes off it says a catchphrase (up to 1.3 s, so it's gone before the bang), one of four per blob dealt from a shuffled deck: all four come up before any repeats, never the same one twice in a row. Boom-Boom "Lights out, Jellies!" / "I've got a short fuse!" / "Anger management? Pass." / "Hit the deck, squishies!"; Zap-Zany "Yee-haw, lights on!" / "Shocking, ain't it?!" / "Reach for the sky!" / "Draw, ya varmints!"; Ka-Poof "Now you don't!" / "Pick a color, any color!" / "Abraca-jelly!" / "No refunds, folks!"; Squish-O "Ten tons of hug!" / "Everybody, suck it in!" / "Personal space? Pfft." / "Squish-a-roonie!"; Dizzy-Tick "Five more minutes!" / "Hold everything!" / "Time flies. You don't." / "Wakey wakey, rush hour!"; Copy-Cat "Nice color. Mine now." / "Who wore it better?" / "Copy that!" / *mimes loudly* (a line in asterisks shows in italics). The bubble sits above the blob when there's room (below it otherwise), stays inside the jar, and points its tail at the blob. The spotlight, crouch, drumroll and the Jellies' reactions are unchanged. Reduced motion fades it in instead of popping.
  - **Babble and screams** (1.35, [audio/audio.ts](packages/client/src/audio/audio.ts)): whenever a blob's speech bubble appears (arrival and trigger), it talks in a sped-up, chipmunk-pitched gibberish voice that follows the line: one syllable per chunk of letters, pauses at spaces and punctuation, a rise on "?" and a punch on "!", cut off when the bubble goes (`toonTalk`). Each blob has its own voice (`BABBLE`): Boom-Boom a low, angry grumble, Zap-Zany a twangy drawl, Ka-Poof a smooth showman, Squish-O a slow, smug baritone, Dizzy-Tick a frantic squeak, Copy-Cat a sing-song mimic. The Jellies' reactions are louder and follow the blast: "eep!" waves through the wind-up, a 5-voice "AAAH!" scream right on the bang, then a reaction to what it did: "ow!"s after Squish-O, a confused "huh?" after Copy-Cat, a big sleepy yawn after Dizzy-Tick, and an awed "ooooh" after the rest. The drumroll is quieter so they come through. A **Voices** toggle in Settings (on by default) mutes all the talking, Jellies and blobs, and keeps the sound effects and music.
- **Apothecary Confectionery look** (1.23): menus and the HUD cards are Midnight Berry glass (`#1c172e`) with a 2px sugar rim (`#3a2e5c`) and a thin highlight along the top edge ([theme.ts](packages/client/src/render/theme.ts) for the canvas cards, the 1.23 block at the end of [style.css](packages/client/src/style.css) for the rest). Headings, buttons and in-game callouts use **Fredoka** (OFL, bundled from `@fontsource/fredoka`, Latin 600 and 700 only), so Android no longer falls back to a plain font; scores and levels keep the system font. Buttons are candy-coated: a glossy top and a darker lip they press down into. The jar is a physical jar: a flared glass funnel with a rolled collar over the two spawn columns (the mouth, where Drops come in and an overflow ends the run), a thick glass base and a soft backlight behind the middle. Each stage keeps its own backdrop and jar colors, and the funnel and base take the stage color.
- **Rounds:** the first player to empty their jar wins the round, and an overflow hands the round to the other player.
  After 3 minutes, overtime lifts both players to at least Hi speed.
- **Attacks:** clearing 2+ lines in one Drop sends that many garbage segments, using the existing rules.
  You see the warning droplets and hear the cue, and the opponent's mini-jar flashes.
- **Opponent view:** a live mini-jar with the opponent's name, Jellies left and round pips.
  It sits in the top strip in portrait and under the Jelly counts on wider screens.
- **Dropped connections:** the phone reconnects on its own and keeps its seat for 15 seconds.
  A tab that reloads mid-round gives up only that round, and the match carries on.
  Leaving mid-match hands the opponent the match.
- **No pausing in versus:** the pause box opens a "Leave match?" menu while the round keeps running.

**How it's built:** the server is a referee and relay, not a simulator.
Each phone runs its own deterministic game. The server hands out seeds, forwards attacks and board snapshots, and judges results.
Board snapshots are plain strings with one character per cell (`CELL_CODES` in `packages/protocol`).
New special Jellies or falling items only need a new code and client drawing, with no server change.

**Internet play** (not just the same Wi-Fi) needs the server hosted somewhere public.
`npm run serve` already builds the game and serves it with the room server on one port, ready for a host.

## Phase 4: free-for-all and the app (done)

### 3–4 player free-for-all

- **Rooms hold up to 4.** A match starts when at least 2 players are in and everyone is ready. With 2, it's the duel from Phase 3.
- **Attacks go to the leader:** your garbage lands on whoever has the fewest Jellies left, with ties picked at random.
  Everyone sees that player's mini-jar flash. This keeps a runaway leader in check.
- **Elimination:** an overflowing jar is out for the round ("OUT" on everyone's mini-jar, and "You're out · watching the others" for that player).
  The first to empty their jar wins the round, and so does the last jar standing.
- **Leaving** a 3–4 player match just takes you out; the rest play on.
  If only one player is left, they win.
- **Screens:** in portrait the strip shows 2–3 compact mini-jars (name, round pips, Jelly count).
  On wider screens they stack under the Jelly counts. Round and match cards show standings.

### Android app (Capacitor)

The app bundles the game, so solo play works offline. Versus needs a room server.
By default the app uses the dev PC's Wi-Fi address from build time (`ws://<PC>:5173/ws`).
Change it under **Play with a friend → Room server**, or build with `VITE_RELAY_URL=wss://your-host/ws` for a hosted server.
Friends without the app can scan the room's QR code and join in their browser from that server.

- **Haptics:** uses the phone's haptic engine instead of the browser's vibration (`src/haptics.ts`).
- **Back button:** pauses (or opens "Leave match?" in versus) instead of quitting mid-round.

To build:

1. `npm run app:sync` builds the game and copies it into `packages/client/android`.
2. Then either open `packages/client/android` in Android Studio and press Run with a phone plugged in (USB debugging on),
   or run `npm run app:apk` (with `JAVA_HOME` pointing at Android Studio's `jbr` folder).
   The APK lands in `packages/client/android/app/build/outputs/apk/debug/app-debug.apk`.
3. Run `npm run dev` on the PC so the app has a room server on the Wi-Fi.

The app ID is `app.jellyjar.game` (`packages/client/capacitor.config.ts`); change it before publishing to a store.
The iPhone version uses the same code, but it has to be built on a Mac (`npx cap add ios`, then Xcode).

## Web app (PWA)

The game installs from the browser like an app, with no store involved:

- **Android (Chrome):** open the site, then tap the menu (⋮) → **Add to Home screen** / **Install app**.
- **iPhone (Safari):** open the site, then tap **Share** → **Add to Home Screen**.

It opens full screen with its own icon. Since 1.31 the manifest asks for true full screen (`"display": "fullscreen"`, falling back to standalone), so Android hides the status bar too, and the home-screen icon opens `./?app=1`. On a phone, if the installed app ever opens with Chrome's title-and-address bar on top (an older install whose settings Chrome hasn't refreshed yet, or a plain shortcut), the first tap asks for full screen through the Fullscreen API, which hides that bar. Solo play works offline once the app has been opened online, because the service worker in `public/sw.js` caches every built file.
Each launch checks for a new version.
Versus always needs the room server.
Icons come from `npm run icons -w @jelly/client` (`scripts/icons.mjs`).

**Hosting:** split in two (since 1.1):

- **The game: GitHub Pages**, https://canaroo.github.io/jelly-jar/. `.github/workflows/pages.yml` runs the tests, builds with `JELLY_STATIC=1` (rooms use `VITE_RELAY_URL`, not the page's host) and publishes on every push to `main`. It never sleeps, so the game opens instantly.
- **The rooms: Render** (`render.yaml` + `Dockerfile`), wss://jelly-jar.onrender.com/ws. Free tier: it sleeps after 15 idle minutes and takes about a minute to wake, so only a friend match waits. Every other address there redirects to the Pages game (`WEB_URL`), so old links and installs land on the new site.
- **Self-hosting:** `npm run serve` (or the server without `WEB_URL`) still serves the game and rooms on one port.

The site must be on HTTPS for the install prompt and offline support; these hosts provide it.

## Versions and updates

The version (`1.0`, `1.1`, … `1.17`) lives in `packages/client/app-version.json` and shows at the bottom of the start screen.

- `npm run bump` raises the point version (1.4 → 1.5). Do this for every change.
- `npm run bump -- major` starts a full new version (1.5 → 2.0).

The Android app's version name and code (`1.17` → 1017) come from the same file.

**How players get updates:** each build publishes `version.json`. When the game opens, or comes back after 10+ minutes in the background, it compares that file with its own version.

- If the server has a newer one, the web app downloads it, reloads, and shows "Updated to version X".
- **No accidental exits** (since 1.6, web/PWA): during a round, a back swipe or the back button pauses the game (in versus it opens the room menu) instead of leaving the page, and closing or reloading the tab asks first. The Android app already handles its back button.
- Mid-round or in a versus room it never reloads. It downloads in the background and says the new version loads next time.
- The Android app can't replace its own code, so it says a new version is out (install the new APK).

## Next

New special Jellies and falling items: they need a new board code in `CELL_CODES` plus drawing and rules in `core` and the client.
The room server doesn't change.
Internet play needs the server hosted (`npm run serve` is ready for it).
