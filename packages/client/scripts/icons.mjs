/**
 * App icons from one SVG: npm run icons (writes public/icons/*.png and public/favicon.svg).
 * Original art: a red Jelly with a blue and a yellow friend, on the game's night-blue glass.
 */
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const out = new URL('../public/', import.meta.url);

/** `rounded`: a tile with corners (favicon, "any" icon). Maskable icons are full-bleed: the OS cuts the shape. */
function svg({ rounded, scale = 1 }) {
  const bg = rounded
    ? '<rect x="16" y="16" width="480" height="480" rx="112" fill="url(#bg)"/>'
    : '<rect width="512" height="512" fill="url(#bg)"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2a4a"/><stop offset="1" stop-color="#0b1020"/></linearGradient>
    <radialGradient id="red" cx="0.38" cy="0.32" r="0.8"><stop offset="0" stop-color="#ff6a85"/><stop offset="0.55" stop-color="#ff2a55"/><stop offset="1" stop-color="#c8103a"/></radialGradient>
    <radialGradient id="blue" cx="0.38" cy="0.3" r="0.8"><stop offset="0" stop-color="#5cb8ff"/><stop offset="1" stop-color="#0068d6"/></radialGradient>
    <radialGradient id="yel" cx="0.38" cy="0.3" r="0.8"><stop offset="0" stop-color="#ffe07a"/><stop offset="1" stop-color="#e69a00"/></radialGradient>
  </defs>
  ${bg}
  <g transform="translate(256 262) scale(${scale}) translate(-256 -262)">
    <!-- friends peeking in from the sides -->
    <g>
      <path d="M96 384c-4-46 26-78 66-78s70 32 66 78c-2 24-30 34-66 34s-64-10-66-34z" fill="url(#blue)"/>
      <circle cx="146" cy="352" r="12" fill="#fff"/><circle cx="182" cy="352" r="12" fill="#fff"/>
      <circle cx="149" cy="355" r="6" fill="#0b1020"/><circle cx="185" cy="355" r="6" fill="#0b1020"/>
    </g>
    <g>
      <path d="M284 384c-4-46 26-78 66-78s70 32 66 78c-2 24-30 34-66 34s-64-10-66-34z" fill="url(#yel)"/>
      <path d="M350 300l-8-22 16 0z" fill="#e69a00"/>
      <path d="M318 352q12-10 24 0M358 352q12-10 24 0" stroke="#0b1020" stroke-width="7" fill="none" stroke-linecap="round"/>
    </g>
    <!-- the star: a red Jelly, front and centre -->
    <g>
      <path d="M150 300c-8-84 42-150 106-150s114 66 106 150c-4 44-50 62-106 62s-102-18-106-62z" fill="url(#red)"/>
      <path d="M212 160l14-34 16 30 14-38 14 38 16-30 14 34z" fill="#ff2a55"/>
      <ellipse cx="206" cy="208" rx="26" ry="14" fill="#fff" opacity="0.35" transform="rotate(-25 206 208)"/>
      <circle cx="224" cy="262" r="24" fill="#fff"/><circle cx="290" cy="262" r="24" fill="#fff"/>
      <circle cx="230" cy="268" r="12" fill="#0b1020"/><circle cx="296" cy="268" r="12" fill="#0b1020"/>
      <circle cx="234" cy="263" r="4" fill="#fff"/><circle cx="300" cy="263" r="4" fill="#fff"/>
      <path d="M240 312q17 14 34 0" stroke="#0b1020" stroke-width="8" fill="none" stroke-linecap="round"/>
      <circle cx="196" cy="300" r="12" fill="#ff8aa2" opacity="0.6"/><circle cx="318" cy="300" r="12" fill="#ff8aa2" opacity="0.6"/>
    </g>
  </g>
</svg>`;
}

function png(name, size, opts) {
  const r = new Resvg(svg(opts), { fitTo: { mode: 'width', value: size } });
  writeFileSync(new URL(`icons/${name}`, out), r.render().asPng());
}

writeFileSync(new URL('favicon.svg', out), svg({ rounded: true }));
png('icon-192.png', 192, { rounded: true });
png('icon-512.png', 512, { rounded: true });
// maskable: keep the art inside the 80% safe circle
png('maskable-512.png', 512, { rounded: false, scale: 0.78 });
png('maskable-192.png', 192, { rounded: false, scale: 0.78 });
// iOS home screen: square, iOS rounds it
png('apple-touch-icon.png', 180, { rounded: false, scale: 0.9 });
console.log('icons written');
