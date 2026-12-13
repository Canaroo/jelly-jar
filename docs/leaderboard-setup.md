# World leaderboard: Firebase setup

The game is ready for a shared leaderboard; it stays hidden until it has a Firebase project to talk to.
This is the one-time setup in the Firebase console (about 10 minutes, free Spark plan). At the end you copy
a small config block, and it goes into [`packages/client/src/net/firebaseConfig.ts`](../packages/client/src/net/firebaseConfig.ts).

## What players get

- **Scores → World**: top 50 boards, **This week** (Monday 00:00 to Sunday, UTC) and **All time**, one each for
  **Low**, **Med** and **Hi** speed. It opens on the speed you play; your own runs are tagged "you".
- **Scores → This phone**: the same top 10 kept on the device as before.
- When a run ends (overflow, or End run), it's posted with the player's name, and the result screen says where it
  landed: "#3 in the world this week on Med · #12 all time!". No name yet? The result screen asks for one, and
  the run is posted when they leave it.
- Offline? The run waits on the phone and goes up the next time the game is online (for up to a week).
- **Settings → World scores** (on by default) turns posting off for that player.
- Players don't make accounts: each device signs in anonymously, which only gives it an id to tag its own scores.

## Setup, click by click

1. **Create the project.** Go to <https://console.firebase.google.com>, **Create a project**, name it
   `jelly-jar` (any name works). Google Analytics isn't needed: turn it off.
2. **Turn on anonymous sign-in.** In the left menu: **Build → Authentication → Get started → Sign-in method →
   Anonymous → Enable → Save**.
3. **Create the database.** **Build → Firestore Database → Create database**. Pick the **Standard** edition, a
   location near your players (for the US, `nam5` is fine; it can't be changed later), and **Start in production
   mode**.
4. **Paste the rules.** In Firestore, open the **Rules** tab, replace everything with the contents of
   [`firebase/firestore.rules`](../firebase/firestore.rules), and press **Publish**.
5. **Add the indexes** (the boards need them). In Firestore, **Indexes → Composite → Create index**, once for each:

   | Collection ID | Fields | Query scope |
   | --- | --- | --- |
   | `scores` | `speed` Ascending, `score` Descending | Collection |
   | `scores` | `speed` Ascending, `week` Ascending, `score` Descending | Collection |
   | `scores` | `speed` Ascending, `season` Ascending, `score` Descending | Collection |
   | `scores` | `speed` Ascending, `season` Ascending, `week` Ascending, `score` Descending | Collection |
   | `stages` | `stage` Ascending, `score` Descending | Collection |

   The last three are new in 1.51: season 2's boards and the Journey stage boards. The deploy command below adds all of them from `firestore.indexes.json`.

   They take a few minutes to build ("Building…" → "Enabled").
6. **Register the web app and copy its config.** Click the gear → **Project settings → General → Your apps →
   the web icon `</>`**. Nickname: `Jelly Jar web`. Leave "Firebase Hosting" unticked. **Register app**. Firebase
   shows a `firebaseConfig = { apiKey: …, authDomain: …, projectId: …, … }` block: copy it, and paste it to
   Claude (or into `firebaseConfig.ts` yourself). These values are not secrets: every site that uses Firebase
   ships them to the browser. The rules are what protect the data.

Steps 4 and 5 can also be done from a terminal in this repo, with the files kept in git:

```bash
npx firebase-tools login
```

```bash
npx firebase-tools deploy --only firestore --project YOUR-PROJECT-ID
```

## Recommended extras

- **Lock the API key to your site.** Google Cloud console → **APIs & Services → Credentials** → the "Browser key"
  Firebase made → **Application restrictions: Websites** → add `https://canaroo.github.io/*`, `https://localhost/*`
  (the Android app) and `http://localhost:5173/*` (local development). It stops other sites from using your quota.
- **Remove a bad entry.** Firestore → **Data → scores** → the document → ⋮ → **Delete document**. Nothing in the
  game can edit or delete a posted score, so the console is the only place this happens.

## What the rules check (and don't)

[`firebase/firestore.rules`](../firebase/firestore.rules), tested by `npm run test:rules` against the local emulator:

- Anyone can read a board, up to 100 rows at a time (no dumping the whole collection).
- Only a signed-in player can post, only as themselves, and a posted run can never be changed or deleted.
- The post must have exactly the expected fields: a name of 1 to 16 characters (no `<`, `>` or control
  characters, no leading or trailing spaces), a whole-number score above 0, a level of 1 to 99, a speed of
  `low`, `med` or `hi`, this week's or last week's week number, and the server's own time.
- **No impossible scores:** a score can't be more than a run could reach by that level.
  - Season 2 (1.51+, scoring at a tenth): 60,000 a level played × the speed's multiplier (1, 2 or 3), counting
    the biggest chains in a Sugar Rush, three Toon Blob blasts, the Sugar Crashes and the efficiency bonus (at most 2,500 a level). A run from an Endless
    checkpoint counts only the levels it played. Posts also carry `season: 2` and `start` (Level 1, 11, 21, …,
    never past the level reached).
  - Season 1 (older copies of the game): 561,600 a level × the speed. Still accepted, never shown: the boards
    read season 2 only.

## Starting season 2 (1.51)

Deploy the new rules and indexes **before** releasing 1.51 (the new rules accept both seasons, so older copies of
the game keep working):

```bash
npx firebase-tools deploy --only firestore --project YOUR-PROJECT-ID
```

Wait until the three new indexes show **Enabled**, then release.

**Journey stage boards (1.51+):** a `stages` collection holds each player's best on each Journey stage, one document
per player per stage, named `<stage>_<uid>` (e.g. `4-3_abc…`). A post can only raise it. The ceiling is one level's
60,000 × the stage's speed (worlds 1–3 slow, 4–7 medium, 8–10 fast, and 6-3 fast), and it shares the 20-second limit
with runs. Remove a bad one the same way: Firestore → stages → the document → Delete. Season 1's runs stay in the database.
- **No spam:** one post per player every 20 seconds.
- Names are also screened in the game for obvious swear words and slurs (it falls back to "Player"). The rules
  can't do that, so anything that slips by, delete in the console.

What it can't stop: someone who reads the code can post a fake score that stays under the cap. Stopping that needs
a server that replays the run (Cloud Functions, on the paid Blaze plan).

## Costs

The free Spark plan allows 50,000 reads and 20,000 writes a day. Each board a player opens reads up to 50
documents, and a finished run costs 2 writes plus 100 reads (to show its place on both boards). That's roughly
300 finished runs a day, plus board views, before reaching the free limit; past it, the boards stop loading
until the next day (nothing is charged on Spark).

## Testing locally

- `npm run test:rules` starts the Firestore emulator and runs [`firebase/test/rules.test.ts`](../firebase/test/rules.test.ts).
- The dev server with `?fbemu` (for example `http://localhost:5173/?fbemu`) uses the local emulators instead of the
  real project: start them with `npx firebase-tools emulators:start --only firestore,auth --project demo-jelly-jar`.
