/**
 * Motor Atölyesi: motor sehpada, parçalar tek tek sökülür, dört zamanlı çevrim canlandırılır.
 * Elektrikli türde atölye elektrik motorunu (stator, rotor, dönen manyetik alan) açar.
 * Araç sahnesiyle aynı WebGL bağlamını kullanır; çıkışta kendi kaynaklarını serbest bırakır.
 */
import { el, clear } from '../ui/dom.js';
import { createCatalog } from '../ui/catalog.js';
import { createSheet } from '../ui/sheet.js';
import { createAssembly } from '../core/assembly.js';
import { createPicker } from '../core/picking.js';
import { systemName, SYSTEMS } from '../data/systems.js';
import { VARIANT_LABELS } from '../core/variants.js';
import { buildEngine } from './engine-model.js';
import { buildMotor } from './motor-model.js';
import { FIRING_ORDER, STROKE_LABELS, strokeOf } from './cycle.js';
import WORKSHOP from '../data/workshop.json';

const contentOf = (info) => WORKSHOP.parts?.[info] ?? null;

function disposeTree(root) {
  const geos = new Set();
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
  });
  for (const g of geos) g.dispose();
}

export function mount({ viewer, vehicleRoot, variant, els, say }) {
  let v = variant;
  let model = null;
  let assembly = null;
  let picker = null;
  let selected = null;
  let hidden = new Set();
  let playing = true;
  let rpm = 30; // görsel hız (devir/dakika, yavaş çekim)
  let angle = 0; // derece (krank) ya da rotor açısı
  let uiTimer = 0;

  els.setBand(false);
  els.titleblock?.setAttribute('hidden', '');
  if (vehicleRoot) vehicleRoot.visible = false;
  viewer?.setContactShadow(false);

  // ── Sağ panel: çevrim kutusu + parça sayfası ──────────────────────
  const cycleBox = el('div', { class: 'cycle' });
  const sheetHost = el('div');
  clear(els.sheet).append(cycleBox, sheetHost);
  const sheet = createSheet(sheetHost, {
    onToggle: (info) => {
      assembly.toggleInfo(info);
      viewer?.requestRender();
      refresh();
    },
    onToggleGroup: (g) => {
      assembly.toggleGroup(g);
      viewer?.requestRender();
      refresh();
    },
    onFrame: (info) => viewer?.frameObject(model.registry.byInfo(info).map((p) => p.object)),
    onCopyLink: () => say?.('Atölye parçaları için bağlantı paylaşımı yok; araç görünümündeki parçaları paylaşabilirsiniz.'),
  });

  const catalog = createCatalog(els.catalog, {
    onSelect: (info) => select(info),
    onToggleSystem: (sys) => {
      if (hidden.has(sys)) hidden.delete(sys);
      else hidden.add(sys);
      assembly.setHiddenSystems(hidden);
      viewer?.requestRender();
      refresh();
    },
  });

  // çevrim kontrolleri
  const playBtn = el('button', { class: 'btn primary', on: { click: () => { playing = !playing; playBtn.textContent = playing ? 'Duraklat' : 'Oynat'; viewer?.requestRender(); } } }, 'Duraklat');
  const speedIn = el('input', { type: 'range', min: '0', max: '120', value: String(rpm), 'aria-label': 'Canlandırma hızı', on: { input: (e) => { rpm = Number(e.target.value); viewer?.requestRender(); } } });
  const explodeIn = el('input', { type: 'range', min: '0', max: '100', value: '0', 'aria-label': 'Motoru parçala', on: { input: (e) => { assembly.setExplode(Number(e.target.value) / 100); viewer?.requestRender(); } } });
  const resetBtn = el('button', { class: 'btn quiet', on: { click: () => { assembly.resetAll(); explodeIn.value = '0'; viewer?.requestRender(); refresh(); } } }, 'Tümünü tak');
  const angleOut = el('span', { class: 'mono' });
  const table = el('div', { class: 'strokes' });
  const stepBtn = (deg, label) => el('button', { class: 'tool', on: { click: () => { playing = false; playBtn.textContent = 'Oynat'; angle = (angle + deg + 720) % 720; apply(); } } }, label);

  function buildCycleBox() {
    const isEv = v === 'ev';
    clear(cycleBox).append(
      el('div', { class: 'sheet-inner cycle-inner' },
        el('p', { class: 'kicker', text: `Motor Atölyesi · ${VARIANT_LABELS[v]}` }),
        el('h2', { text: isEv ? 'Elektrik motoru' : 'Dört zamanlı çevrim' }),
        el('p', {
          class: 'lead',
          text: isEv
            ? 'Stator sargılarındaki üç fazlı akım dönen bir manyetik alan üretir; rotordaki mıknatıslar bu alanı izleyerek döner. Turuncu ok alanın yönünü gösterir.'
            : `Krank mili iki tur dönerken her silindir emme, sıkıştırma, ateşleme ve egzoz zamanlarını bir kez yaşar. Ateşleme sırası ${FIRING_ORDER.join('-')}.`,
        }),
        el('div', { class: 'cycle-controls' }, playBtn, stepBtn(-15, '−15°'), stepBtn(15, '+15°'), el('label', {}, 'Hız', speedIn)),
        el('div', { class: 'cycle-controls' }, el('label', {}, 'Parçala', explodeIn), resetBtn),
        el('p', { class: 'meta' }, isEv ? 'Rotor açısı: ' : 'Krank açısı: ', angleOut),
        isEv ? null : table,
      ),
    );
  }

  function renderTable() {
    if (v === 'ev') {
      angleOut.textContent = `${Math.round(angle % 360)}°`;
      return;
    }
    angleOut.textContent = `${Math.round(angle % 720)}° / 720°`;
    clear(table).append(...
      [1, 2, 3, 4].map((c) => {
        const st = strokeOf(c, angle % 720);
        return el('div', { class: `stroke st-${st}` }, el('span', { class: 'cyl', text: `Silindir ${c}` }), el('span', { class: 'lbl', text: STROKE_LABELS[st] }));
      }),
    );
  }

  function apply() {
    if (!model) return;
    if (v === 'ev') model.setAngle((angle * Math.PI) / 180);
    else model.setCrank(angle % 720);
    renderTable();
    viewer?.requestRender();
  }

  function load() {
    if (model && viewer) {
      viewer.scene.remove(model.root);
      disposeTree(model.root);
    }
    picker?.dispose();
    model = v === 'ev' ? buildMotor() : buildEngine({ variant: v });
    assembly = createAssembly(model.registry);
    assembly.setVariant(v);
    assembly.setHiddenSystems(hidden);
    selected = null;
    if (viewer) {
      viewer.addEdgesAsync(model.root);
      viewer.scene.add(model.root);
      viewer.frameObject(model.root, { keepDirection: false });
      picker = createPicker(viewer, model.registry);
      picker.onPick((partId) => select(partId ? model.registry.get(partId).info : null));
    }
    buildCycleBox();
    apply();
    refresh();
  }

  function entries() {
    const seen = new Map();
    for (const p of model.registry.forVariant(v)) {
      const e = seen.get(p.info);
      if (e) e.count++;
      else seen.set(p.info, { info: p.info, system: p.system, count: 1, group: p.group, variants: p.variants });
    }
    const order = new Map(SYSTEMS.map((s, i) => [s.id, i]));
    const list = [...seen.values()].sort((a, b) => order.get(a.system) - order.get(b.system));
    list.forEach((e, i) => {
      e.no = i + 1;
      e.ad = contentOf(e.info)?.ad ?? e.info;
      e.kisa = contentOf(e.info)?.kisa ?? '';
      e.detached = assembly.isInfoDetached(e.info);
    });
    return list;
  }

  function select(info) {
    selected = info && model.registry.byInfo(info).length ? info : null;
    const tint = new Map();
    if (selected) for (const p of model.registry.byInfo(selected)) tint.set(p.id, 'vurgu');
    assembly.setTint(tint);
    viewer?.requestRender();
    refresh();
  }

  function refresh() {
    const list = entries();
    catalog.update({ entries: list, selected, hidden });
    const sel = list.find((e) => e.info === selected);
    if (sel) sheet.showPart({ ...sel, content: contentOf(sel.info), systemName: systemName(sel.system), detached: assembly.isInfoDetached(sel.info) });
    else sheet.clear();
  }

  const removeAnimator = viewer?.addAnimator((dt) => {
    const moving = assembly?.update(dt) ?? false;
    if (playing && rpm > 0 && model) {
      angle = (angle + dt * rpm * 6) % 720;
      if (v === 'ev') model.setAngle((angle * Math.PI) / 180);
      else model.setCrank(angle);
      uiTimer += dt;
      if (uiTimer > 0.12) {
        uiTimer = 0;
        renderTable();
      }
      return true;
    }
    return moving;
  });

  load();

  return {
    setVariant(next) {
      v = next;
      load();
    },
    dispose() {
      removeAnimator?.();
      picker?.dispose();
      if (model && viewer) {
        viewer.scene.remove(model.root);
        disposeTree(model.root);
      }
      model = null;
      if (vehicleRoot) vehicleRoot.visible = true;
      viewer?.setContactShadow(true);
      els.setBand(true);
      els.titleblock?.removeAttribute('hidden');
      viewer?.requestRender();
    },
  };
}
