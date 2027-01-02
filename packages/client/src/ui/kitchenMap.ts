import { KITCHEN, KITCHEN_WORLDS } from '@jelly/core';
import { C } from '../tokens';
import { BAND, KITCHEN_IDEAS, W, baseOf, f1, jar, jelly, kitchenLock, nextUp, posOf, rand, road, skullFlag, star, starPill, stateOf, tenBands, type MapFlag } from './journeyMap';
import { kitchenWorldOpen, nextKitchen, type JourneyProgress } from './profile';
import { KITCHEN_ROAD, KITCHEN_THEMES } from './stages';

/**
 * The Candy Kitchen Journey's map (4.4+): ten kitchens stacked one over the other, each under its own striped awning
 * with its own treats drifting by, and a gingerbread road piped with icing up through them. Drawn with the Journey
 * map's own pen (journeyMap.ts).
 */
const INK = C.ink;

/** One of world w's treats, `s` across, centred on (x, y). */
function treat(w: number, x: number, y: number, s: number, accent: string, i: number): string {
  const at = `<g transform="translate(${f1(x)},${f1(y)}) scale(${f1(s / 10)})" stroke-linejoin="round" stroke-linecap="round"`;
  const line = `fill="none" stroke="${C.white}" stroke-width="2"`;
  const body = [
    `<path d="M-9,7 q1,-16 9,-16 t9,16 q-9,4 -18,0z"/><path d="M-4,-1 q1,-4 4,-5" ${line}/>`,
    `<circle r="7"/><path d="M-7,0 l-8,-5 v10z M7,0 l8,-5 v10z"/><path d="M-4,-2 q4,-4 8,0" ${line}/>`,
    i % 3
      ? `<circle r="10"/><path d="M-10,0 q5,-8 10,0 t10,0" ${line}/>`
      : `<path d="M0,-15 q5,0 3.4,6 q-.8,3.6 1.8,8 q2.4,9 -2,13 h-6.4 q-4.4,-4 -2,-13 q2.6,-4.4 1.8,-8 q-1.6,-6 3.4,-6z"/><path d="M-3,-6 h6" ${line}/>`,
    `<path d="M-8,-4 h16 l-3,15 h-10z"/><circle cx="-3" cy="-7" r="5"/><circle cx="4" cy="-7" r="5"/><path d="M4,-10 l4,-9" ${line}/>`,
    `<path d="M-14,0 q5,-9 10,0 t10,0 t8,-3" fill="none" stroke="${accent}" stroke-width="6"/>`,
    `<rect x="-10" y="-10" width="20" height="20" rx="4"/><path d="M-3.3,-10 v20 M3.3,-10 v20 M-10,-3.3 h20 M-10,3.3 h20" ${line}/>`,
    `<path d="M0,-13 q9,12 9,17 a9,9 0 0 1 -18,0 q0,-5 9,-17z"/><path d="M-4,4 q0,4 4,5" ${line}/>`,
    `<path d="M0,0 a3,3 0 0 1 5,3 a7,7 0 0 1 -12,-3 a11,11 0 0 1 20,-2 a13,13 0 0 1 -6,14" fill="none" stroke="${accent}" stroke-width="3.5"/>`,
    i % 2 ? '' : `<rect x="-9" y="-7" width="18" height="18" rx="5"/><rect x="-7" y="-13" width="14" height="5" rx="2"/><path d="M-4,0 h8" ${line}/>`,
    i % 2 ? '' : `<path d="M-8,10 v-8 a6,6 0 0 1 1,-11 a7.5,6 0 0 1 14,0 a6,6 0 0 1 1,11 v8z"/><path d="M-8,5 h16" ${line}/>`,
  ][w];
  return body ? `${at} fill="${accent}">${body}</g>` : star(x, y, s * 0.7, accent, 'none', 0);
}

function treats(w: number, accent: string): string {
  const r = rand(w * 17 + 9);
  const u = (a: number, b: number) => a + (b - a) * r();
  const base = baseOf(w);
  let out = '';
  for (let i = 0; i < 15; i++) {
    const x = u(20, W - 20);
    const y = u(base - BAND + 70, base - 90);
    const cls = w >= 8 && i % 2 ? 'jtwinkle' : i % 2 ? 'jsway' : 'jdrift';
    out += `<g class="${cls}" style="animation-delay:-${u(0, 9).toFixed(1)}s;transform-origin:${f1(x)}px ${f1(y)}px" opacity=".42">${treat(w, x, y, u(9, 15), accent, i)}</g>`;
  }
  return out;
}

/** The striped awning along the top of a kitchen, its scallops hanging into it. */
function awning(y: number, accent: string): string {
  const n = 12;
  const w = W / n;
  let out = `<rect x="-6" y="${y + 24}" width="${W + 12}" height="10" fill="${C.black}" opacity=".18"/>`;
  for (let i = 0; i < n; i++) out += `<path d="M${f1(i * w)},${y - 2} h${f1(w)} v22 a${f1(w / 2)},12 0 0 1 ${f1(-w)},0 z" fill="${i % 2 ? KITCHEN_ROAD.icing : accent}" stroke="${INK}" stroke-width="3"/>`;
  return out + `<rect x="-6" y="${y - 8}" width="${W + 12}" height="9" fill="${INK}"/>`;
}

/** The whole map. Same shape as mapSvg's result. */
export function kitchenMapSvg(p: JourneyProgress, flags: Record<string, MapFlag> = {}, yanked: string[] = []): { svg: string; height: number; focusY: number; current: number } {
  const H = tenBands();
  const current = nextKitchen(p);
  const pts = KITCHEN.map(posOf);
  const cur = current - KITCHEN[0].index;
  const parts: string[] = [
    `<defs><filter id="jmk" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>` +
      `<pattern id="jktile" width="52" height="52" patternUnits="userSpaceOnUse"><path d="M0,0 H52 M0,26 H52 M0,0 V26 M26,26 V52" stroke="${C.white}" stroke-width="2" opacity=".07"/></pattern>` +
      `<pattern id="jkcheck" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="${KITCHEN_ROAD.icing}"/><path d="M0,0 h16 v16 h-16z M16,16 h16 v16 h-16z" fill="${C.red65}"/></pattern>` +
      KITCHEN_THEMES.map((t, w) => `<linearGradient id="jk${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.top}"/><stop offset="1" stop-color="${t.bottom}"/></linearGradient>`).join('') +
      `</defs>`,
  ];
  for (let w = 0; w < KITCHEN_WORLDS; w++) {
    const base = baseOf(w);
    const t = KITCHEN_THEMES[w];
    parts.push(
      `<rect x="0" y="${base - BAND}" width="${W}" height="${BAND + 2}" fill="url(#jk${w})"/><rect x="0" y="${base - BAND}" width="${W}" height="${BAND}" fill="url(#jktile)"/>`,
      `<ellipse cx="${W / 2}" cy="${base - BAND / 2 + 10}" rx="188" ry="350" fill="${t.accent}" opacity=".12"/>`,
      treats(w, t.accent),
    );
  }
  // the floor you come in on
  parts.push(`<rect x="0" y="${baseOf(0)}" width="${W}" height="${H - baseOf(0)}" fill="url(#jkcheck)"/><path d="M0,${baseOf(0)} H${W}" stroke="${INK}" stroke-width="6"/>`);
  for (let w = 0; w < KITCHEN_WORLDS; w++) parts.push(awning(baseOf(w) - BAND, KITCHEN_THEMES[w].accent));
  // the gingerbread road, piped with icing: the walked part bright, the road ahead a little paler
  for (const [d, op] of [
    [road(pts.slice(0, cur + 1), 140), 1],
    [cur < pts.length - 1 ? road(pts.slice(cur)) : '', 0.72],
  ] as const) {
    if (!d) continue;
    parts.push(
      `<g opacity="${op}" fill="none" stroke-linecap="round"><path d="${d}" stroke="${INK}" stroke-width="32" filter="url(#jmk)"/><path d="${d}" stroke="${KITCHEN_ROAD.crust}" stroke-width="23"/>` +
        `<path d="${d}" stroke="${KITCHEN_ROAD.bread}" stroke-width="17"/><path d="${d}" stroke="${KITCHEN_ROAD.icing}" stroke-width="5" stroke-dasharray="1 15"/></g>`,
    );
  }
  for (let w = 0; w < KITCHEN_WORLDS; w++) {
    const base = baseOf(w);
    const t = KITCHEN_THEMES[w];
    const lock = kitchenLock(w, p);
    const stages = KITCHEN.filter((s) => s.world === w);
    const got = stages.reduce((n, s) => n + (p[s.id]?.stars ?? 0), 0);
    if (lock) parts.push(`<rect x="0" y="${base - BAND}" width="${W}" height="${BAND}" fill="${C.bg}" opacity=".4"/>`);
    const by = base - 52;
    parts.push(
      `<g transform="rotate(${w % 2 === 0 ? -1.5 : 1.5} ${W / 2} ${by})"><rect x="56" y="${by - 26}" width="${W - 112}" height="52" rx="14" fill="${INK}" stroke="${t.accent}" stroke-width="4" filter="url(#jmk)"/>` +
        `<text x="${W / 2}" y="${by - 3}" text-anchor="middle" class="jwt" fill="${t.accent}">WORLD ${w + 1} · ${t.name.toUpperCase()}</text>` +
        `<text x="${W / 2}" y="${by + 17}" text-anchor="middle" class="jws" fill="${lock ? C.gold : C.text}">${lock ? `🔒 ${lock}` : `${KITCHEN_IDEAS[w]} · ${got}/${stages.length * 3} ★`}</text></g>`,
    );
    for (const st of stages) {
      const state = stateOf(st, p, current);
      parts.push(jar(st, t.accent, state));
      const [x, y] = posOf(st);
      const d = x > W / 2 ? -1 : 1;
      parts.push(starPill(x + d * (st.twist ? 118 : -78), y + 4, p[st.id]?.stars ?? 0, !!p[st.id] && state !== 'locked'));
    }
  }
  for (const st of KITCHEN) {
    if (flags[st.id] && kitchenWorldOpen(st.world, p)) parts.push(skullFlag(st, flags[st.id], false));
    else if (yanked.includes(st.id)) parts.push(skullFlag(st, null, true));
  }
  // your Jelly in a chef's hat, hopping on the current jar
  const [cx, cy] = pts[cur];
  parts.push(jelly(cx, cy - (KITCHEN[cur].twist ? 90 : 78), true), nextUp(cx, cy));
  return { svg: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin meet" class="jkitchen">${parts.join('')}</svg>`, height: H, focusY: cy, current };
}
