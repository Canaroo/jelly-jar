---
name: release
description: Release a new version of Jelly Jar to the live site (bump the version, PR, squash-merge, wait for the GitHub Pages deploy, check the live version). Use only when the user explicitly asks to release, e.g. "release it as 1.41" or /release. Never on your own initiative, and never because a change is finished.
---

# Releasing Jelly Jar

A release puts the development branch's finished work on the live game at https://canaroo.github.io/jelly-jar/.
Every player gets it the next time they open the game, so it is outward-facing and hard to take back.

`scripts/release.mjs` does the fixed steps. This file is the checklist around it.

## 1. The go-ahead

- Release only when the user has said so **in this conversation, for this change**: "release it as 1.41", "yes, release it", or `/release`.
- A go-ahead for one release never covers the next. If the request is vague ("ship it?") or names no version, say which version it would be and what's in it, and ask.
- When a change is finished and tested, don't release it: offer to, and end with the question on its own line, for example: *Release this as 1.41 (bump the version, open the PR, merge it and check the live site)?*
- If the user named a version that isn't the next one after main's, the script stops; tell them what the next version is.

## 2. Before running the script

1. **The work is committed** on the development branch. The release commit only holds the version bump.
2. **The README describes the change**, with the version in brackets, in the style of the entries already there:
   `- **Speed crunch** (1.40): what changed, in plain words, for players.` The script refuses to release without it.
   Where the change alters an older entry (a rule, a number), update that entry too and note "(since 1.40)".
3. **Write the pull request description** to a Markdown file in your scratch/temp directory, not in the repo:
   - `## <version>: <title>`, then a short list of what changed (a before/after table for tuning changes).
   - `### Testing`, with what was actually run and seen (test count, browser checks), stated faithfully.
   - End it with the pull request attribution lines from your instructions, if any.
4. **Commit trailers:** if your instructions give lines to end commit messages with, write them to a file and pass it with `--trailers`.
5. **Dry run** (optional, recommended after a large change): `node scripts/release.mjs <version> --title "<title>" --dry-run` checks everything without changing anything.

## 3. Run it

```bash
node scripts/release.mjs 1.41 --title "Short name" --body /path/to/pr-body.md --trailers /path/to/trailers.txt
```

It stops at the first problem and says why. In order, it:

1. Checks the tree is clean, the version is the next one after main's, and the README mentions it.
2. Puts only this branch's new commits on top of main. Earlier releases were squash-merged, so it skips everything up to the branch's own commit titled `<main's version>: ...`. It never does a plain rebase, which would replay already-released commits.
3. Bumps the version (`npm run bump`), then the typecheck, tests and build must all pass. If one fails, it undoes the bump.
4. Commits `<version>: <title>`, pushes (`--force-with-lease` only after it rebased), opens the pull request or updates the open one, and squash-merges it as `<version>: <title> (#N)`.
5. Waits for the "Deploy game to GitHub Pages" run on the merge commit, then for the live `version.json` to show the new version.

## 4. When it stops

- **Typecheck, tests or build failed:** nothing was released. Fix the cause, commit, and run it again. Never skip or weaken a test to get through.
- **"README doesn't mention":** add the entry, commit, run again.
- **"Can't find this branch's commit":** the branch history isn't the usual shape. Look at `git log --oneline origin/main..HEAD` and ask the user before rearranging anything.
- **Rebase didn't apply cleanly:** it was undone. Resolve it with the user; don't force anything.
- **Push failed:** follow the session's git rules for rejected pushes; never push to main directly.
- **Can't merge cleanly (`mergeable_state` other than clean):** nothing was merged. Report the state and the PR link.
- **Deploy failed, or the live site is behind:** the change is in main but not live. Report the run link. A slow CDN usually catches up within a few minutes; check `https://canaroo.github.io/jelly-jar/version.json` again before calling it a failure.

Never merge by hand around a failed check, and never rewrite main.

## 5. Report back

Once it finishes, tell the user, in a few lines:
- the version is live, with the pull request link written out in full (`[Canaroo/jelly-jar#N](https://github.com/Canaroo/jelly-jar/pull/N)`);
- that the deploy succeeded and the live site shows the new version;
- one line on what to try in the live game.

If any step didn't happen or was skipped, say so plainly.
