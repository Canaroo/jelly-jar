# Jelly Jar: a design and game-flow review (version 2.8)

December 2026. Written for **casual adult players**, open to a bold rethink of the look. It's a review only: nothing in the game was changed.

**How it was done:**
- I took every screen on a Pixel 7-sized browser: first launch, home, Settings, Scores, How to play, Get ready, the Journey map and stage sheet, stage start, play, pause, the result cards, Multiplayer, and a desktop window. They're in [`shots/`](shots/).
- I read the stylesheet and the screen code to check what the screenshots suggested.
- Some numbers come from the code: `style.css` uses **134 different colours, 32 corner radii and 50 shadow styles**, and the menu and card code contains **91 emoji**.

## The short version

Jelly Jar has a strong character at its heart. The jellies have faces and personalities, the Journey map is hand-lettered and full of life, and the juice (pops, chains, tallies) feels good. **But the game is wearing three different outfits.** Only one of them is its own, and the most common one is the generic "dark glass card" that makes apps look machine-made.

The fix is not more decoration. It is choosing the outfit the Journey map already wears and dressing every screen in it.

The suggestions below are ranked:
- **P0 (broken or inconsistent now):** fix soon, mostly small.
- **P1 (identity):** the work that removes the generic feel. It's the biggest change and the biggest gain.
- **P2 (flow and mechanics):** tweaks that make the game easier to read and more motivating.
- **P3 (polish).**

---

## P0: broken or inconsistent now

*Done in 2.9.*

### 1. The first stage opens with two cards on top of each other
![Stage card under the controls hint](shots/11-stage-card.png)

On a new player's first stage, the controls hint ("Drag to move · tap to rotate · flick down or hold ⤓ to drop") is drawn **across the middle of the stage card** ("STAGE 3-2 · Mint Meadow"). Neither can be read properly. This is the very first moment of play, so it is the first impression.

- **Fix:** show the hint only after the stage card has floated away (the card's own timer already knows when), or put the hint at the bottom of the jar, near the thumb.

### 2. The "Psst… tap the falling Drops!" tip covers other screens
![Tip over the Scores screen](shots/06b-scores-phone.png)

The home screen's toy hint keeps showing until the player taps a falling Drop. Many players never will. Meanwhile it floats over **Scores, How to play and other sheets**: it covered the "No scores yet" text and How to play's **Skip** button in the test.

- **Fix:** show it only on the home screen itself, only for a few seconds, and retire it for good after it has been seen 2–3 times, tapped or not.

### 3. The same thing goes by different names

| Thing | Where | Name used |
|---|---|---|
| Sound | Settings | **Sound effects** |
| | Pause | **Sound** |
| Vibration | Settings | **Vibration** |
| | Pause | **Haptics** |
| Landing outline | Settings | **Landing preview** |
| | Pause | **Ghost** |
| Hold to drop | Settings | **Hold to drop faster** |
| | Pause | **Hold drop** |
| D-pad | Settings | **On-screen buttons** |
| | Pause | **Buttons** |
| Speeds | Scores, This phone list | **Low / Med / Hi** |
| | Get ready, map, stage sheet, away card | **Slow / Medium / Fast** |
| Playing with friends | Home button | **Multiplayer** |
| | Its own screen | **Versus** |

The two settings lists don't hold the same switches either:
- **Flick down to drop** and **World scores** are only in Settings.
- **Fever music** and **Voices** are only on the pause screen.

A player who turned something off mid-game can't find it in Settings under the same name.

- **Fix:** define every option once (name, one-line hint, where it appears) and build both lists from that one definition. Use Slow / Medium / Fast everywhere, and call the mode "Versus" or "Multiplayer", not both.

### 4. Half of every screen falls back to the phone's default font
![Versus screen: the title is in Fredoka, the paragraph in the system font](shots/19-multiplayer.png)

- **Fredoka** (the round display font) is loaded only for headings and buttons, at two weights (600 and 700).
- Body text, notes and helper lines ask for `ui-rounded / SF Pro Rounded / Nunito`. Android phones have none of them, so they show **Roboto**, the most "default app" font there is.
- On an iPhone it looks fine; on Android it looks generic. See the paragraph on the Versus screen or the empty-board note on Scores.

**Fix:** bundle Fredoka 400/500 as well (it's small), and make it the font of the whole page. Keep Permanent Marker for the shouted, hand-lettered moments only.

---

## P1: identity, or how to lose the generic feel

*Done in 3.0.*

### 5. Three visual languages are fighting

| | **A. Glossy candy** | **B. Dark glass card** | **C. Ink sticker** |
|---|---|---|---|
| Where | Home buttons, falling pills, the jellies | Settings, Scores, Get ready, pause, result cards, Versus | Journey map, stage sheet, stage card, "SPECIAL!" ribbons, away card, How to play pictures |
| Looks like | Gradients and a shiny highlight bar | Navy or purple panel, a thin lavender border, blue iOS toggles, grey helper text | Thick dark outlines, hard offset shadows, hand lettering, stripes |
| Feels | Toy-like | **Generic app or AI template** | **Jelly Jar** |

![Home: glossy candy](shots/04-home.png) ![Settings: dark glass](shots/05-settings.png) ![Map: ink sticker](shots/09-map.png)

Language B is what reads as "AI-made":
- a centred, rounded dark card with a 1px border;
- a gradient primary button;
- stacked blue segmented controls;
- iOS switches;
- small grey explanatory paragraphs.

It's also where players spend the most time outside the jar: Settings, Scores, pause and every result card. The jump is sharpest in Journey, where you go from the hand-drawn map into a glass result card and back.

**Recommendation: make C, the ink sticker style, the house style, and bring A's colour into it.** The map already proves it works, and no other game looks quite like it.

### 6. A concrete art direction: "the candy-shop jar label"

The game is called Jelly *Jar*, and the map's stages are already jars with lids. Make every panel a **jar label**:

- **Surfaces:** a warm cream or paper card instead of navy glass. Text is dark ink on cream; dark backgrounds stay only behind the jar and the map.
- **Edges:** one 3–4px ink outline (the map's `#17111f`) and one hard offset shadow (`0 6px 0 ink`) for everything that can be pressed. No soft glows, no 1px borders.
- **Headers:** a red-and-white or pink-and-white stripe band, like the map's candy path, with the title hand-lettered across it.
- **Colour:**
  - the three jelly colours (red, blue, yellow), plus pink for Journey and gold for stars and prizes;
  - one ink, one cream, one night background;
  - that's about **10 tokens** instead of 134 colours.
- **Shape:**
  - **4 radii** (small, medium, large, pill) instead of 32;
  - **2 shadows** (a pressable one and a lifted one) instead of 50.
- **Type:**
  - Fredoka for everything you read;
  - Permanent Marker for exclamations only ("Stage cleared!", "While you were away…", "Next up!");
  - nothing smaller than 12px.
- **Sheets:** slide up from the bottom like the Journey stage sheet, instead of a centred card floating over a blurred jar. They're closer to the thumb and consistent with Journey.

The home screen keeps its glossy buttons, but they get the ink outline and hard shadow so they belong to the same family as the map.

### 7. Swap the emoji for the game's own pictures

There are 91 emoji in the menus and cards: 🐌🐇🚀 for speeds, 🎵🔥🔇 for music, 🍬🔗⚡💥🎈🎯 in How points work, ☠👑🏴‍☠️🌍 in the alerts.

- They look different on every phone.
- They clash with the hand-drawn art.
- They're a hallmark of generated UI.

**Replace them with a small set of ink-outlined icons drawn like the map**, or better, with the jellies themselves:
- a sleepy jelly for Slow, a running one for Fast;
- a jelly wearing headphones for music;
- a jelly with an eyepatch for the beaten-score skull.

The trophy, gear and question-mark icons on home are already custom SVG, so they show it can be done.

### 8. Replace stock controls with jelly ones

- **Switches:** a small jelly that's asleep (off) or awake and bouncing (on), instead of blue iOS switches.
- **Tabs and segmented controls:** chunky sticker tabs, with the chosen one "pressed in" (no shadow) instead of filled blue. Scores currently stacks **three rows** of identical blue segments, which is the most template-like screen in the game. Make the period and speed one compact row, e.g. a speed picker shaped like the three jellies.
- **Back and close:** every sheet has a ‹ chevron *and* a big **Back** or **Done** button. Keep one: the big one, at the bottom, near the thumb.

### 9. Give the jar one voice, and say less

The copy is two different people:
- One is playful: "Psst…", "Wheee!", "Too slow!", "The jar remembers."
- The other writes help-desk notes: "Save & exit keeps this exact spot: Continue picks it up later, once. Ending the run saves your score. The next run starts at Level 1."

Generated UIs also lean on middot strings, like "Journey · stage 3-2 · ★ 13" and "World 3 · Sugar Rush · Slow speed".

- **Pick the playful voice**, and keep each line to one short sentence. If a setting needs a paragraph, the explanation belongs in How to play, not under a switch.
- **Use layout, not middots:** a big stage number, a smaller place name, then the stars as stars.

---

## P2: game flow and mechanics

*Done in 3.1, except item 15 (desktop framing), which is still open.*

### 10. Scores only covers Endless, and doesn't say so
![Scores](shots/06-scores-world.png)

The home screen's **Scores** opens only the Endless boards, under the labels Low / Med / Hi. Journey is the main mode, but its boards are only reachable by tapping each stage on the map.

- **Fix:** make Scores a hub with two tabs.
  - **Journey:** your total stars, your rank on each stage you've played, and the ☠ stages someone beat you on, each one tap away from playing.
  - **Endless:** the current boards.
- This also gives the 2.7/2.8 beaten-score alerts a permanent home, not just a pop-up.

### 11. Let players play before teaching them

A brand-new player can meet all of these:
- the intro cinematic;
- **How points work** (shown before the first level);
- the controls hint;
- the flick tip;
- the Sugar Rush intro and the Toon Blob intro;
- the Fever hint;
- the home screen's "tap the Drops" tip.

Each one is reasonable, but together they stack up. Casual adults want to drop a piece within seconds.

- **Fix:**
  - Skip How points work before the first level. The result card's tally already explains the score line by line, so offer "How points work" *there*, after the first clear, when the player has a score to wonder about.
  - Show at most one tip per session.

### 12. "75 under par +1,500" reads backwards
![HUD par pill](shots/12-play-start.png)

At the start of a stage, the par meter says "**75 under par**". Before any Drop has fallen, the player is told they're already under par. Golf wording also takes a moment to decode for many people.

- **Fix:** say what it is, a shrinking bonus.
  - "Bonus **+1,500** · 20 per Drop left" during play;
  - "Par reached: no bonus" once it's gone.
- The meter's look can stay as it is.

### 13. The loss card says "So close" whatever happened
![Loss card](shots/15-stage-result.png)

"Jar overflowed · So close. Same jar, same Drops: try it again!" shows whether you popped 31 of 32 Jellies or 2.

- **Fix:** show real progress, e.g. "You popped **18 of 32** Jellies" with a little bar, and keep "So close!" for when you nearly had it. Seeing real progress is what makes "Retry" tempting.

### 14. The home screen's toy competes with Play
![Home on desktop: the logo mid-scatter, Drops over the buttons](shots/20-desktop-home.png)

The falling Drops are charming. But they fall *over* the logo and the buttons, bump the title letters about (on desktop the logo was half scattered when the screen settled), and a hint asks you to play with them.

- **Fix:** keep the Drops behind the buttons and logo (or only in the margins), and let the title letters always come back into place.

### 15. Desktop is a phone column in a big dark room
![Map on desktop](shots/21-desktop-map.png)

On a laptop, the map and the jar are a narrow strip, and the map ends above the Play bar, leaving a gap. Casual players do open games on laptops.

- **Fix:**
  - Frame the column as a physical jar or a candy-shop shelf, with the side space used for the world's theme art.
  - Let the map fill down to the Play bar.

---

## P3: polish

*Done in 3.1, except item 18 (zoom), left as it is.*

16. **Tiny text:** 27 style rules use 8–11px text, including the HUD's STAGE and SCORE labels at 8px. Raise the minimum to 12px for adult eyes on small phones.
17. **The jar's top panel is a fourth mini-style** (glassy frames with light borders). Give it the ink-outline treatment too, so the play screen and the map match.
18. **Zoom is disabled** (`user-scalable=no`). That's common for games, but with the font-size fix above it matters less. Leave it, or allow zoom on menu screens only.
19. **The world colours on the map don't always match the names.** For example, World 1 "Sunny Shelf" is blue sky. Small, but worth aligning when the art pass happens.

---

## What's working (keep it)

- **The jellies.** Faces, reactions, idle bounces, the last-Jelly bow. This is the soul of the game, and the redesign should put them everywhere.
- **The Journey map.** The best-looking part of the game and the template for everything else.
- **The juice.** Tiered pops, fly-to-score, chain totals and the tally all make points feel earned.
- **The motivation loop.** Stars, par, world rank with neighbours and beaten-score alerts give casual players a reason to come back.
- **Care for comfort.** Reduced-motion support, sound switches and a careful flick-drop guard.

## Suggested order

1. **One small release (P0, items 1–4):**
   - the overlapping cards;
   - the stray tip;
   - one shared settings list with consistent names;
   - Fredoka everywhere.

   Small, low-risk, and it removes the most visible rough edges.
2. **A design-token pass:** colours, radii, shadows and type as named tokens. It's invisible to players, but it makes the next step quick and keeps the game consistent from then on.
3. **The jar-label redesign (P1, items 5–9):**
   - one screen first (pause or the result card) to settle the look;
   - then the rest;
   - then the emoji swap.
4. **Flow tweaks (P2):** the Scores hub, the onboarding diet, the par wording and the loss progress.
