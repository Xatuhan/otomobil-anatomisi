/**
 * Arıza Laboratuvarı arayüzü: koşul + en fazla 3 arıza seçilir, benzetim oynatılır;
 * etkiler gösterge panelinde, olay akışında ve 3D sahnede izlenir.
 * Benzetim saf JS'dir (sim.js); bu dosya yalnızca sunum ve sahne etkileridir.
 */
import { el, clear } from '../ui/dom.js';
import { createSim, CONDITIONS, CONDITION_LABELS, faultsFor, conflictsWith } from './sim.js';
import { createDashboard } from './dashboard.js';
import { createEffects } from './effects.js';
import { VARIANT_LABELS } from '../core/variants.js';
import { contentOf, loadContent, isContentLoaded } from '../data/content.js';

const MAX_FAULTS = 3;
const DT = 0.5; // benzetim adımı (s)
const MAX_T = 3600;
const SPEEDS = [
  [1, '×1'],
  [10, '×10'],
  [60, '×60'],
];
const KIND_LABEL = {
  lamba: 'Lamba',
  gosterge: 'Gösterge',
  hasar: 'Hasar',
  durma: 'Motor durdu',
  calismaz: 'Çalışmıyor',
  bilgi: 'Bilgi',
  tehlike: 'Tehlike',
};
const CATEGORY = [
  ['Motor', (f) => !f.variants.includes('ev') && f.variants.length < 4],
  ['Elektrikli tahrik', (f) => f.variants.length === 1 && f.variants[0] === 'ev'],
  ['Bütün türler', (f) => f.variants.length === 4],
];

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const sec = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function mount({ viewer, registry, assembly, variant, els, say }) {
  let v = variant;
  let condition = 'rolanti';
  let chosen = [];
  let sim = null;
  let simT = 0;
  let acc = 0;
  let playing = false;
  let speed = 10;
  let events = [];
  let dashTimer = 0;
  let disposed = false;
  const affected = new Set();

  els.setBand(false);
  els.titleblock?.setAttribute('hidden', '');

  // ── Sol: koşul ve arıza seçimi ────────────────────────────────────
  const left = el('div', { class: 'lab-left' });
  clear(els.catalog).append(left);

  // ── Sağ: gösterge, kontroller, olay akışı ─────────────────────────
  const dashHost = el('div', { class: 'dash-host' });
  const timeEl = el('span', { class: 'sim-time', text: '00:00' });
  const playBtn = el('button', { class: 'btn primary', on: { click: () => (playing ? pause() : play()) } }, 'Başlat');
  const resetBtn = el('button', { class: 'btn', on: { click: () => reset() } }, 'Baştan al');
  const speedBtns = SPEEDS.map(([k, label]) =>
    el('button', { class: 'tool', 'aria-pressed': String(k === speed), on: { click: () => setSpeed(k) } }, label),
  );
  const advice = el('p', { class: 'advice' });
  const feed = el('ol', { class: 'feed', 'aria-live': 'polite' });
  const details = el('div', { class: 'fault-details' });
  const right = el(
    'div',
    { class: 'lab-right' },
    dashHost,
    el(
      'div',
      { class: 'lab-controls' },
      playBtn,
      resetBtn,
      el('span', { class: 'sep' }),
      el('div', { class: 'group', role: 'group', 'aria-label': 'Benzetim hızı' }, speedBtns),
      el('span', { class: 'sim-clock' }, 'Süre ', timeEl),
    ),
    el(
      'div',
      { class: 'sheet-inner' },
      el('section', { class: 'section' }, el('h3', { text: 'SÜRÜCÜ NE YAPMALI' }), advice),
      el('section', { class: 'section' }, el('h3', { text: 'OLAY AKIŞI' }), feed),
      details,
      el('p', {
        class: 'note',
        text: 'Süreler ve değerler tipik ve yaklaşıktır; gerçek araçta motor tipine, hava sıcaklığına ve sürüşe göre değişir. Benzetim hızlandırılmıştır.',
      }),
    ),
  );
  clear(els.sheet).append(right);

  const dash = createDashboard(dashHost, v);
  const fx = viewer ? createEffects({ viewer, registry, assembly }) : null;

  function renderLeft() {
    const faults = faultsFor(v);
    const byCat = CATEGORY.map(([name, pred]) => [name, faults.filter(pred)]).filter(([, l]) => l.length);
    const blocked = new Set(chosen.flatMap((id) => conflictsWith(id)));
    clear(left).append(
      el('div', { class: 'sheet-inner' }, el('p', { class: 'kicker', text: `Arıza Laboratuvarı · ${VARIANT_LABELS[v]}` }), el('h2', { text: 'Bir arıza seçin, sonucunu izleyin' }), el('p', {
        class: 'lead',
        text: 'Aracın durumunu ve en fazla üç arızayı seçin, sonra Başlat’a basın. Aynı arıza motor çalışırken ve dururken farklı sonuç verir.',
      })),
      el(
        'section',
        { class: 'sys' },
        el('div', { class: 'sys-head' }, el('h2', { text: 'Aracın durumu' })),
        el(
          'div',
          { class: 'choices', role: 'radiogroup', 'aria-label': 'Aracın durumu' },
          CONDITIONS.map((c) =>
            el(
              'label',
              { class: 'choice' },
              el('input', { type: 'radio', name: 'kosul', value: c, checked: c === condition, on: { change: () => { condition = c; reset(); } } }),
              CONDITION_LABELS[c],
            ),
          ),
        ),
      ),
      ...byCat.map(([name, list]) =>
        el(
          'section',
          { class: 'sys' },
          el('div', { class: 'sys-head' }, el('h2', { text: name }), el('span', { class: 'count', text: String(list.length) })),
          el(
            'div',
            { class: 'choices' },
            list.map((f) => {
              const isChosen = chosen.includes(f.id);
              const isConflict = !isChosen && blocked.has(f.id);
              return el(
                'label',
                { class: 'choice', title: isConflict ? 'Seçili başka bir arızayla çeliştiği için birlikte seçilemez' : null },
                el('input', {
                  type: 'checkbox',
                  value: f.id,
                  checked: isChosen,
                  disabled: isConflict || (!isChosen && chosen.length >= MAX_FAULTS),
                  on: { change: (e) => toggleFault(f.id, e.target.checked) },
                }),
                f.ad,
              );
            }),
          ),
        ),
      ),
    );
  }

  function toggleFault(id, on) {
    chosen = on ? [...new Set([...chosen, id])].slice(0, MAX_FAULTS) : chosen.filter((x) => x !== id);
    renderLeft();
    reset();
  }

  function renderDetails() {
    const faults = faultsFor(v).filter((f) => chosen.includes(f.id));
    clear(details).append(
      ...faults.map((f) =>
        el(
          'section',
          { class: 'section' },
          el('h3', { text: f.ad }),
          el('p', { text: f.aciklama }),
          el('p', {}, el('b', { text: 'Onarım: ' }), f.onarim),
          f.parts?.length
            ? el('p', { class: 'meta' }, el('b', { text: 'İlgili parçalar: ' }), f.parts.map((p) => contentOf(p)?.ad ?? p).join(', '))
            : null,
        ),
      ),
    );
  }

  function reset() {
    pause();
    simT = 0;
    acc = 0;
    events = [];
    affected.clear();
    clear(feed);
    sim = null;
    try {
      sim = createSim({ variant: v, condition, faults: chosen.map((id) => ({ id, at: 0 })) });
    } catch (err) {
      say?.(err.message);
    }
    advice.textContent = chosen.length ? 'Başlat’a basın.' : 'Önce soldan en az bir arıza seçin.';
    playBtn.disabled = !sim || chosen.length === 0;
    renderDetails();
    timeEl.textContent = fmtTime(0);
    dash.update(sim?.state ?? {});
    fx?.reset();
    applyTints();
  }

  function applyTints() {
    const faultParts = new Set(faultsFor(v).filter((f) => chosen.includes(f.id)).flatMap((f) => f.parts ?? []));
    fx?.tint(faultParts, affected);
  }

  function play() {
    if (!sim || sim.done) return;
    playing = true;
    playBtn.textContent = 'Duraklat';
    viewer?.requestRender();
    if (!viewer) tickWithoutViewer();
  }
  function pause() {
    playing = false;
    playBtn.textContent = 'Başlat';
  }
  function setSpeed(k) {
    speed = k;
    speedBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(SPEEDS[i][0] === k)));
  }

  let fallbackTimer = 0;
  function tickWithoutViewer() {
    clearTimeout(fallbackTimer);
    if (!playing) return;
    advance(0.1);
    fallbackTimer = setTimeout(tickWithoutViewer, 100);
  }

  function advance(dt) {
    if (!sim) return false;
    if (playing) {
      acc += dt * speed;
      let added = 0;
      while (acc >= DT && !sim.done && simT < MAX_T) {
        acc -= DT;
        simT += DT;
        for (const e of sim.step(DT)) {
          addEvent(e);
          added++;
        }
      }
      if (added) {
        applyTints(); // yüksek hızda bir karede çok olay olabilir: tek seferde
        feed.lastChild?.scrollIntoView({ block: 'nearest' });
      }
      if (sim.done || simT >= MAX_T) {
        pause();
        say?.('Benzetim sona erdi');
      }
      timeEl.textContent = fmtTime(simT);
    }
    dashTimer += dt;
    if (dashTimer > 0.1) {
      dashTimer = 0;
      dash.update(sim.state);
      advice.textContent = sim.state.surucuUyarisi || advice.textContent;
    }
    const fxActive = fx ? fx.update(dt, sim.state, playing) : false;
    return playing || fxActive;
  }

  function addEvent(e) {
    events.push(e);
    for (const p of e.parts ?? []) affected.add(p);
    fx?.onEvent(e);
    feed.append(
      el(
        'li',
        { class: `ev ev-${e.kind}` },
        el('span', { class: 't', text: fmtTime(e.t) }),
        el('span', { class: 'k', text: KIND_LABEL[e.kind] ?? e.kind }),
        el('span', { class: 'x', text: e.text }),
      ),
    );
  }

  const removeAnimator = viewer?.addAnimator((dt) => advance(dt));

  renderLeft();
  reset();
  if (!isContentLoaded()) {
    loadContent().then(() => {
      if (!disposed) renderDetails();
    }, () => {});
  }

  return {
    setVariant(next) {
      v = next;
      chosen = chosen.filter((id) => faultsFor(v).some((f) => f.id === id));
      dash.setVariant(v);
      renderLeft();
      reset();
    },
    dispose() {
      disposed = true;
      pause();
      clearTimeout(fallbackTimer);
      removeAnimator?.();
      fx?.dispose();
      dash.dispose();
      els.setBand(true);
      els.titleblock?.removeAttribute('hidden');
    },
  };
}
