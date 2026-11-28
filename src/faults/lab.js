import { el, clear } from '../ui/dom.js';

/** Geçici: bu bölüm entegre edilene kadar dürüst bir yer tutucu gösterir. */
export function mount({ els, vehicleRoot }) {
  clear(els.sheet).append(el('div', { class: 'sheet-inner' }, el('h2', { text: 'Hazırlanıyor' }), el('p', { class: 'lead', text: 'Bu bölüm henüz tamamlanmadı.' })));
  return { dispose() {} };
}
