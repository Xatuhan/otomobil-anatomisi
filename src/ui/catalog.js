import { el, clear, svgIcon, ICONS } from './dom.js';
import { searchParts } from '../core/search.js';
import { SYSTEMS } from '../data/systems.js';

/**
 * Numaralı parça kataloğu. Sistem başlıkları katman olarak gizlenip gösterilebilir.
 * entries: [{ info, ad, kisa, system, count, no, detached }]
 */
export function createCatalog(container, { onSelect, onToggleSystem }) {
  let entries = [];
  let selected = null;
  let hidden = new Set();
  let query = '';

  const input = el('input', {
    type: 'search',
    placeholder: 'Parça ara (ör. buji, turbo, batarya)',
    'aria-label': 'Parça ara',
    autocomplete: 'off',
    spellcheck: 'false',
    maxlength: '60',
  });
  const list = el('div', { class: 'catalog-list' });
  clear(container).append(el('label', { class: 'search' }, svgIcon(ICONS.ara), input), list);

  input.addEventListener('input', () => {
    query = input.value;
    render();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      list.querySelector('.row')?.focus();
    }
  });

  list.addEventListener('keydown', (e) => {
    const rows = [...list.querySelectorAll('.row')];
    const i = rows.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      rows[Math.min(rows.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
    } else if (e.key === 'Escape') {
      onSelect(null);
    }
  });

  function render() {
    const shown = searchParts(query, entries);
    const bySys = new Map();
    for (const e of shown) {
      if (!bySys.has(e.system)) bySys.set(e.system, []);
      bySys.get(e.system).push(e);
    }
    clear(list);
    if (shown.length === 0) {
      list.append(el('p', { class: 'empty-search', text: 'Bu aramaya uyan parça yok.' }));
      return;
    }
    for (const sys of SYSTEMS) {
      const items = bySys.get(sys.id);
      if (!items) continue;
      if (query.trim()) items.sort((a, b) => shown.indexOf(a) - shown.indexOf(b));
      const isHidden = hidden.has(sys.id);
      const toggle = el(
        'button',
        {
          class: 'sys-toggle',
          title: isHidden ? 'Katmanı göster' : 'Katmanı gizle',
          'aria-label': `${sys.ad} katmanını ${isHidden ? 'göster' : 'gizle'}`,
          'aria-pressed': String(!isHidden),
          on: { click: () => onToggleSystem(sys.id) },
        },
        svgIcon(isHidden ? ICONS.gozKapali : ICONS.goz),
      );
      list.append(
        el(
          'section',
          { class: 'sys' + (isHidden ? ' is-hidden' : ''), 'aria-label': sys.ad },
          el('div', { class: 'sys-head' }, el('h2', { text: sys.ad }), el('span', { class: 'count', text: String(items.length) }), toggle),
          el(
            'ul',
            { class: 'rows', role: 'listbox', 'aria-label': sys.ad },
            items.map((e) =>
              el(
                'li',
                {},
                el(
                  'button',
                  {
                    class: 'row' + (e.detached ? ' is-off' : ''),
                    role: 'option',
                    'aria-selected': String(e.info === selected),
                    dataset: { info: e.info },
                    on: { click: () => onSelect(e.info, { fromCatalog: true }) },
                  },
                  el('span', { class: 'no', text: String(e.no).padStart(2, '0') }),
                  el('span', { class: 'name', text: e.ad }),
                  e.count > 1 ? el('span', { class: 'mult', text: `×${e.count}` }) : null,
                ),
              ),
            ),
          ),
        ),
      );
    }
  }

  return {
    update(next) {
      entries = next.entries ?? entries;
      selected = next.selected !== undefined ? next.selected : selected;
      hidden = next.hidden ?? hidden;
      render();
    },
    reveal(info) {
      const row = list.querySelector(`.row[data-info="${CSS.escape(info)}"]`);
      row?.scrollIntoView({ block: 'nearest' });
    },
    focusSearch: () => input.focus(),
  };
}
