import { DEFAULTS, KNOBS, T, resetTune, setTune, tuneDiff } from '../tuning';
import { STAGES } from './stages';

export interface PanelActions {
  stage: (id: string) => void;
  garbage: () => void;
  nextTheme: () => void;
}

const CSS = `
#tune{position:fixed;top:8px;right:8px;z-index:50;width:min(300px,calc(100vw - 16px));max-height:calc(100dvh - 16px);
  overflow:auto;background:rgb(13 19 34 / .94);border:1px solid #2a3854;border-radius:16px;padding:12px 14px;
  font:12px/1.35 ui-rounded,system-ui,sans-serif;color:#eef2ff;box-shadow:0 12px 40px rgb(0 0 0 / .5);touch-action:auto}
#tune.hidden{display:none}
/* phones: a short sheet over the HUD and the top of the jar; the test stages all play out at the bottom */
@media (max-width:700px){#tune{top:8px;left:8px;right:8px;width:auto;max-height:30dvh;background:rgb(13 19 34 / .9)}}
#tune header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
#tune h2{font-size:14px;margin:0}
#tune h3{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#8b97b8;margin:12px 0 6px}
#tune .row{display:grid;grid-template-columns:1fr 44px;gap:2px 8px;align-items:center;margin-bottom:6px}
#tune .row label{display:flex;justify-content:space-between}
#tune .row label .changed{color:#ffbe00}
#tune .row input{grid-column:1 / span 2;width:100%;accent-color:#ffbe00;margin:0}
#tune .row output{text-align:right;font-variant-numeric:tabular-nums;color:#8b97b8;grid-row:1;grid-column:2}
#tune .btns{display:flex;flex-wrap:wrap;gap:6px}
#tune button{border:1px solid #2a3854;background:#1e2840;color:#eef2ff;border-radius:10px;padding:6px 10px;font:inherit;font-weight:700;min-height:32px}
#tune button.x{background:none;border:none;font-size:18px;padding:0 4px;min-height:auto}
#tune .hint{color:#8b97b8;margin-top:10px}
`;

const fmt = (v: number, step: number) => (step >= 1 ? String(v) : v.toFixed(step < 0.1 ? 2 : 1));

export function installTunePanel(actions: PanelActions): void {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const el = document.createElement('aside');
  el.id = 'tune';
  el.className = new URLSearchParams(location.search).has('tune') ? '' : 'hidden';
  document.body.appendChild(el);

  const render = () => {
    el.innerHTML = `
      <header><h2>Juice tuning</h2><button class="x" data-close aria-label="Close">×</button></header>
      <h3>Test stages</h3>
      <div class="btns">
        ${Object.entries(STAGES).map(([id, s]) => `<button data-stage="${id}">${s.label}</button>`).join('')}
        <button data-garbage>Garbage</button>
        <button data-next-theme>Next level ▸</button>
      </div>
      ${KNOBS.map(
        (g) => `<h3>${g.group}</h3>${g.knobs
          .map(
            (k) => `<div class="row">
              <label for="k-${k.key}"><span class="${T[k.key] !== DEFAULTS[k.key] ? 'changed' : ''}">${k.label}</span></label>
              <output id="o-${k.key}">${fmt(T[k.key], k.step)}</output>
              <input id="k-${k.key}" data-k="${k.key}" type="range" min="${k.min}" max="${k.max}" step="${k.step}" value="${T[k.key]}">
            </div>`,
          )
          .join('')}`,
      ).join('')}
      <h3>Save</h3>
      <div class="btns"><button data-copy>Copy JSON</button><button data-reset>Reset all</button></div>
      <div class="hint">Changes apply live and are remembered on this device. Toggle with the \` key or open with ?tune.</div>
    `;
  };
  render();

  el.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    const key = input.dataset.k as keyof typeof T | undefined;
    if (!key) return;
    const knob = KNOBS.flatMap((g) => g.knobs).find((k) => k.key === key)!;
    setTune(key, Number(input.value));
    el.querySelector(`#o-${key}`)!.textContent = fmt(T[key], knob.step);
    input.previousElementSibling?.previousElementSibling
      ?.querySelector('span')
      ?.classList.toggle('changed', T[key] !== DEFAULTS[key]);
  });

  el.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.stage) actions.stage(b.dataset.stage);
    if ('nextTheme' in b.dataset) actions.nextTheme();
    else if ('garbage' in b.dataset) actions.garbage();
    else if ('close' in b.dataset) el.classList.add('hidden');
    else if ('reset' in b.dataset) {
      resetTune();
      render();
    } else if ('copy' in b.dataset) {
      const json = JSON.stringify(tuneDiff(), null, 2);
      try {
        await navigator.clipboard.writeText(json);
        b.textContent = 'Copied!';
      } catch {
        prompt('Tuning JSON', json);
      }
      setTimeout(() => (b.textContent = 'Copy JSON'), 1200);
    }
    b.blur(); // keep Space/arrows going to the game, not the button
  });

  addEventListener('keydown', (e) => {
    if (e.code === 'Backquote') el.classList.toggle('hidden');
  });
}
