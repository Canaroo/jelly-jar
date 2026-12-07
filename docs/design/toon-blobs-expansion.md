# Toon Blobs expansion: three new blobs (design spec)

Status: **signed off with the defaults in §7 (D1–D3), and the D4 rename is done.** No code for the new blobs yet. Catchphrases are settled (§8); the first three blobs already use theirs in the game.

This spec turns the feature brief (Squish-O, Dizzy-Tick, Copy-Cat) into rules that fit the engine as it is today. Where the brief and the shipped code disagree, the code wins, because the brief also says *the mechanics remain unchanged*. Every disagreement is listed in [§6](#6-where-the-brief-and-the-code-disagree) so you can overrule any of them.

---

## 1. What stays exactly the same

All of this is in the code today. The new blobs plug into it without changes.

| Rule | Where it lives |
|---|---|
| Solo only, Level 5 and up (`TOON_MIN_LEVEL = 4`, 0-based). Versus has none. | `core/src/toon.ts`, `game.ts` |
| Earned by a chain of 2 or more. Up to **2 per level** (`TOON_PER_LEVEL = 2`), only one on the board at a time, and the second is always different from the first. | `game.ts` `stepSettle` |
| Dealt from a **shuffled bag** that survives across levels. The same blob never comes twice in a row, even across a level change or a bag refill (`toonLast`). | `client/src/main.ts` `startLevel`, `toonBag()` |
| Parachutes into a random safe column: never the two spawn columns, never a nearly full one, and at most 3 rows taller than the lowest (`TOON_LAND_SLACK`). | `pickToonColumn()` |
| **Trigger:** the blob is a wildcard. 2 Jellies of one color in a straight line with it set it off. So does a straight run of 3 of one color touching any side of it (2 during a Sugar Rush). | `toonTrigger()` |
| **The show:** startled crouch, name lights up, spotlight dims the jar, the Jellies cower, a one-liner in a speech bubble by its head, drumroll into the bang (1.6 s, `TOON_FIRE_FRAMES`), then a 1 s hold of awed faces (`TOON_AFTER_FRAMES`). The trigger line and the blob pop, plus whatever its power does, as one more chain step. | `game.ts` `fireToon`, `render/jar.ts`, `render/bubble.ts` |

With six kinds in the bag, a run meets every blob within 3 levels (2 per level).

---

## 2. Why these three: the roster as a set

The first three all do the same kind of thing: they **remove cells**. Each new one changes something else about the jar, so all six play differently.

| # | Blob | What it changes | Shape of the power | When you're glad to see it |
|---|---|---|---|---|
| 1 | Boom-Boom | Space: removes an area | Diamond, 2 steps out (12 cells) | Something is buried in a clump |
| 2 | Zap-Zany | Space: removes lines | Its whole row and column | A tall column or a wide shelf is in the way |
| 3 | Ka-Poof | Color: removes one color | Up to 6 of the trigger color, lowest first | One color is choking the jar |
| 4 | **Squish-O** | **Structure:** gravity | Breaks every Drop pair; loose pieces fall into the gaps | The stack is full of holes and hanging pieces |
| 5 | **Dizzy-Tick** | **Time:** your tempo | Next 3 Drops hover until you drop them, plus a Sugar Rush boost | Speed is getting away from you |
| 6 | **Copy-Cat** | **Identity:** turns neighbors into the trigger color | Repaints its 3×3, then pops the joined cluster | The area around it is a mess of mixed colors |

They also chain well together. Squish-O drops pieces into new matches, which can earn the next blob. Dizzy-Tick's hover makes it easy to set up the 2-Jelly line a blob needs. Copy-Cat makes a big single-color pop, which fills the Rush meter Dizzy-Tick works with.

---

## 3. The three new blobs

The look follows the house style: drawn in unit space like a Jelly, a thick ink outline, a bold silhouette that still reads at about 40 px, and **no body color that could pass for Red, Blue or Yellow**. The first three are charcoal, porcelain and silver-lilac. The brief's colors are adjusted below where they broke that rule.

The humor targets teens and adults: deadpan, a bit of attitude, slapstick with a straight face.

### 3.1 Squish-O: the squeezebox heavy

**Concept.** An accordion that wants to be a hydraulic press. It's sure it is the strongest thing in the jar, and it's right, but only downward.

**Look.**
- A squat, boxy body made of **gunmetal pleats** (bellows) with **brass** corner plates and a stamped "10 TON" plate on its belly. This replaces the brief's bronze-and-plum: plum reads too close to Red at small size.
- Heavy-lidded, unimpressed eyes, one eyebrow up, and a tiny chin strap like a weightlifter's belt.
- **Idle:** the pleats breathe in and out on the music's beat, with a little wheeze puff at the end of each out-breath. Every few seconds it does a smug "flex" by clenching its pleats.

**Power: everything falls into place.**
1. The trigger line and Squish-O pop as usual.
2. **Every Drop pair in the jar is unlinked.** Horizontal pairs are cut in two, and so are vertical ones.
3. The normal settle loop runs. Every loose piece falls until it rests on the floor, a Jelly or another piece. The holes under "shelf" pieces fill in.
4. Any new runs of 4 (3 in a Rush) pop as ordinary chain steps, so they also count toward earning the next blob.

Jellies stay where they are, because they're anchored in this game (`gravity.ts`). That keeps the level's layout readable. See decision **D1**.

**Reactions and finale (1.6 s show).**
- **Wind-up:** Squish-O sucks in a huge breath. Its pleats stretch it up to about 3 cells tall, like a cartoon accordion being pulled, and its shadow grows over the stack. **The Jellies brace:** they puff their cheeks, screw their eyes shut and grit their teeth, and the ones right under the shadow look straight up in horror. The cowering "eep!"s come in waves.
- **The slam:** it drops like an anvil. A big **"SQUISH!"** word-burst, a 100 ms vertical screen bounce, and a dust ring along the floor of the jar. **Every Jelly squashes flat like a pancake** (very wide, very short), then springs back with a wobble and a *boing* chord.
- **Aftermath:** while the loose pieces rattle down into the holes, the Jellies have **dazed, dizzy faces** with little stars circling, and one or two show a delayed "ow."

### 3.2 Dizzy-Tick: the wind-up alarm clock

**Concept.** A twin-bell alarm clock on too much coffee. It's always running late, and somehow that makes *you* early.

**Look.**
- A round **pewter/silver** clock body with **two brass bells** and a hammer on top, a crooked winding key at the back, and the face as its face: the hour and minute hands are its eyebrows.
- **Spiral (hypnotic) eyes** that spin the wrong way.
- The brief's all-gold body would read as Yellow (Amber Citrus), so the gold is only on the bells and trim.
- **Idle:** it rocks side to side like a metronome, *tick… tock*. The bells jitter now and then, and it nervously checks a tiny wristwatch it shouldn't have.

**Power: time out.**
1. The trigger line and Dizzy-Tick pop as usual. No extra cells pop: its power is time, not destruction.
2. **Sugar Rush boost:** if no Rush is running, the meter gains **+50%**, and if that fills it, the "Rush ready" alert fires. If a Rush *is* running, it gets **+8 s**, capped at the full 30 s.
3. **Hover ×3:** each of the next **3 Drops** hovers at the top of the jar **until you soft-drop or hard-drop it**, instead of for the usual ~0.6 s. You can move and turn it freely while it hovers. A small **pocket-watch pill reading ×3 / ×2 / ×1** sits above the jar mouth while the effect lasts. There's a safety cap of **6 s** per Drop so a run can't stall forever; see **D3**.

Both effects use systems the game already has: `hoverTimer` (spawn hover, already ended by soft drop) and `rushMeter` / `rushFrames`.

**Reactions and finale (1.6 s show).**
- **Wind-up:** the bells start ringing and won't stop. The hammer becomes a blur, the clock face spins round and round, and its spiral eyes whirl. **The Jellies panic:** they try to cover ears they don't have and wobble in time with the ringing, and their pupils turn into spirals too.
- **The ring-out:** a huge *BRRRRING!* and a **golden-cyan ripple** washes across the jar from the blob. Everything inside the ripple, Jellies and confetti alike, **drops into slow motion for a beat**: Jellies freeze mid-scream, yawn in slow-mo and float a few pixels off their cells.
- **Aftermath:** time snaps back with a rubber-band *thwip*. The Jellies blink, shake their heads and look **relaxed and sleepy**, a different mood from the awe the other blobs leave behind. The pocket-watch pill appears with a tick.

### 3.3 Copy-Cat: the mime chameleon

**Concept.** A rubber-hose chameleon who thinks it's a mime. It doesn't have a color of its own, so it borrows yours, and so does everyone standing next to it.

**Look.**
- A **white-and-charcoal** striped body, like a mime's shirt, with a curled chameleon tail, oversized white cartoon gloves, a tiny beret and big googly eyes.
- The brief has its whole body shift hue toward its neighbors. That would make it read as a colored Jelly, so **only its eyes and beret tint** toward the most common neighbor color.
- **Idle:** mime routines: trapped in an invisible box, pulling an invisible rope, leaning on a wall that isn't there. Now and then it blinks one eye at a time, independently.

**Power: copy that.**
1. The trigger color is the color of the line that set it off.
2. **Repaint:** every occupied cell in Copy-Cat's **3×3** neighborhood becomes the trigger color. That includes Jellies and Drop halves. A half linked to a partner outside the 3×3 keeps its link, and the partner keeps its own color.
3. **Pop the cluster:** the trigger line, Copy-Cat, the repainted cells and **every same-color cell orthogonally connected to them** pop together. The cluster is **capped at 14 cells**, taken nearest to Copy-Cat first (see **D2**), so it stays in the range of Boom-Boom (12) and Zap-Zany (up to 22).
4. Then the usual settle and cascade.

Nothing outside the 3×3 changes color, so the player's setups elsewhere in the jar are never disturbed.

**Reactions and finale (1.6 s show).**
- **Wind-up:** a theatrical spotlight snaps on and Copy-Cat does a **mime bow**. Then it "paints" the air with its gloves, and **paint-splat beams** fly into its neighbors one by one, *splat, splat, splat*.
- **The neighbors' reaction:** each repainted Jelly does a **slow double-take** at itself, an identity crisis: it looks down, looks at Copy-Cat, then looks down again. The Jellies further away point and stare, half horrified, half impressed.
- **The pop:** the whole matching cluster lights up and goes in **one unified mega-pop**, a ripple of pops from the center outward, with paint-splash confetti in the trigger color.
- **Aftermath:** Copy-Cat is gone. The Jellies that are left check their own colors and quietly look relieved. One nervously gives itself a quick wipe.

---

## 4. The Level 5 intro: "Toons of Interest"

Per your direction, all six are introduced at once on the first Level 5, as a **police-lineup gag**: hint at what each one does, explain nothing, and let players work it out. The look is an original lineup scene, a height chart backdrop and numbered placards, and doesn't borrow any existing film's characters or art.

**Layout.**
- A **height-chart wall**: horizontal lines with jelly-unit marks, under hard, flat lighting.
- **Six blobs in a row**, each holding a numbered placard (1–6). This replaces today's three-card grid. On narrow phones it becomes 2 rows of 3.
- The blobs stagger in from the side **one at a time** (each one ~120 ms after the last), each with a little "attitude" pose:
  - Boom-Boom glares at the camera.
  - Zap-Zany tips its hat.
  - Ka-Poof makes its placard disappear and reappear.
  - Squish-O flexes and dents the floor.
  - Dizzy-Tick keeps stepping out of line and getting shoved back.
  - Copy-Cat copies the pose of whoever is next to it.
- **Tap a blob:** it steps forward and the flash bulb pops (*ka-chik*), its hint line appears, and it does its idle animation bigger.

**Copy (deadpan and cheeky; these are teasers, not instructions):**

> **TOONS OF INTEREST**
> These six were last seen near your jar.
> Whatever you do, **don't line up 2 Jellies with them.**

The reverse psychology still teaches the one rule players need: the 2-Jelly trigger.

| # | Blob | Placard hint |
|---|---|---|
| 1 | Boom-Boom | *"Anger issues. Big ones."* |
| 2 | Zap-Zany | *"Wanted in four directions."* |
| 3 | Ka-Poof | *"Now you see 'em…"* |
| 4 | Squish-O | *"No respect for personal space."* |
| 5 | Dizzy-Tick | *"Always late. Somehow makes you early."* |
| 6 | Copy-Cat | *"Identity theft is not a joke. It's a hobby."* |

**Button:** `I didn't see nothin'.`

A "Toons of Interest" lineup card should only show once, like the current card. Players who already saw the 3-blob card in an earlier version should see the new one once, so it needs a fresh "seen" key.

---

## 5. Implementation plan (for after sign-off)

**Core (`packages/core`): the rules, all deterministic and unit-tested.**
1. `types.ts`: `ToonKind` gains `'squish' | 'tick' | 'copy'`. `toon.ts`: `TOON_KINDS` grows to 6. `toonBag()` already works for any number of kinds.
2. `toon.ts`: new pure helpers:
   - `unlinkAll(board)` for Squish-O.
   - `copyCatRepaint(board, x, y, color)`, which returns the repainted cells.
   - `copyCatCluster(board, x, y, color, cap)`, a flood fill limited to the nearest cells.
   - `toonPower()` returns `[]` for `squish` and `tick`.
3. `game.ts`:
   - `fireToon`: for `copy`, repaint before building the clear list and add `repainted: Pos[]` to the `toonFire` event. For `tick`, apply the Rush boost and set `hoverDrops = 3`.
   - `finishClear`: after a `squish` blast, call `unlinkAll` before settling.
   - `spawn`: while `hoverDrops > 0`, set `hoverTimer` to the 6 s cap (soft and hard drop already end the hover) and decrement `hoverDrops`.
   - New events: `toonHover { left }` for the HUD pill, and `rushBoost`.
4. Tests in `test/toon.test.ts`: the unlink and settle results, the repaint stays inside the 3×3, the cluster cap and nearest-first order, the Rush meter and timer boost (including the cap), hover counting down across 3 spawns, and the bag never repeating with 6 kinds.

**Client (`packages/client`): the show.**

5. `render/toon.ts`: `drawSquish`, `drawTick` and `drawCopy`, plus `TOON_NAME` and `TOON_TINT` entries. `render/bubble.ts`: `TOON_ARRIVAL` and `TOON_LINES` entries (lines in §8).
6. `render/jar.ts`: per-kind wind-ups and finales:
   - The squash-flat pancake pose.
   - Slow-motion ripple and spiral eyes.
   - Paint beams and the double-take.
   - New Jelly faces in `render/jelly.ts`: `brace`, `dizzy`, `sleepy`, `identity`.
   - Arrival popups to match Boom-Boom's "Coming in hot!" (wording in §8).
   - The hover pill.
7. `audio/audio.ts`, all synthesized like the rest of the game:
   - Squish-O: an accordion wheeze into a heavy thud.
   - Dizzy-Tick: an alarm-bell ring and a slow-mo pitch-down, then the rubber-band snap back.
   - Copy-Cat: paint splats and a rising pop-ripple.
8. `ui/screens.ts` + `style.css`: the "Toons of Interest" lineup replaces the current intro card. `main.ts` draws the six portraits.
9. `ui/profile.ts`: a saved run whose bag holds only the old three keeps playing them until the bag refills, and then the new ones join. Optionally, flush old bags so the new blobs show up sooner.
10. `dev/stages.ts`: add test stages `toonSquish`, `toonTick` and `toonCopy`. README: Toon Blobs section and changelog entry.

---

## 6. Where the brief and the code disagree

The code side is kept in every case, so that *the mechanics remain unchanged*.

| Brief says | Code does today | Kept |
|---|---|---|
| Trigger: "3+ orthogonally connected blocks touching it" | The wildcard 2-in-a-line through the blob, **or** a *straight* run of 3 (2 in a Rush) touching any side | Code |
| "Increase the cap from 1 to 2 per level" | Already 2 per level, one on the board at a time | Code (no change needed) |
| Land in "any open column with stack height ≤ 10" | A random safe column within 3 rows of the lowest, never the spawn columns, never a nearly full one | Code |
| Bag IDs `BOMB, ZAP, TADA, …` | `boom`, `zap`, `slick`. "Ta-Da" is **Ka-Poof** | Code names; new ones are `squish`, `tick`, `copy` |
| Bomb "5×5 chunk" | A diamond 2 steps out (12 cells) | Code |
| Zap "a row **or** column" | Its row **and** its column | Code |
| 0.65 s trigger window | A 1.6 s show and a 1 s hold, the same for every blob | Code, so all six feel equally big |
| Versus garbage rules for each blob | Toon Blobs are solo only | Dropped |
| `.mp3` voice hooks | All voices are synthesized, with no audio files; catchphrases appear in a speech bubble by the blob (4 lines each, see §8) | Synthesized. Real voice clips would be a separate decision |
| Add Toon Blobs to the How to play screen | How to play deliberately leaves Toon Blobs out (since 1.27), and you asked for discovery | Left out |
| Squish-O compacts "every piece" | Jellies are anchored and never fall | Drop pieces only (**D1**) |
| Gold Dizzy-Tick; Copy-Cat's body shifts hue | Blobs must not look like a Red, Blue or Yellow Jelly | Pewter body; only accents tint |

---

## 7. Decisions still open

- **D1, Squish-O and Jellies.** The default is that only Drop pieces fall and Jellies stay anchored. The alternative, *"even the Jellies get squished down"*, is more dramatic, but it breaks a core rule and rearranges the level's targets.
- **D2, Copy-Cat's area and cap.** The default is a 3×3 repaint and a cluster capped at 14. The alternative is the 4 orthogonal neighbors, which makes it weaker and easier to read. Uncapped would sometimes clear half the jar.
- **D3, Dizzy-Tick's hover cap.** The default is 6 s per Drop. "Until you drop it" with no cap lets a player pause the game indefinitely, which is fine for solo, but the timer pressure of later levels disappears for 3 Drops.
- ~~**D4, Name collision.**~~ **Resolved:** Squish-O keeps its name; the magician blob formerly called **Slick-O** is renamed **Ka-Poof** (internal id stays `slick`, so saved runs are unaffected). Done in the game's on-screen text as well.
- ~~**D5, Catchphrases.**~~ **Resolved:** four catchphrases per blob plus one arrival line; see [§8](#8-catchphrases).

---

## 8. Catchphrases

![Speech bubbles in play](toon-bubbles-preview.png)

**How they play.** Each blob talks in a **small speech bubble by its head**, like an artillery tank's taunt before it fires: an **arrival line** as it parachutes in (1.9 s), and one of **four catchphrases** when it goes off (up to 1.3 s, gone before the bang). No card or strip swipes across the jar; the spotlight, crouch, drumroll and the Jellies' reactions carry the spectacle. The four are dealt from a shuffled deck per blob, so all four come up before any repeats, and a new deck never opens with the line that just closed the old one. Lines stay at about 24 characters or fewer so the bubble never needs more than two short lines on a phone.

Tone: deadpan and cheeky, for teens and adults. Each blob's lines come from its own personality, and at least one line per blob hints at its power without explaining it.

| Blob | Voice | Arrival | Catchphrases |
|---|---|---|---|
| Boom-Boom | Grumpy, short-tempered heavyweight | "Coming in hot!" | "Lights out, Jellies!" · "I've got a short fuse!" · "Anger management? Pass." · "Hit the deck, squishies!" |
| Zap-Zany | Twangy frontier showboat | "New sheriff in town!" | "Yee-haw, lights on!" · "Shocking, ain't it?!" · "Reach for the sky!" · "Draw, ya varmints!" |
| Ka-Poof | Smug stage magician | "For my next trick…" | "Now you don't!" · "Pick a color, any color!" · "Abraca-jelly!" · "No refunds, folks!" |
| Squish-O | Overconfident gym bro of a hydraulic press | "Scooch over!" | "Ten tons of hug!" · "Everybody, suck it in!" · "Personal space? Pfft." · "Squish-a-roonie!" |
| Dizzy-Tick | Frazzled, always-late, over-caffeinated | "Did I miss anything?" | "Five more minutes!" · "Hold everything!" · "Time flies. You don't." · "Wakey wakey, rush hour!" |
| Copy-Cat | Smug mime and identity thief | "Don't mind me…" | "Nice color. Mine now." · "Who wore it better?" · "Copy that!" · "*mimes loudly*" |

**Power hints hidden in the lines:** "short fuse" (it's a bomb), "Reach for the sky!" (the vertical half of the cross), "Pick a color, any color!" (one color vanishes), "suck it in" (everything compacts), "Hold everything!" and "Time flies. You don't." (the Drops hover), "Nice color. Mine now." (neighbors get repainted).

**Status.** Boom-Boom, Zap-Zany and Ka-Poof use these lines in the game now (`render/bubble.ts` `TOON_LINES` and `TOON_ARRIVAL`). The three new blobs' lines go in when they are built.

**Copy-Cat's `*mimes loudly*`** is shown in italics in the bubble: a mime's best line is silence.
