/**
 * Firestore rules for the world leaderboard, run against the local emulator:
 *   npm run test:rules
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, Timestamp, where, writeBatch } from 'firebase/firestore';

let env: RulesTestEnvironment;
const week = () => Math.floor((Date.now() + 259200000) / 604800000);
const entry = (uid: string, over: Record<string, unknown> = {}) => ({
  uid,
  name: 'Jelly Fan',
  score: 12400,
  level: 3,
  speed: 'med',
  week: week(),
  at: serverTimestamp(),
  v: '1.36',
  ...over,
});

/** A post as the game makes it: the score and the player's last-post time in one batch. */
function post(uid: string, id: string, over: Record<string, unknown> = {}, last: unknown = serverTimestamp()) {
  const db = env.authenticatedContext(uid).firestore();
  const b = writeBatch(db);
  b.set(doc(db, 'scores', id), entry(uid, over));
  b.set(doc(db, 'players', uid), { last });
  return b.commit();
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-jelly-jar',
    firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

describe('posting a score', () => {
  it('a signed-in player posts a finished run', async () => {
    await assertSucceeds(post('alice', 'run-aaaaaaaa'));
  });

  it('accepts last week (a run posted just after Monday midnight) and unicode names', async () => {
    await assertSucceeds(post('alice', 'run-aaaaaaaa', { week: week() - 1, name: 'Zoë 🍓' }));
  });

  it('needs sign-in, and the uid must be your own', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, 'scores', 'run-aaaaaaaa'), entry('alice')));
    await assertFails(post('alice', 'run-aaaaaaaa', { uid: 'bob' }));
  });

  it('must come with the last-post time (the rate limit can not be skipped)', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'scores', 'run-aaaaaaaa'), entry('alice')));
  });

  it('one post every 20 seconds', async () => {
    await assertSucceeds(post('alice', 'run-aaaaaaaa'));
    await assertFails(post('alice', 'run-bbbbbbbb'));
    // someone else is not held up
    await assertSucceeds(post('bob', 'run-cccccccc'));
    // 30 s later it's fine again
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'players', 'alice'), { last: Timestamp.fromMillis(Date.now() - 30_000) }));
    await assertSucceeds(post('alice', 'run-bbbbbbbb'));
  });

  it('rejects impossible or malformed scores', async () => {
    const bad: Record<string, unknown>[] = [
      { score: 0 },
      { score: -5 },
      { score: 12.5 },
      { score: '9999' },
      { score: 4 * 561600 * 2 + 1 }, // more than Level 4 on Med can give
      { level: 99 },
      { level: -1 },
      { speed: 'ludicrous' },
      { week: week() + 1 },
      { week: week() - 2 },
      { name: '' },
      { name: 'x'.repeat(17) },
      { name: ' padded ' },
      { name: '<script>' },
      { v: 'x'.repeat(13) },
      { at: Timestamp.fromMillis(Date.now() - 86400000) },
      { extra: true },
    ];
    for (const [i, over] of bad.entries()) await assertFails(post(`u${i}`, `run-bad-${i}0000`, over));
  });

  it('the highest possible score for the level still goes through', async () => {
    await assertSucceeds(post('alice', 'run-aaaaaaaa', { level: 4, speed: 'hi', score: 5 * 561600 * 3 }));
  });

  it('a posted run can not be changed, overwritten or deleted', async () => {
    await assertSucceeds(post('alice', 'run-aaaaaaaa'));
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'players', 'alice'), { last: Timestamp.fromMillis(Date.now() - 60_000) }));
    await assertFails(post('alice', 'run-aaaaaaaa', { score: 99999 }));
    const db = env.authenticatedContext('alice').firestore();
    const b = writeBatch(db);
    b.delete(doc(db, 'scores', 'run-aaaaaaaa'));
    await assertFails(b.commit());
  });

  it('the player record only holds the server time', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'players', 'alice'), { last: serverTimestamp(), admin: true }));
    await assertFails(setDoc(doc(db, 'players', 'alice'), { last: Timestamp.fromMillis(0) }));
    await assertFails(setDoc(doc(db, 'players', 'bob'), { last: serverTimestamp() }));
    await assertFails(getDoc(doc(db, 'players', 'alice')));
  });
});

describe('season 2 (2.0+): rescaled scores and Endless checkpoints', () => {
  const s2 = (over: Record<string, unknown> = {}) => ({ season: 2, start: 0, score: 3400, ...over });

  it('a season 2 run posts with its season and start level', async () => {
    await assertSucceeds(post('alice', 'run-aaaaaaaa', s2()));
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'players', 'bob'), { last: Timestamp.fromMillis(0) }));
    await assertSucceeds(post('bob', 'run-bbbbbbbb', s2({ level: 23, start: 20 })));
  });

  it('season 1 runs (older copies of the game) are still accepted', async () => {
    await assertSucceeds(post('alice', 'run-aaaaaaaa'));
  });

  it('the start must be a checkpoint at or below the level reached', async () => {
    const bad = [{ start: 5, level: 9 }, { start: 30, level: 23 }, { start: -10 }, { start: '0' }, { start: 2.5 }];
    for (const [i, over] of bad.entries()) await assertFails(post(`u${i}`, `run-bad-${i}0000`, s2(over)));
  });

  it('only season 2, with both fields', async () => {
    await assertFails(post('a1', 'run-aaaaaaaa', s2({ season: 3 })));
    await assertFails(post('a2', 'run-bbbbbbbb', { season: 2, score: 3400 }));
    await assertFails(post('a3', 'run-cccccccc', { start: 0, score: 3400 }));
  });

  it('the ceiling is 60,000 a level played × the speed, counted from the start', async () => {
    await assertSucceeds(post('alice', 'run-aaaaaaaa', s2({ level: 14, start: 10, speed: 'hi', score: 5 * 60000 * 3 })));
    await assertFails(post('bob', 'run-bbbbbbbb', s2({ level: 14, start: 10, speed: 'hi', score: 5 * 60000 * 3 + 1 })));
  });

  it('the season 2 boards can be read', async () => {
    await post('alice', 'run-aaaaaaaa', s2());
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDocs(query(collection(db, 'scores'), where('speed', '==', 'med'), where('season', '==', 2), orderBy('score', 'desc'), limit(50))));
    await assertSucceeds(getDocs(query(collection(db, 'scores'), where('speed', '==', 'med'), where('season', '==', 2), where('week', '==', week()), orderBy('score', 'desc'), limit(50))));
  });
});

describe('reading the boards', () => {
  beforeEach(async () => {
    await post('alice', 'run-aaaaaaaa', { score: 500 });
  });

  it('anyone can read a board of up to 100', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDocs(query(collection(db, 'scores'), where('speed', '==', 'med'), orderBy('score', 'desc'), limit(50))));
    await assertSucceeds(getDocs(query(collection(db, 'scores'), where('speed', '==', 'med'), where('week', '==', week()), orderBy('score', 'desc'), limit(50))));
    await assertSucceeds(getDoc(doc(db, 'scores', 'run-aaaaaaaa')));
    // 2.8 beaten alerts: runs posted since you last looked, oldest first, a page of 100
    await assertSucceeds(getDocs(query(collection(db, 'scores'), where('at', '>', Timestamp.fromMillis(Date.now() - 86400000)), orderBy('at', 'asc'), limit(100))));
  });

  it('but not the whole collection in one go', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDocs(query(collection(db, 'scores'), limit(500))));
    await assertFails(getDocs(query(collection(db, 'scores'), where('at', '>', Timestamp.fromMillis(0)), orderBy('at', 'asc'), limit(101))));
    await assertFails(getDocs(collection(db, 'scores')));
  });

  it('nothing else in the database is reachable', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'secrets', 'x'), { a: 1 }));
    await assertFails(getDoc(doc(db, 'secrets', 'x')));
  });
});

describe('Journey stage boards (2.0+)', () => {
  const best = (uid: string, over: Record<string, unknown> = {}) => ({ uid, name: 'Jelly Fan', stage: '4-3', score: 9000, stars: 2, at: serverTimestamp(), v: '2.0', ...over });
  function postBest(uid: string, over: Record<string, unknown> = {}, id?: string) {
    const db = env.authenticatedContext(uid).firestore();
    const d = best(uid, over);
    const b = writeBatch(db);
    b.set(doc(db, 'stages', id ?? `${d.stage}_${uid}`), d);
    b.set(doc(db, 'players', uid), { last: serverTimestamp() });
    return b.commit();
  }
  const later = (uid: string) =>
    env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'players', uid), { last: Timestamp.fromMillis(Date.now() - 30_000) }));

  it('posts a best, named by stage and player', async () => {
    await assertSucceeds(postBest('alice'));
    await later('bob');
    await assertFails(postBest('bob', {}, '4-3_alice')); // someone else's
    await assertFails(postBest('bob', {}, '4-2_bob')); // the name doesn't match the stage
  });

  it('only goes up', async () => {
    await assertSucceeds(postBest('alice'));
    await later('alice');
    await assertFails(postBest('alice', { score: 8000 }));
    await later('alice');
    await assertFails(postBest('alice', { score: 9000 }));
    await later('alice');
    await assertSucceeds(postBest('alice', { score: 9500, stars: 3, name: 'Alice' }));
  });

  it('checks the stage, stars and each stage\'s ceiling', async () => {
    for (const over of [{ stage: '11-1' }, { stage: '0-1' }, { stage: '4-6' }, { stars: 0 }, { stars: 4 }, { score: 0 }, { score: 120001 }, { extra: 1 }]) {
      await assertFails(postBest('alice', over));
    }
    await assertFails(postBest('alice', { stage: '1-1', score: 60001 })); // slow stage
    await assertSucceeds(postBest('alice', { stage: '6-3', score: 180000 })); // 6-3 is fast
    // 3.24: the two stages added to each world, by their keys "w-4" and "w-5"
    await assertSucceeds(postBest('bob', { stage: '10-5', score: 180000 }));
    // 3.33: Rainbow Ribbon's stages, fast; R-5 is three jars
    await assertSucceeds(postBest('erin', { stage: 'R-1', score: 180000 }));
    await assertFails(postBest('frank', { stage: 'R-2', score: 180001 }));
    await assertSucceeds(postBest('gina', { stage: 'R-5', score: 540000 }));
    await assertFails(postBest('hank', { stage: 'R-6', score: 100 }));
    // 4.0: Mirror Manor's stages, never slow: M1-1..M7-5 medium (M6-3 fast), worlds 8-10 fast
    await assertSucceeds(postBest('ivy', { stage: 'M1-1', score: 120000 }));
    await assertFails(postBest('jack', { stage: 'M2-4', score: 120001 }));
    await assertSucceeds(postBest('kim', { stage: 'M6-3', score: 180000 }));
    await assertSucceeds(postBest('lee', { stage: 'M10-5', score: 180000 }));
    await assertFails(postBest('max', { stage: 'M10-5', score: 180001 }));
    // 4.3: Duet Hall, two jars a stage and three in the finale
    await assertSucceeds(postBest('ned', { stage: 'D-10', score: 360000 }));
    await assertFails(postBest('ona', { stage: 'D-10', score: 360001 }));
    await assertSucceeds(postBest('pam', { stage: 'D-11', score: 540000 }));
    await assertFails(postBest('quin', { stage: 'D-12', score: 100 }));
    // 4.4: the Candy Kitchen Journey, whose bites score more: worlds 1-3 slow, 4-7 medium, 8-10 fast
    await assertSucceeds(postBest('ria', { stage: 'K1-1', score: 300000 }));
    await assertFails(postBest('sam', { stage: 'K3-5', score: 300001 }));
    await assertSucceeds(postBest('tia', { stage: 'K7-2', score: 600000 }));
    await assertFails(postBest('uma', { stage: 'K4-1', score: 600001 }));
    await assertSucceeds(postBest('vic', { stage: 'K10-5', score: 1200000 }));
    await assertFails(postBest('wes', { stage: 'K8-1', score: 1200001 }));
    await assertFails(postBest('xia', { stage: 'K11-1', score: 100 }));
    await assertFails(postBest('yan', { stage: 'K-1', score: 100 }));
    await assertFails(postBest('ned', { stage: 'M11-1', score: 100 }));
    await assertFails(postBest('olga', { stage: 'M1-6', score: 100 }));
    await assertFails(postBest('carol', { stage: '6-4', score: 120001 })); // added to World 6: medium, not fast
    await assertFails(postBest('dave', { stage: '2-5', score: 60001 })); // slow
  });

  it('anyone reads a stage board, top 50', async () => {
    await assertSucceeds(postBest('alice'));
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDocs(query(collection(db, 'stages'), where('stage', '==', '4-3'), orderBy('score', 'desc'), limit(50))));
    await assertFails(getDocs(query(collection(db, 'stages'), limit(500))));
    // 2.7 beaten alerts: everything posted since you last looked, oldest first, a page of 100
    await assertSucceeds(getDocs(query(collection(db, 'stages'), where('at', '>', Timestamp.fromMillis(Date.now() - 86400000)), orderBy('at', 'asc'), limit(100))));
    await assertFails(getDocs(query(collection(db, 'stages'), where('at', '>', Timestamp.fromMillis(0)), orderBy('at', 'asc'), limit(101))));
  });
});
