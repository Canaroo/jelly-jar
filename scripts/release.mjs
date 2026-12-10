#!/usr/bin/env node
/**
 * Release Jelly Jar: the fixed steps of the release checklist (.claude/skills/release/SKILL.md).
 *
 *   node scripts/release.mjs 1.41 --title "Short name" --body pr-body.md [--trailers trailers.txt] [--dry-run]
 *
 * From the development branch, with the change committed and the README describing it:
 *   1. checks the tree is clean, the version is the next one after main's, and the README mentions it
 *   2. puts only this branch's new commits on top of main (earlier releases were squash-merged, so their
 *      commits are skipped: everything after the commit titled "<main's version>: ...")
 *   3. bumps the version, then typecheck, tests and build must all pass
 *   4. commits "<version>: <title>", pushes, opens the pull request (or reuses an open one), squash-merges it
 *   5. waits for the GitHub Pages deploy, then for the live site's version.json to show the new version
 *
 * --dry-run does steps 1 and 3's checks without changing anything (no rebase, bump, push or PR).
 * Needs git and the GitHub CLI (`gh api`, REST only). Stops at the first problem, with what to do about it.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const LIVE = 'https://canaroo.github.io/jelly-jar/version.json';
const VERSION_FILE = 'packages/client/app-version.json';
const DEPLOY_WORKFLOW = 'Deploy game to GitHub Pages';

// ------------------------------------------------------------------------------------------- helpers

function fail(msg) {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
}
const step = (msg) => console.log(`\n▸ ${msg}`);
const ok = (msg) => console.log(`  ✓ ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: opts.show ? 'inherit' : ['pipe', 'pipe', 'pipe'], input: opts.input });
}
function tryRun(cmd, args, opts) {
  try {
    return { ok: true, out: run(cmd, args, opts) };
  } catch (e) {
    return { ok: false, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}
const git = (...args) => run('git', args).trim();

function gh(method, path, body) {
  const args = ['api', '-X', method, path, '-H', 'Accept: application/vnd.github+json'];
  if (body) args.push('--input', '-');
  const r = tryRun('gh', args, { input: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`gh api ${method} ${path} failed: ${r.out.trim().slice(0, 400)}`);
  return r.out.trim() ? JSON.parse(r.out) : null;
}

// ---------------------------------------------------------------------------------------------- args

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const version = argv[0];
const title = flag('--title');
const bodyFile = flag('--body');
const trailersFile = flag('--trailers');
const dry = argv.includes('--dry-run');

if (!version || !/^\d+\.\d+$/.test(version)) fail('Usage: node scripts/release.mjs <version, e.g. 1.41> --title "Short name" --body pr-body.md [--trailers file] [--dry-run]');
if (!title) fail('Give the release a short name with --title (it becomes "<version>: <title>").');
if (!dry && (!bodyFile || !existsSync(bodyFile))) fail('Give the pull request description with --body <file> (a Markdown file).');
if (trailersFile && !existsSync(trailersFile)) fail(`No trailers file at ${trailersFile}.`);

// ------------------------------------------------------------------------------------------- checks

const remote = git('remote', 'get-url', 'origin');
const m = remote.match(/github\.com[/:]([^/]+)\/([^/.]+)(\.git)?$/);
if (!m) fail(`Can't tell the GitHub repository from the origin remote (${remote}).`);
const repo = `${m[1]}/${m[2]}`;
const branch = git('branch', '--show-current');
if (!branch || branch === 'main') fail('Run this from the development branch, not main.');

step(`Checking ${repo}, branch ${branch}`);
if (git('status', '--porcelain')) fail('There are uncommitted changes. Commit the change first (the release commit only holds the version bump).');
git('fetch', '-q', 'origin', 'main');
const mainVersion = JSON.parse(git('show', `origin/main:${VERSION_FILE}`)).version;
const [maj, min] = mainVersion.split('.').map(Number);
const next = `${maj}.${min + 1}`;
const nextMajor = `${maj + 1}.0`;
if (version !== next && version !== nextMajor) fail(`main is on ${mainVersion}, so this release is ${next} (or ${nextMajor} for a major one), not ${version}.`);
ok(`main is on ${mainVersion}; releasing ${version}`);

const readme = readFileSync('README.md', 'utf8');
if (!readme.includes(`(${version})`) && !readme.includes(`(${version},`) && !readme.includes(`since ${version}`))
  fail(`README.md doesn't mention ${version} yet. Add an entry for the change, like "- **Name** (${version}): what changed", and commit it.`);
ok(`README mentions ${version}`);

// ------------------------------------------------------------------------------------------- rebase

step('Lining up the new commits on top of main');
let rebased = false;
if (tryRun('git', ['merge-base', '--is-ancestor', 'origin/main', 'HEAD']).ok) {
  ok('already on top of main');
} else {
  // earlier releases were squash-merged: skip everything up to this branch's own commit for main's version
  const marker = git('log', '--format=%H%x09%s', 'HEAD')
    .split('\n')
    .map((l) => l.split('\t'))
    .find(([, s]) => s?.startsWith(`${mainVersion}:`));
  if (!marker) fail(`Can't find this branch's "${mainVersion}: ..." commit, so can't tell which commits are new. Put the new commits on top of origin/main by hand (git rebase --onto origin/main <last released commit>), then run this again.`);
  const fresh = git('log', '--oneline', `${marker[0]}..HEAD`);
  if (!fresh) fail(`Nothing new on this branch since ${mainVersion}.`);
  console.log(fresh.replace(/^/gm, '    '));
  if (dry) ok(`would put these on top of origin/main (skipping up to "${marker[1]}")`);
  else {
    const r = tryRun('git', ['rebase', '-q', '--onto', 'origin/main', marker[0]]);
    if (!r.ok) {
      tryRun('git', ['rebase', '--abort']);
      fail(`They don't apply cleanly on main (rebase stopped and was undone):\n${r.out.trim()}`);
    }
    rebased = true;
    ok('done');
  }
}
if (!dry && git('rev-parse', 'HEAD') === git('rev-parse', 'origin/main')) fail('Nothing new to release: the branch is the same as main.');

// ---------------------------------------------------------------------------------- bump and check

step(dry ? 'Checking (no version bump in a dry run)' : `Bumping to ${version}`);
if (!dry) {
  run('node', ['scripts/bump.mjs', ...(version === nextMajor && version !== next ? ['major'] : [])], { show: true });
  if (JSON.parse(readFileSync(VERSION_FILE, 'utf8')).version !== version) fail(`The bump didn't land on ${version}.`);
}
for (const [name, script] of [
  ['typecheck', 'typecheck'],
  ['tests', 'test'],
  ['build', 'build'],
]) {
  const r = tryRun('npm', ['run', '-s', script]);
  if (!r.ok) {
    if (!dry) run('git', ['checkout', '--', VERSION_FILE]);
    fail(`The ${name} failed, so nothing was released${dry ? '' : ' (the version bump was undone)'}:\n${r.out.trim().split('\n').slice(-25).join('\n')}`);
  }
  const tests = script === 'test' ? r.out.match(/Tests\s+(.+)/)?.[1] : null;
  ok(`${name} passed${tests ? ` (${tests.trim()})` : ''}`);
}
if (dry) {
  console.log(`\nDry run done: ${version} is ready to release.`);
  process.exit(0);
}

// ------------------------------------------------------------------------------- commit, PR, merge

step('Committing and pushing');
const trailers = trailersFile ? readFileSync(trailersFile, 'utf8').trim() : '';
run('git', ['commit', '-q', '-am', `${version}: ${title}${trailers ? `\n\n${trailers}` : ''}`]);
const push = tryRun('git', ['push', '-q', ...(rebased ? ['--force-with-lease'] : []), '-u', 'origin', branch]);
if (!push.ok) fail(`The push failed:\n${push.out.trim()}\nThe release commit is in place locally; fix the push and run the rest by hand (PR, merge, deploy check).`);
ok(`pushed ${git('rev-parse', '--short', 'HEAD')}`);

step('Opening the pull request');
const prTitle = `${version}: ${title}`;
const body = readFileSync(bodyFile, 'utf8');
const open = gh('GET', `repos/${repo}/pulls?state=open&head=${m[1]}:${branch}&per_page=10`);
let pr = open[0];
if (pr) {
  pr = gh('PATCH', `repos/${repo}/pulls/${pr.number}`, { title: prTitle, body });
  ok(`updated the open pull request #${pr.number}`);
} else {
  pr = gh('POST', `repos/${repo}/pulls`, { title: prTitle, head: branch, base: 'main', body });
  ok(`opened #${pr.number}`);
}
console.log(`  ${pr.html_url}`);

step('Merging');
let state = 'unknown';
for (let i = 0; i < 30; i++) {
  state = gh('GET', `repos/${repo}/pulls/${pr.number}`).mergeable_state;
  if (state !== 'unknown') break;
  await sleep(3000);
}
if (state !== 'clean' && state !== 'unstable' && state !== 'has_hooks')
  fail(`GitHub says the pull request can't be merged cleanly yet (mergeable_state: ${state}). Look at ${pr.html_url}; nothing was merged.`);
const merged = gh('PUT', `repos/${repo}/pulls/${pr.number}/merge`, { merge_method: 'squash', commit_title: `${prTitle} (#${pr.number})` });
if (!merged?.merged) fail(`The merge didn't go through: ${JSON.stringify(merged)}`);
const sha = merged.sha;
ok(`squash-merged as ${sha.slice(0, 7)}`);

// ------------------------------------------------------------------------------------- deploy, live

step('Waiting for the GitHub Pages deploy');
let runInfo = null;
for (let i = 0; i < 60; i++) {
  const runs = gh('GET', `repos/${repo}/actions/runs?branch=main&event=push&per_page=10`).workflow_runs;
  runInfo = runs.find((r) => r.head_sha === sha && r.name === DEPLOY_WORKFLOW) ?? null;
  if (runInfo?.status === 'completed') break;
  await sleep(10000);
}
if (!runInfo) fail(`No deploy run showed up for ${sha.slice(0, 7)} in 10 minutes. Check the Actions tab: https://github.com/${repo}/actions`);
if (runInfo.status !== 'completed') fail(`The deploy is still running after 10 minutes: ${runInfo.html_url}`);
if (runInfo.conclusion !== 'success') fail(`The deploy ended with "${runInfo.conclusion}": ${runInfo.html_url}. The merge is in main but the live site wasn't updated.`);
ok(`deploy succeeded (${runInfo.html_url})`);

step('Checking the live site');
let live = null;
for (let i = 0; i < 24; i++) {
  try {
    const res = await fetch(`${LIVE}?r=${Date.now()}`, { cache: 'no-store' });
    live = (await res.json()).version;
  } catch {
    live = null;
  }
  if (live === version) break;
  await sleep(5000);
}
if (live !== version) fail(`The live site still says ${live ?? '(unreachable)'} two minutes after the deploy. It may just be the CDN; check ${LIVE} again shortly.`);
ok(`live site is on ${live}`);

console.log(`\nReleased ${version}: ${title}
  Pull request: ${pr.html_url}
  Merge commit: ${sha.slice(0, 7)}
  Deploy:       ${runInfo.conclusion} (${runInfo.html_url})
  Live version: ${live}`);
