import { createRegistry } from './core/registry.js';
import { createAssembly } from './core/assembly.js';
import { createViewer } from './core/viewer.js';
import { createPicker } from './core/picking.js';
import { parseHash, formatHash } from './core/router.js';
import { VARIANTS, VARIANT_LABELS, isVariant } from './core/variants.js';
import { buildVehicleAsync, ensureVariant } from './models/index.js';
import { contentOf, loadContent, isContentLoaded } from './data/content.js';
import { SYSTEMS, systemName } from './data/systems.js';
import { el, clear } from './ui/dom.js';
import { createCatalog } from './ui/catalog.js';
import { createSheet } from './ui/sheet.js';
import { createToolbar } from './ui/toolbar.js';

const MODE_LABELS = { arac: 'Araç', atolye: 'Motor Atölyesi', ariza: 'Arıza Laboratuvarı' };
const OUTER = new Set(['govde', 'ic']); // iç parça seçilince soluklaşan katmanlar

/** Uygulamayı başlatır. Tüm DOM erişimi buradan ve ui/ modüllerinden yapılır. */
export async function startApp() {
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const viewportEl = $('viewport');
  const catalogEl = $('katalog');
  const sheetEl = $('sheet');
  const noticeEl = $('notice');
  const loader = $('loader');

  const state = {
    mode: 'arac',
    variant: 'benzin',
    selected: null,
    hidden: new Set(),
    xray: false,
  };

  // ── Viewer (WebGL yoksa yedek moda düşer) ─────────────────────────
  let viewer = null;
  const forceNoGl = import.meta.env.DEV && new URLSearchParams(location.search).has('nogl');
  try {
    if (forceNoGl) throw new Error('webgl');
    viewer = createViewer($('scene'), {
      onContextLost: () => showNotice('3D görünüm grafik sürücüsü tarafından durduruldu. Sayfayı yenileyin; katalog ve açıklamalar çalışmaya devam ediyor.'),
    });
  } catch {
    showNotice('Tarayıcınız ya da cihazınız 3D görünümü (WebGL) desteklemiyor. Parça kataloğu ve açıklamaların tamamı kullanılabilir.');
    $('scene').hidden = true;
  }

  function showNotice(text) {
    noticeEl.textContent = text;
    noticeEl.hidden = false;
  }

  // ── Model & İçerik ───────────────────────────────────────────────
  const initialRoute = parseHash(location.hash, () => true);
  state.variant = initialRoute.variant;

  let contentFailed = false;
  let uiReady = false;
  function ensureContent() {
    if (isContentLoaded()) return Promise.resolve();
    contentFailed = false;
    return loadContent().then(
      () => {
        contentFailed = false;
        if (uiReady && state.mode === 'arac') refresh();
      },
      () => {
        contentFailed = true;
        if (uiReady && state.mode === 'arac') refresh();
      },
    );
  }
  ensureContent();

  const registry = createRegistry();
  const root = await buildVehicleAsync(
    registry,
    (k) => {
      loader.textContent = `Model hazırlanıyor… %${Math.round(k * 100)}`;
    },
    { variant: state.variant },
  );
  const assembly = createAssembly(registry);
  if (viewer) {
    viewer.addEdgesAsync(root); // araç hemen görünür, çizgiler boşta eklenir
    viewer.scene.add(root);
    // Gölgelendiricileri ilk çizimden önce arka planda derle (KHR_parallel_shader_compile varsa
    // ana iş parçacığını kilitlemez); destek yoksa ya da hata olursa ilk çizim derler.
    try {
      await viewer.renderer.compileAsync(viewer.scene, viewer.camera);
    } catch {
      /* ilk çizimde derlenir */
    }
    viewer.addAnimator((dt) => assembly.update(dt));
    if (new URLSearchParams(location.search).has('perf')) {
      import('./ui/perf-hud.js').then((m) => m.mountPerfHud(viewer, viewportEl));
    }
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    viewer.setTheme(dark.matches);
    dark.addEventListener('change', (e) => viewer.setTheme(e.matches));
    if ((navigator.hardwareConcurrency ?? 8) <= 4 && (window.devicePixelRatio ?? 1) > 2) viewer.lowerQuality();
  }
  loader.hidden = true;

  // ── Üst bant: modlar ve türler ────────────────────────────────────
  const modeButtons = Object.entries(MODE_LABELS).map(([id, label]) =>
    el('button', { type: 'button', dataset: { mode: id }, on: { click: () => setMode(id) } }, label),
  );
  clear($('modes')).append(...modeButtons);

  const variantButtons = VARIANTS.map((v) =>
    el('button', { type: 'button', role: 'radio', dataset: { variant: v }, on: { click: () => setVariant(v) } }, VARIANT_LABELS[v]),
  );
  clear($('variants')).append(el('span', { class: 'label', text: 'Güç aktarma' }), ...variantButtons);
  $('variants').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = VARIANTS.indexOf(state.variant);
    const next = VARIANTS[(i + (e.key === 'ArrowRight' ? 1 : VARIANTS.length - 1)) % VARIANTS.length];
    setVariant(next);
    variantButtons[VARIANTS.indexOf(next)].focus();
  });

  // ── Mobil sekmeler ───────────────────────────────────────────────
  const tabs = el(
    'div',
    { class: 'mobile-tabs', role: 'tablist' },
    el('button', { role: 'tab', dataset: { tab: 'parca' }, on: { click: () => setTab('parca') } }, 'Parça bilgisi'),
    el('button', { role: 'tab', dataset: { tab: 'katalog' }, on: { click: () => setTab('katalog') } }, 'Katalog'),
  );
  stage.append(tabs);
  const TAB_LABELS = {
    arac: ['Parça bilgisi', 'Katalog'],
    atolye: ['Çevrim ve parça', 'Parçalar'],
    ariza: ['Gösterge ve olaylar', 'Arızalar'],
  };
  function setTabLabels(mode) {
    const [a, b] = TAB_LABELS[mode];
    tabs.children[0].textContent = a;
    tabs.children[1].textContent = b;
  }
  function setTab(t) {
    stage.dataset.tab = t;
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === t));
  }
  setTab('katalog');

  // ── Bileşenler ───────────────────────────────────────────────────
  const tooltip = el('div', { class: 'tooltip', hidden: true });
  viewportEl.append(tooltip);
  const toast = el('div', { class: 'toast', role: 'status', hidden: true });
  document.body.append(toast);
  let toastTimer = 0;
  function say(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 2200);
  }

  // Her mod kendi kabında çizilir; araç bileşenlerinin kabı mod değişince yalnızca gizlenir.
  const catHost = el('div');
  const catModeHost = el('div', { hidden: true });
  const sheetHost = el('div');
  const sheetModeHost = el('div', { hidden: true });
  clear(catalogEl).append(catHost, catModeHost);
  clear(sheetEl).append(sheetHost, sheetModeHost);
  const status = el('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  document.body.append(status);

  const catalog = createCatalog(catHost, {
    onSelect: (info, opts) => select(info, { frame: !!opts?.fromCatalog }),
    onToggleSystem: (sys) => {
      if (state.hidden.has(sys)) state.hidden.delete(sys);
      else state.hidden.add(sys);
      assembly.setHiddenSystems(state.hidden);
      if (state.selected && state.hidden.has(contentOf(state.selected)?.system ?? registry.byInfo(state.selected)[0]?.system)) select(null);
      refresh();
    },
  });

  const sheet = createSheet(sheetHost, {
    onToggle: (info) => {
      assembly.toggleInfo(info);
      viewer?.requestRender();
      refresh();
    },
    onToggleGroup: (group) => {
      assembly.toggleGroup(group);
      viewer?.requestRender();
      refresh();
    },
    onFrame: (info) => viewer?.frameObject(registry.byInfo(info).map((p) => p.object)),
    onCopyLink: async (info) => {
      const url = location.origin + location.pathname + formatHash({ mode: 'arac', variant: state.variant, partId: info });
      try {
        await navigator.clipboard.writeText(url);
        say('Bağlantı kopyalandı');
      } catch {
        say('Bağlantı kopyalanamadı; adres çubuğundaki adresi kullanın');
      }
    },
  });

  const toolbar = createToolbar($('toolbar'), viewportEl, {
    onExplode: (v) => {
      assembly.setExplode(v);
      viewer?.requestRender();
      refresh();
    },
    onXray: (v) => {
      state.xray = v;
      applyHighlight();
    },
    onEdges: (v) => viewer?.setEdgesVisible(v),
    onView: (id) => viewer?.setView(id),
    onReset: () => {
      assembly.resetAll();
      toolbar.setExplode(0);
      viewer?.requestRender();
      refresh();
    },
  });
  if (!viewer) toolbar.setEnabled(false);

  // ── Seçim ────────────────────────────────────────────────────────
  let picker = null;
  if (viewer) {
    picker = createPicker(viewer, registry);
    picker.onPick((partId) => {
      if (state.mode !== 'arac') return;
      const info = partId ? registry.get(partId).info : null;
      select(info === state.selected ? null : info);
      if (info) {
        catalog.reveal(info);
        setTab('parca');
      }
    });
    picker.onHover((partId, pos) => {
      if (!partId || state.mode !== 'arac') {
        tooltip.hidden = true;
        viewer.renderer.domElement.style.cursor = '';
        return;
      }
      const info = registry.get(partId).info;
      const r = viewportEl.getBoundingClientRect();
      tooltip.textContent = contentOf(info)?.ad ?? info;
      tooltip.style.left = `${pos.x - r.left}px`;
      tooltip.style.top = `${pos.y - r.top}px`;
      tooltip.hidden = false;
      viewer.renderer.domElement.style.cursor = 'pointer';
    });
  }

  function availableInfos() {
    const seen = new Map();
    for (const p of registry.forVariant(state.variant)) {
      const e = seen.get(p.info);
      if (e) e.count++;
      else seen.set(p.info, { info: p.info, system: p.system, count: 1, group: p.group, variants: p.variants });
    }
    const order = new Map(SYSTEMS.map((s, i) => [s.id, i]));
    const list = [...seen.values()].sort((a, b) => order.get(a.system) - order.get(b.system));
    list.forEach((e, i) => {
      e.no = i + 1;
      const c = contentOf(e.info);
      e.ad = c?.ad ?? e.info;
      e.kisa = c?.kisa ?? '';
      e.detached = assembly.isInfoDetached(e.info);
    });
    return list;
  }

  function applyHighlight() {
    const tint = new Map();
    const ghost = new Set();
    let selSystem = null;
    if (state.selected) {
      for (const p of registry.byInfo(state.selected)) {
        tint.set(p.id, 'vurgu');
        selSystem = p.system;
      }
    }
    const ghostOuter = state.xray || (selSystem && !OUTER.has(selSystem));
    if (ghostOuter) {
      for (const p of registry.all()) if (OUTER.has(p.system) && !tint.has(p.id)) ghost.add(p.id);
    }
    assembly.setTint(tint);
    assembly.setGhost(ghost);
    viewer?.requestRender();
  }

  function select(info, { frame = false, updateHash = true } = {}) {
    const parts = info ? registry.byInfo(info).filter((p) => p.variants.includes(state.variant)) : [];
    state.selected = parts.length ? info : null;
    if (state.selected && !isContentLoaded() && contentFailed) ensureContent();
    applyHighlight();
    if (frame && parts.length && viewer) viewer.frameObject(parts.map((p) => p.object));
    if (updateHash) syncHash();
    refresh();
    if (state.selected) status.textContent = `Seçildi: ${contentOf(state.selected)?.ad ?? state.selected}`;
  }

  let committedVariant = state.variant;
  let variantToken = 0;
  let activeVariantLoad = Promise.resolve();
  async function setVariant(v, { updateHash = true } = {}) {
    if (!isVariant(v)) return;
    const token = ++variantToken;
    state.variant = v;
    for (const b of variantButtons) b.setAttribute('aria-checked', String(b.dataset.variant === v));
    if (updateHash) syncHash();

    const load = (async () => {
      try {
        const added = await ensureVariant(v, registry, root);
        if (viewer) for (const g of added) viewer.addEdges(g);
      } catch {
        if (token !== variantToken) return;
        state.variant = committedVariant;
        for (const b of variantButtons) b.setAttribute('aria-checked', String(b.dataset.variant === committedVariant));
        assembly.setVariant(state.variant);
        applyHighlight();
        modeApi?.setVariant?.(state.variant);
        if (updateHash) syncHash();
        refresh();
        say('Tür modülü yüklenemedi; bağlantınızı kontrol edip yeniden deneyin.');
        return;
      }
      if (token !== variantToken) {
        assembly.setVariant(state.variant);
        return;
      }
      committedVariant = v;
      assembly.setVariant(state.variant);
      if (state.selected && !registry.byInfo(state.selected).some((p) => p.variants.includes(v))) state.selected = null;
      applyHighlight();
      modeApi?.setVariant?.(v);
      if (updateHash) syncHash();
      refresh();
    })();
    activeVariantLoad = load;
    await load;
  }

  function refresh() {
    const entries = availableInfos();
    const sel = entries.find((e) => e.info === state.selected);
    if (state.mode === 'arac') {
      catalog.update({ entries, selected: state.selected, hidden: state.hidden });
      if (sel) {
        sheet.showPart({
          ...sel,
          content: contentOf(sel.info),
          systemName: systemName(sel.system),
          detached: assembly.isInfoDetached(sel.info),
          loading: !isContentLoaded() && !contentFailed,
          loadError: contentFailed,
        });
      } else sheet.showIntro(state.variant);
    }
    toolbar.status({ variant: state.variant, selectedName: sel?.ad, detachedCount: entries.filter((e) => e.detached).length });
  }

  function syncHash() {
    const h = formatHash({ mode: state.mode, variant: state.variant, partId: state.mode === 'arac' ? state.selected : null });
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  // ── Modlar (atölye ve laboratuvar tembel yüklenir) ────────────────
  let modeApi = null;
  let modeToken = 0;
  async function setMode(mode, { updateHash = true } = {}) {
    if (!MODE_LABELS[mode]) mode = 'arac';
    for (const b of modeButtons) {
      if (b.dataset.mode === mode) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    if (mode === state.mode && (mode === 'arac' || modeApi)) return;
    const token = ++modeToken;
    modeApi?.dispose();
    modeApi = null;
    state.mode = mode;
    tooltip.hidden = true;
    picker?.setEnabled(mode === 'arac');
    setTabLabels(mode);
    clear(catModeHost);
    clear(sheetModeHost);
    const isCar = mode === 'arac';
    catHost.hidden = !isCar;
    sheetHost.hidden = !isCar;
    catModeHost.hidden = isCar;
    sheetModeHost.hidden = isCar;
    if (updateHash) syncHash();
    if (isCar) {
      root.visible = true;
      setBand(true);
      viewportEl.querySelector('.titleblock')?.removeAttribute('hidden');
      select(state.selected, { updateHash: false });
      viewer?.setView('izometrik');
      return;
    }
    // Atölye ve laboratuvar kendi görünümünü kurar; araçtaki söküm/parçalama/gizleme sıfırlanır.
    assembly.resetAll();
    toolbar.setExplode(0);
    state.hidden.clear();
    assembly.setHiddenSystems(state.hidden);
    loader.hidden = false;
    loader.textContent = 'Bölüm yükleniyor…';
    let mod;
    try {
      mod = mode === 'atolye' ? await import('./workshop/workshop.js') : await import('./faults/lab.js');
      let loadWait;
      while (loadWait !== activeVariantLoad) {
        loadWait = activeVariantLoad;
        await loadWait;
      }
    } catch {
      if (token !== modeToken) return;
      loader.hidden = true;
      say('Bölüm yüklenemedi; bağlantınızı kontrol edip yeniden deneyin.');
      setMode('arac');
      return;
    }
    if (token !== modeToken) return;
    loader.hidden = true;
    modeApi = mod.mount({
      viewer,
      registry,
      assembly,
      vehicleRoot: root,
      variant: state.variant,
      els: {
        catalog: catModeHost,
        sheet: sheetModeHost,
        setBand,
        viewport: viewportEl,
        titleblock: viewportEl.querySelector('.titleblock'),
      },
      say,
    });
  }

  /** Alt araç bandını gösterir/gizler; gizliyken sahne o alanı da kullanır. */
  function setBand(on) {
    $('toolbar').hidden = !on;
    viewportEl.classList.toggle('no-band', !on);
    viewer?.requestRender();
  }

  // ── Adres çubuğu ─────────────────────────────────────────────────
  let hashToken = 0;
  async function applyHash() {
    const token = ++hashToken;
    const prelim = parseHash(location.hash, () => true);
    await setVariant(prelim.variant, { updateHash: false });
    if (token !== hashToken) return;
    const r = parseHash(location.hash, (id) => registry.infoKeys().has(id));
    if (r.mode === 'arac') select(r.partId, { frame: !!r.partId, updateHash: false });
    await setMode(r.mode, { updateHash: false });
    if (token !== hashToken) return;
    syncHash();
  }
  window.addEventListener('hashchange', applyHash);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.mode === 'arac' && state.selected && !e.target.closest?.('input')) select(null);
    if (e.key === '/' && !e.target.closest?.('input,textarea')) {
      e.preventDefault();
      catalog.focusSearch();
    }
  });

  uiReady = true;
  assembly.setVariant(state.variant);
  modeButtons[0].setAttribute('aria-current', 'page');
  await applyHash();
  viewer?.requestRender();

  return { registry, assembly, viewer, state };
}
