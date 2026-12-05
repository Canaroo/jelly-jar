/**
 * Bump the game version shown on the start screen and used for update checks.
 *   npm run bump            1.4 → 1.5   (every change)
 *   npm run bump -- major   1.5 → 2.0   (a full new version)
 */
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../packages/client/app-version.json', import.meta.url);
const { version } = JSON.parse(readFileSync(file, 'utf8'));
const [major, point] = version.split('.').map(Number);
const next = process.argv[2] === 'major' ? `${major + 1}.0` : `${major}.${point + 1}`;
writeFileSync(file, JSON.stringify({ version: next }, null, 1).replace(/\n\s*/g, ' ').replace('{ ', '{ ') + '\n');
console.log(`version ${version} → ${next}`);
