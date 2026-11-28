import { el, clear } from './dom.js';
import { VARIANT_LABELS } from '../core/variants.js';

const VIEWS = [
  ['izometrik', 'İzometrik'],
  ['on', 'Ön'],
  ['yan', 'Yan'],
  ['ust', 'Üst'],
  ['arka', 'Arka'],
];

/** Görüntü alanının altındaki araç bandı ve sağ alttaki antet kutusu. */
export function createToolbar(bar, viewportEl, h) {
  const explode = el('input', {
    type: 'range',
    min: '0',
    max: '100',
    value: '0',
    'aria-label': 'Parçala: aracı katman katman aç',
    on: { input: (e) => h.onExplode(Number(e.target.value) / 100) },
  });
  const xray = el('input', { type: 'checkbox', on: { change: (e) => h.onXray(e.target.checked) } });
  const edges = el('input', { type: 'checkbox', checked: true, on: { change: (e) => h.onEdges(e.target.checked) } });
  const reset = el('button', { class: 'tool', on: { click: () => h.onReset() } }, 'Tümünü tak');
  const views = VIEWS.map(([id, label]) => el('button', { class: 'tool', on: { click: () => h.onView(id) } }, label));

  clear(bar).append(
    el('label', {}, 'Parçala', explode),
    el('span', { class: 'sep' }),
    el('label', {}, xray, 'Saydam kaporta'),
    el('label', {}, edges, 'Çizgiler'),
    el('span', { class: 'sep' }),
    el('div', { class: 'group', role: 'group', 'aria-label': 'Görünüm' }, views),
    el('span', { class: 'sep' }),
    reset,
  );

  const tb = {
    tur: el('div'),
    secili: el('div'),
    sokulu: el('div'),
  };
  const block = el(
    'div',
    { class: 'titleblock', 'aria-hidden': 'true' },
    el('div', { text: 'TÜR' }),
    tb.tur,
    el('div', { text: 'SEÇİLİ' }),
    tb.secili,
    el('div', { text: 'SÖKÜLÜ' }),
    tb.sokulu,
    el('div', { text: 'ÖLÇÜ' }),
    el('div', { text: 'metre · 1:1' }),
  );
  viewportEl.append(block);

  return {
    setExplode(v) {
      explode.value = String(Math.round(v * 100));
    },
    setXray(v) {
      xray.checked = v;
    },
    status({ variant, selectedName, detachedCount }) {
      tb.tur.textContent = VARIANT_LABELS[variant];
      tb.secili.textContent = selectedName ?? '—';
      tb.sokulu.textContent = `${detachedCount} parça`;
      reset.disabled = detachedCount === 0 && Number(explode.value) === 0;
    },
    setEnabled(on) {
      for (const n of bar.querySelectorAll('input,button')) n.disabled = !on;
    },
  };
}
