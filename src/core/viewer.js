/**
 * 3D görüntüleyici. Sahne yalnızca bir şey değiştiğinde çizilir (isteğe bağlı çizim):
 * kamera hareketi, animasyon ya da requestRender çağrısı olmadıkça rAF döngüsü durur.
 */
import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  DirectionalLight,
  PMREMGenerator,
  Box3,
  Vector3,
  EdgesGeometry,
  LineSegments,
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  Mesh,
  PlaneGeometry,
  MeshBasicMaterial,
  ShadowMaterial,
  PCFShadowMap,
  CanvasTexture,
  SRGBColorSpace,
  NeutralToneMapping,
  Color,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createStudio } from './studio.js';
import { EDGE, EDGE_GHOST, edgeState } from './materials.js';

const VIEWS = {
  izometrik: { dir: [1, 0.55, 1.05], target: [0, 0.55, 0] },
  on: { dir: [1, 0.12, 0], target: [0, 0.6, 0] },
  yan: { dir: [0, 0.08, 1], target: [0, 0.6, 0] },
  ust: { dir: [0.0001, 1, 0], target: [0, 0.5, 0] },
  arka: { dir: [-1, 0.3, 0.55], target: [0, 0.55, 0] },
};

function contactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.62)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0.4)');
  grd.addColorStop(0.75, 'rgba(0,0,0,0.13)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Merkezden dışa doğru saydamlaşan zemin ızgarası (0,25 m; metre çizgileri koyu). */
function fadingGrid(half = 7, step = 0.25) {
  const pos = [];
  const col = [];
  const n = Math.round(half / step);
  const fade = (x, z) => Math.max(0, 1 - Math.hypot(x, z) / half) ** 1.4;
  const seg = (x0, z0, x1, z1, a) => {
    pos.push(x0, 0, z0, x1, 0, z1);
    col.push(1, 1, 1, a * fade(x0, z0), 1, 1, 1, a * fade(x1, z1));
  };
  for (let i = -n; i <= n; i++) {
    const a = i % 4 === 0 ? 1 : 0.45;
    for (let j = -n; j < n; j += 2) {
      seg(i * step, j * step, i * step, (j + 2) * step, a);
      seg(j * step, i * step, (j + 2) * step, i * step, a);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  return new LineSegments(g, new LineBasicMaterial({ color: 0xa9a496, vertexColors: true, transparent: true, depthWrite: false }));
}

export function createViewer(canvas, { onContextLost } = {}) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    throw new Error('webgl');
  }
  if (!renderer.getContext()) throw new Error('webgl');

  let maxDpr = 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const studio = createStudio();
  const envTex = pmrem.fromScene(studio.scene, 0.012).texture;
  studio.dispose();
  scene.environment = envTex;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();

  const key = new DirectionalLight(0xfff6ea, 2.1);
  key.position.set(3.2, 7.5, 4.2);
  scene.add(key);
  const rim = new DirectionalLight(0xdfe8ff, 0.7);
  rim.position.set(-5, 3, -4);
  scene.add(rim);

  // Gölge haritası yalnızca sahne değişince yenilenir (parça hareketi, görünürlük, ton); kamera
  // dönerken yalnızca okunur, bu yüzden tümleşik GPU'da döndürme ucuz kalır.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.autoUpdate = false;
  // Hareket sürerken en çok SHADOW_MS'de bir yenilenir; hareket bitince son hâliyle bir kez daha.
  const SHADOW_MS = 120;
  let shadowDirty = true;
  let shadowAt = -Infinity;
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.2, bottom: -3.2, near: 2, far: 16 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 2.5;

  const grid = fadingGrid();
  scene.add(grid);
  const contact = new Mesh(
    new PlaneGeometry(5.3, 2.5),
    new MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.002;
  const cast = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ opacity: 0.26, depthWrite: false }));
  cast.rotation.x = -Math.PI / 2;
  cast.position.y = 0.001;
  cast.receiveShadow = true;
  scene.add(cast, contact);

  const camera = new PerspectiveCamera(30, 1, 0.05, 60);
  const controls = new OrbitControls(camera, canvas);
  // Ataletli yavaşlama kapalı: OrbitControls her fare hareketinde update() çağırıyor; yavaşlama açıkken
  // yüksek örnekleme hızlı farelerde (500–1000 Hz) kare başına değişen sayıda azaltma uygulanıyor ve
  // döndürme 300 fps'te bile takılarak ilerliyordu. Kapalıyken dönüş fareyi birebir izler.
  controls.enableDamping = false;
  controls.minDistance = 0.6;
  controls.maxDistance = 16;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.screenSpacePanning = true;

  const animators = new Set();
  let raf = 0;
  let last = 0;
  let frames = 0;
  let camTween = null;
  const PROBE_FRAMES = 24;
  const probe = { n: 0, sum: 0 };

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setSize(w, h, false);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
    last = now;
    let keep = false;
    if (camTween) keep = stepCamera(dt) || keep;
    if (controls.update(dt)) keep = true;
    for (const fn of animators) {
      if (fn(dt)) keep = shadowDirty = true;
    }
    if (shadowDirty && now - shadowAt >= SHADOW_MS) {
      key.shadow.needsUpdate = true;
      shadowDirty = false;
      shadowAt = now;
    }
    renderer.render(scene, camera);
    frames++;
    // Uyarlanır kalite: sürekli çizilen karelerde ortalama ~28 fps altına inerse piksel oranı bir kademe
    // düşer (eşik 36 ms: tarayıcının pil tasarrufu için 30 fps'e kısması kaliteyi boşuna düşürmesin).
    if (last && dt < 0.1) {
      probe.sum += dt;
      if (++probe.n === PROBE_FRAMES) {
        if (probe.sum / PROBE_FRAMES > 0.036) lowerQuality();
        probe.n = 0;
        probe.sum = 0;
      }
    }
    if (keep || shadowDirty) raf = requestAnimationFrame(frame);
    else last = 0;
  }

  /** Yalnızca kamera değişti: gölge haritası geçerli kalır. */
  function redraw() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  /** Sahne değişti: gölgeler de yenilenir. */
  function requestRender() {
    shadowDirty = true;
    redraw();
  }

  function stepCamera(dt) {
    const t = camTween;
    t.k = Math.min(1, t.k + dt / t.dur);
    const e = 1 - Math.pow(1 - t.k, 3);
    controls.target.lerpVectors(t.fromT, t.toT, e);
    camera.position.lerpVectors(t.fromP, t.toP, e);
    if (t.k >= 1) camTween = null;
    return true;
  }

  function flyTo(position, target, dur = 0.7, immediate = false) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || immediate) {
      camTween = null;
      camera.position.copy(position);
      controls.target.copy(target);
      redraw();
      return;
    }
    camTween = {
      fromP: camera.position.clone(),
      toP: position.clone(),
      fromT: controls.target.clone(),
      toT: target.clone(),
      k: 0,
      dur,
    };
    redraw();
  }

  /** Araç boyundaki temas gölgesi; Atölye'de tek motor gösterilirken kapatılır. */
  function setContactShadow(on) {
    contact.visible = Boolean(on);
    redraw();
  }

  function setView(name, distance = 9.2, immediate = false) {
    const v = VIEWS[name] ?? VIEWS.izometrik;
    const dir = new Vector3(...v.dir).normalize();
    const target = new Vector3(...v.target);
    flyTo(target.clone().addScaledVector(dir, distance), target, 0.7, immediate);
  }

  const box = new Box3();
  const size = new Vector3();
  const center = new Vector3();
  const tmpBox = new Box3();
  function frameObject(objs, { keepDirection = true } = {}) {
    box.makeEmpty();
    for (const o of [objs].flat()) {
      if (!o.visible) continue;
      tmpBox.setFromObject(o);
      box.union(tmpBox);
    }
    if (box.isEmpty()) return;
    box.getSize(size);
    box.getCenter(center);
    const radius = Math.max(size.length() / 2, 0.15);
    const dist = Math.min(Math.max(radius / Math.sin((camera.fov * Math.PI) / 360) * 1.15, 0.9), 12);
    const dir = keepDirection
      ? camera.position.clone().sub(controls.target).normalize()
      : new Vector3(1, 0.6, 1).normalize();
    flyTo(center.clone().addScaledVector(dir, dist), center.clone());
  }

  /**
   * Bir kökün altındaki her mesh'e teknik resim kenar çizgisi ekler.
   * Aynı geometriyi paylaşan mesh'ler (ör. dört lastik) aynı kenar geometrisini paylaşır.
   */
  const edgeCache = new WeakMap();
  // 46°: 8 segmentli boru/silindirlerin her yüzey kenarı çizilmesin (32°'de 98,6 bin → 46°'de 68,5 bin parça).
  // Çok yoğun ayrıntılı geometride yalnızca keskin kenarlar kalır; tümleşik GPU'da çizgi maliyeti sınırlanır.
  const EDGE_DENSE = 2500;
  function addEdges(root, thresholdDeg = 46) {
    root.traverse((o) => {
      if (!o.isMesh || o.userData.noEdges || o.children.some((c) => c.userData.edge)) return;
      let eg = edgeCache.get(o.geometry);
      if (!eg) {
        eg = new EdgesGeometry(o.geometry, thresholdDeg);
        if (eg.getAttribute('position').count / 2 > EDGE_DENSE) {
          eg.dispose();
          eg = new EdgesGeometry(o.geometry, 75);
        }
        edgeCache.set(o.geometry, eg);
      }
      const ghosted = Boolean(o.userData.ghosted);
      const l = new LineSegments(eg, ghosted ? EDGE_GHOST : EDGE);
      l.userData.edge = true;
      l.visible = ghosted || edgeState.on;
      l.raycast = () => {};
      o.add(l);
    });
  }

  /**
   * Kenar çizgilerini küçük gruplar halinde, tarayıcı boştayken ekler; ana iş parçacığı uzun süre
   * kilitlenmez (Lighthouse: tek seferde ekleme açılışta ~2 sn engelleme yaratıyordu).
   */
  function addEdgesAsync(root, { batch = 24 } = {}) {
    const meshes = [];
    root.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    const idle = (cb) => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 120 }) : setTimeout(cb, 0));
    return new Promise((resolve) => {
      let i = 0;
      const step = () => {
        const end = Math.min(i + batch, meshes.length);
        for (; i < end; i++) addEdges(meshes[i]);
        requestRender();
        if (i < meshes.length) idle(step);
        else resolve();
      };
      idle(step);
    });
  }

  function setEdgesVisible(on) {
    edgeState.on = Boolean(on);
    scene.traverse((o) => {
      if (o.userData.edge) o.visible = edgeState.on || o.material === EDGE_GHOST;
    });
    redraw();
  }

  function setTheme(dark) {
    const ink = new Color(dark ? 0xe7e4dc : 0x1d1f22);
    EDGE.color.copy(ink);
    EDGE_GHOST.color.copy(ink);
    EDGE.opacity = dark ? 0.35 : 0.55;
    grid.material.color.set(dark ? 0x4a4e54 : 0xa9a496);
    cast.material.opacity = dark ? 0.5 : 0.26;
    requestRender();
  }

  /** Düşük güçlü cihazda piksel oranını kademeli düşürür: 2 → 1.5 → 1.25 → 1 → 0.85. */
  const DPR_STEPS = [2, 1.5, 1.25, 1, 0.85];
  function lowerQuality() {
    const current = renderer.getPixelRatio();
    const next = DPR_STEPS.find((s) => s < current - 0.01);
    if (next === undefined) return;
    maxDpr = next;
    renderer.setPixelRatio(next);
    resize();
    requestRender();
  }

  const ro = new ResizeObserver(() => {
    resize();
    requestRender();
  });
  ro.observe(canvas);
  controls.addEventListener('change', redraw);

  const lost = (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    onContextLost?.();
  };
  canvas.addEventListener('webglcontextlost', lost);

  resize();
  setView('izometrik', 9.2, true);

  return {
    scene,
    camera,
    controls,
    renderer,
    setContactShadow,
    requestRender,
    addAnimator(fn) {
      animators.add(fn);
      requestRender();
      return () => animators.delete(fn);
    },
    frameObject,
    setView,
    addEdges,
    addEdgesAsync,
    setEdgesVisible,
    setTheme,
    lowerQuality,
    info: () => ({ frames, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      controls.dispose();
      envTex.dispose();
      renderer.dispose();
    },
  };
}
