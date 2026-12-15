import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cssName, palette, radius, roles, tokensCss } from '../src/tokens';

/**
 * Guard for the design tokens (2.10): the UI's colours, corner radii and shared shadows live in
 * src/tokens.ts. A raw colour or pixel radius anywhere else in the stylesheet or UI code fails here.
 */
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const read = (p: string) => readFileSync(p, 'utf8');

/** Art keeps its own colours: world themes, medals, the Pixi renderer and dev tools. */
const ART = ['ui/stages.ts', 'ui/podium.ts', 'render/', 'dev/', 'tokens.ts'];

const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const FUNC = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/g;
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function rawColours(text: string): string[] {
  const t = stripComments(text);
  return [...(t.match(HEX) ?? []), ...(t.match(FUNC) ?? [])];
}

describe('design tokens', () => {
  it('tokens.css is generated from tokens.ts (run `npm run tokens -w @jelly/client`)', () => {
    expect(read(join(SRC, 'tokens.css'))).toBe(tokensCss());
  });

  it('every role points at a palette colour, and palette values are unique', () => {
    for (const p of Object.values(roles)) expect(palette).toHaveProperty(p);
    const values = Object.values(palette);
    expect(new Set(values).size).toBe(values.length);
  });

  it('every palette colour is used somewhere (no dead tokens)', () => {
    const css = read(join(SRC, 'style.css')) + read(join(ROOT, 'index.html'));
    const ts = walk(SRC).filter((p) => p.endsWith('.ts') && !p.endsWith('tokens.ts')).map(read).join('\n');
    const roleOf = new Set<string>(Object.values(roles));
    const dead = Object.keys(palette).filter((n) => !roleOf.has(n) && !css.includes(`var(--${cssName(n)})`) && !new RegExp(`\\bC\\.${n}\\b`).test(ts));
    expect(dead).toEqual([]);
  });

  it('style.css uses no raw colours', () => {
    expect(rawColours(read(join(SRC, 'style.css')))).toEqual([]);
  });

  it('style.css uses only token radii (or 0, % and em for organic shapes)', () => {
    const css = stripComments(read(join(SRC, 'style.css')));
    const bad: string[] = [];
    for (const m of css.matchAll(/border(?:-[a-z]+)*-radius:\s*([^;}]+)/g)) {
      for (const v of m[1].trim().split(/[\s/]+/)) {
        if (!/^(?:0|var\(--r-[a-z0-9]+\)|[\d.]+%|[\d.]+em)$/.test(v)) bad.push(m[0]);
      }
    }
    expect(bad).toEqual([]);
    // the scale stays small
    expect(Object.keys(radius).length).toBeLessThanOrEqual(13);
  });

  it('UI code uses colours from tokens.ts (art and dev tools excepted)', () => {
    const offenders: Record<string, string[]> = {};
    for (const p of walk(SRC)) {
      const rel = relative(SRC, p).replace(/\\/g, '/');
      if (!/\.ts$/.test(rel) || ART.some((a) => rel.startsWith(a))) continue;
      const found = rawColours(read(p));
      if (found.length) offenders[rel] = found;
    }
    expect(offenders).toEqual({});
  });

  it('index.html uses tokens (the theme-color meta must stay a literal)', () => {
    const html = read(join(ROOT, 'index.html')).replace(/<meta name="theme-color" content="#[0-9a-f]+" \/>/, '');
    expect(rawColours(html)).toEqual([]);
    expect(read(join(ROOT, 'index.html'))).toContain(`content="${palette.night5}"`);
  });
});
