/**
 * Motor Atölyesi: sehpadaki sıra 4 silindirli motor (benzin, dizel, LPG).
 *
 * Motorun kendi çerçevesi: orijin krank ekseninin ortası, krank ekseni X boyunca, silindirler dik (+Y),
 * 1. silindir −X'te (triger tarafı). Görünüm kesitlidir: blok ve kapak +Z yönünde açıktır, böylece
 * piston, biyel ve supaplar görünür. Emme tarafı arkada (−Z), egzoz tarafı önde (+Z).
 *
 * Ölçüler: çap 79 mm, strok 80 mm, biyel 140 mm, silindir aralığı 88 mm.
 * Hareketli parçalar, parça grubunun kökü yerinde kalacak biçimde, çocuk nesneleri oynatılarak
 * canlandırılır; böylece söküm/patlatma (kök konumu) animasyondan bağımsız çalışır.
 */
import { Euler, ExtrudeGeometry, Group, MeshStandardMaterial, Quaternion, Shape, Vector3 } from 'three';
import { createRegistry } from '../core/registry.js';
import { createContext } from '../models/context.js';
import {
  CRANK_OFFSETS,
  pistonHeight,
  valveLift,
  valvePeakAngle,
  crankPinAngle,
  sparkActive,
  injectionActive,
  combustionActive,
} from './cycle.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// ── Temel ölçüler (metre) ───────────────────────────────────────────
const BORE = 0.079;
const R = 0.04; // krank yarıçapı (strok / 2)
const L = 0.14; // biyel boyu
const PITCH = 0.088;
const CX = [-1.5, -0.5, 0.5, 1.5].map((k) => k * PITCH); // silindir eksenleri (X)
const XM = [-2, -1, 0, 1, 2].map((k) => k * PITCH); // ana yatak konumları
const DECK = 0.2; // blok üst yüzü
const HEAD_FACE = 0.2035; // kapak alt yüzü (yanma odası tavanı)
const CROWN = 0.018; // piston pimi → tepe yüksekliği
const PIN_TDC = R + L; // piston pimi ÜÖN yüksekliği
const BORE_R = BORE / 2;
const CAM_Y = 0.2962;
const CAM_Z = 0.038; // eksantrik mili ekseni z (emme −, egzoz +)
const VALVE_Z = 0.026;
const VALVE_DX = 0.0155;
const VALVE_TILT = 8.4 * DEG;
const LIFT = 0.008; // azami supap kalkışı
const SPRING_FREE = 0.0445;

// ── Etki malzemeleri (yalnızca bu modele ait, paylaşılır) ───────────
const fx = (color, emissive, opacity) => {
  const m = new MeshStandardMaterial({ color, emissive, emissiveIntensity: 1.4, roughness: 0.4, metalness: 0, transparent: true, opacity, depthWrite: false });
  return m;
};
const FX = {
  kivilcim: fx(0xfff4c2, 0xffe27a, 0.95),
  alev: fx(0xff8a2b, 0xff5a10, 0.6),
  sprey: fx(0xd9ecff, 0x4a7fb5, 0.55),
};
FX.kivilcim.name = 'fx-kivilcim';
FX.alev.name = 'fx-alev';
FX.sprey.name = 'fx-sprey';

// ── Geometri yardımcıları ───────────────────────────────────────────
const circ = (r, cy = 0, cz = 0, n = 24) => {
  const a = [];
  for (let i = 0; i < n; i++) a.push([cy + Math.cos((i / n) * TAU) * r, cz + Math.sin((i / n) * TAU) * r]);
  return a;
};

/** Dışbükey zarf (monoton zincir). Noktalar [a, b]. */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const q of p) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  lo.pop();
  up.pop();
  return lo.concat(up);
}

/**
 * (y, z) düzlemindeki çokgeni X boyunca kalınlık kadar uzatır (X merkezi = x).
 * (y, z) → şekil düzlemi (−z, y); Y etrafında 90° döndürülünce kalınlık X'e gelir.
 */
function ext(S, pts, thick, x = 0, holes = [], bevel = 0.0004) {
  const m = ([y, z]) => [-z, y];
  const g = S.extrudeProfile(pts.map(m), thick, { bevel, holes: holes.map((h) => h.map(m)), curveSegments: 8 });
  g.rotateY(Math.PI / 2);
  g.translate(x, 0, 0);
  return g;
}

/** X eksenli silindir. */
function xcyl(S, r, x0, x1, y = 0, z = 0, seg = 20) {
  const g = S.cyl(r, r, x1 - x0, seg);
  g.rotateZ(-Math.PI / 2);
  g.translate((x0 + x1) / 2, y, z);
  return g;
}

/** Z ekseni boyunca uzanan şekli (dişli, disk) X eksenine çevirir. */
const zToX = (g) => g.rotateY(Math.PI / 2);

const mod = (a, n) => ((a % n) + n) % n;

// ── Parçaları kuran ana işlev ───────────────────────────────────────
export function buildEngine({ variant = 'benzin' } = {}) {
  if (!['benzin', 'dizel', 'lpg'].includes(variant)) throw new Error(`buildEngine: geçersiz tür "${variant}"`);
  const diesel = variant === 'dizel';
  const petrol = !diesel;
  const registry = createRegistry();
  const root = new Group();
  root.name = 'motor-atolyesi';
  const ctx = createContext(registry, root);
  const { M, S, V } = ctx;
  const ICE = V.ICE;
  const PET = V.PETROL;

  const rel = (g, at) => g.translate(-at[0], -at[1], -at[2]);
  const mk = (g, mat, at, opts) => ctx.mesh(rel(g, at), mat, opts);
  const noPick = (m) => {
    m.userData.noEdges = true;
    m.raycast = () => {};
    return m;
  };
  const add = (def) => ctx.part(def);

  // ════════ 1. Motor bloğu (kesitli) ════════
  {
    const at = [0, 0.065, 0];
    const parts = [];
    // yarım silindir gömlekleri (arka yarı): kesit, pistonların görünmesini sağlar
    for (const cx of CX) {
      const sh = new Shape();
      sh.moveTo(0.0535, 0);
      sh.absarc(0, 0, 0.0535, 0, Math.PI, false);
      sh.lineTo(-BORE_R, 0);
      sh.absarc(0, 0, BORE_R, Math.PI, 0, true);
      sh.closePath();
      const g = new ExtrudeGeometry(sh, { depth: DECK - 0.04, bevelEnabled: false, curveSegments: 24 });
      g.rotateX(-Math.PI / 2); // uzatma → +Y, şeklin +y yarısı → −Z
      g.translate(cx, 0.04, 0);
      parts.push(g);
    }
    // arka duvar
    parts.push(S.xf(S.box(0.37, DECK - 0.04, 0.01), { p: [0, (DECK + 0.04) / 2, -0.07] }));
    // ana yatak bölmeleri (arka tarafta) ve yarım yatak yuvaları
    for (const xm of XM) {
      const w = xm === -0.176 || xm === 0.176 ? 0.012 : 0.01;
      parts.push(S.xf(S.box(w, DECK + 0.07, 0.045), { p: [xm, (DECK - 0.07) / 2, -0.0525] }));
      // alt yarım yatak yuvası (y < 0): (y,z) düzleminde yarım halka
      const ring = [];
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI / 2 + (i / 12) * Math.PI; // y: +,  → −  (z<0 yarısı)
        ring.push([Math.cos(a) * 0.043, Math.sin(a) * 0.043]);
      }
      for (let i = 12; i >= 0; i--) {
        const a = Math.PI / 2 + (i / 12) * Math.PI;
        ring.push([Math.cos(a) * 0.0275, Math.sin(a) * 0.0275]);
      }
      parts.push(ext(S, ring, w + 0.002, xm, [], 0.0004));
    }
    // üst yüzeydeki kapak cıvata bölgesi: ince conta şeridi
    parts.push(S.xf(S.box(0.37, 0.003, 0.012), { p: [0, DECK - 0.0015, -0.062] }));
    add({
      id: 'motor-blogu',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [mk(S.merge(parts), M.dokum, at)],
      detach: [0, 0, -0.5],
      explode: [0, 0, 0],
      group: 'blok-takimi',
    });
  }

  // ════════ 2. Silindir kapağı (kesitli) ════════
  {
    const at = [0, 0.255, 0];
    const parts = [];
    const railY = HEAD_FACE + 0.006;
    // ön ve arka ray (taban)
    parts.push(S.xf(S.box(0.37, 0.012, 0.048), { p: [0, railY, 0.064] }));
    parts.push(S.xf(S.box(0.37, 0.012, 0.012), { p: [0, railY, -0.082] }));
    // arka duvar (emme tarafı)
    parts.push(S.xf(S.box(0.37, 0.11, 0.01), { p: [0, HEAD_FACE + 0.055, -0.083] }));
    // eksantrik yatak köprüleri ve uç plakaları
    for (const xm of XM) {
      parts.push(S.xf(S.box(0.011, 0.105, 0.17), { p: [xm, HEAD_FACE + 0.0525, 0] }));
    }
    // egzoz kanal ayakları (ön rayın üstünde)
    for (const cx of CX) parts.push(S.xf(S.box(0.036, 0.05, 0.014), { p: [cx, HEAD_FACE + 0.031, 0.081] }));
    // kapak cıvataları (altıgen başlı)
    for (const xm of XM) {
      for (const z of [0.07, -0.082]) {
        parts.push(S.xf(S.cyl(0.0065, 0.0065, 0.007, 6), { p: [xm, HEAD_FACE + 0.0195, z] }));
      }
    }
    // eksantrik yatağı kapakları (milin üstündeki yarım silindirler)
    for (const xm of XM) {
      for (const z of [-CAM_Z, CAM_Z]) parts.push(xcyl(S, 0.0135, xm - 0.0075, xm + 0.0075, CAM_Y, z, 16));
    }
    add({
      id: 'silindir-kapagi',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [mk(S.merge(parts), M.aluminyum, at)],
      detach: [0, 0.55, 0],
      explode: [0, 0.2, 0],
      group: 'kapak-takimi',
    });
  }

  // ════════ 3. Kulbutör kapağı ════════
  {
    const at = [0, 0.33, 0];
    const parts = [];
    parts.push(S.roundedBox(0.4, 0.008, 0.185, 0.004, 2).translate(0, 0.326, 0));
    parts.push(S.xf(S.box(0.4, 0.016, 0.006), { p: [0, 0.318, -0.0895] })); // arka etek
    parts.push(S.xf(S.box(0.006, 0.016, 0.185), { p: [-0.197, 0.318, 0] })); // uç etekler
    parts.push(S.xf(S.box(0.006, 0.016, 0.185), { p: [0.197, 0.318, 0] }));
    for (const cx of CX) parts.push(S.xf(S.cyl(0.0125, 0.0125, 0.012, 16), { p: [cx, 0.332, 0] })); // buji kuyusu
    for (const k of [-0.05, 0.05]) parts.push(S.xf(S.box(0.38, 0.004, 0.006), { p: [0, 0.332, k * 2] })); // nervür
    parts.push(S.xf(S.cyl(0.016, 0.016, 0.014, 20), { p: [0.15, 0.334, -0.05] })); // yağ doldurma kapağı
    add({
      id: 'kulbutor-kapagi',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [mk(S.merge(parts), M.plastik, at)],
      detach: [0, 0.9, 0],
      explode: [0, 0.4, 0],
      group: 'kapak-takimi',
    });
  }

  // ════════ 4. Karter + yağ ════════
  {
    const at = [0, -0.105, 0];
    const parts = [];
    parts.push(S.xf(S.box(0.37, 0.008, 0.17), { p: [0, -0.136, 0] })); // taban
    parts.push(S.xf(S.box(0.37, 0.07, 0.008), { p: [0, -0.103, -0.081] })); // arka duvar
    parts.push(S.xf(S.box(0.37, 0.036, 0.008), { p: [0, -0.121, 0.081] })); // ön duvar (alçak)
    parts.push(S.xf(S.box(0.008, 0.07, 0.17), { p: [-0.181, -0.103, 0] }));
    parts.push(S.xf(S.box(0.008, 0.07, 0.17), { p: [0.181, -0.103, 0] }));
    parts.push(S.xf(S.cyl(0.009, 0.009, 0.012, 6), { p: [0.1, -0.144, 0] })); // boşaltma tapası
    // flanş: dört ince şerit (ortası açık)
    parts.push(S.xf(S.box(0.4, 0.007, 0.016), { p: [0, -0.0715, 0.092] }));
    parts.push(S.xf(S.box(0.4, 0.007, 0.016), { p: [0, -0.0715, -0.092] }));
    parts.push(S.xf(S.box(0.016, 0.007, 0.2), { p: [-0.192, -0.0715, 0] }));
    parts.push(S.xf(S.box(0.016, 0.007, 0.2), { p: [0.192, -0.0715, 0] }));
    const yag = S.xf(S.box(0.35, 0.02, 0.15), { p: [0, -0.124, 0] });
    add({
      id: 'karter',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [mk(S.merge(parts), M.aluminyum, at), mk(yag, M.yag, at)],
      detach: [0, -0.5, 0],
      explode: [0, -0.22, 0],
      group: 'blok-takimi',
    });
  }

  // ════════ 5. Krank mili ════════
  const crankMesh = (() => {
    const at = [0, 0, 0];
    const parts = [];
    // ana muylular
    XM.forEach((xm, i) => {
      const x0 = xm - (i === 0 ? 0.014 : 0.0195);
      const x1 = xm + (i === XM.length - 1 ? 0.014 : 0.0195);
      parts.push(xcyl(S, 0.025, x0, x1, 0, 0, 24));
    });
    parts.push(xcyl(S, 0.0165, -0.235, -0.19, 0, 0, 18)); // ön burun
    parts.push(xcyl(S, 0.032, 0.19, 0.2, 0, 0, 24)); // volan flanşı
    parts.push(xcyl(S, 0.02, 0.2, 0.212, 0, 0, 18));
    CX.forEach((cx, i) => {
      const rho = CRANK_OFFSETS[i] * DEG;
      const py = R * Math.cos(rho);
      const pz = R * Math.sin(rho);
      parts.push(xcyl(S, 0.0225, cx - 0.0135, cx + 0.0135, py, pz, 24)); // biyel muylusu
      const web = hull([...circ(0.034, 0, 0, 24), ...circ(0.026, py, pz, 18)]);
      const cwPts = [[0, 0]];
      for (let k = 0; k <= 12; k++) {
        const a = rho + Math.PI - 0.95 + (k / 12) * 1.9;
        cwPts.push([Math.cos(a) * 0.062, Math.sin(a) * 0.062]);
      }
      const cw = hull(cwPts);
      for (const side of [-1, 1]) {
        const x = cx + side * 0.019;
        parts.push(ext(S, web, 0.011, x, [], 0.0005));
        parts.push(ext(S, cw, 0.011, x, [], 0.0005));
      }
    });
    const m = mk(S.merge(parts), M.celik, at);
    add({
      id: 'krank-mili',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [m],
      detach: [0, -0.5, 0],
      explode: [0, -0.12, 0],
      group: 'krank-takimi',
    });
    return m;
  })();

  // ════════ 6. Biyel ve piston ════════
  const rodG = [];
  const pistonG = [];
  const flameM = [];
  const PIN_AT_Y = 0.15;
  for (let c = 1; c <= 4; c++) {
    const cx = CX[c - 1];
    // biyel: (y, z) düzleminde profil; büyük uç orijinde, küçük uç y = L
    {
      const at = [cx, 0, 0];
      const big = circ(0.033, 0, 0, 28);
      const bigHole = circ(0.0235, 0, 0, 24);
      const small = circ(0.0155, L, 0, 20);
      const smallHole = circ(0.0093, L, 0, 16);
      const beam = [
        [0.03, -0.014],
        [L - 0.012, -0.0085],
        [L - 0.012, 0.0085],
        [0.03, 0.014],
      ];
      const g = S.merge([
        ext(S, big, 0.02, 0, [bigHole], 0.0004),
        ext(S, small, 0.02, 0, [smallHole], 0.0004),
        ext(S, beam, 0.012, 0, [], 0.0003),
      ]);
      // kep civataları
      const bolts = S.merge([
        xcyl(S, 0.0035, -0.009, 0.009, -0.02, -0.036, 8),
        xcyl(S, 0.0035, -0.009, 0.009, 0.02, -0.036, 8),
      ]);
      const holder = new Group();
      const body = ctx.mesh(S.merge([g, bolts]), M.celik);
      holder.add(body);
      rodG.push(holder);
      add({
        id: `biyel-${c}`,
        info: 'biyel',
        system: 'motor',
        variants: ICE,
        at,
        meshes: [holder],
        detach: [0, -0.35, 0],
        explode: [0, -0.06, 0.05 * (c % 2 ? 1 : -1)],
        group: 'krank-takimi',
      });
    }
    // piston
    {
      const at = [cx, PIN_AT_Y, 0];
      const prof = [];
      // alttan üste, dıştan: eteğin altından tepe yüzeyine
      prof.push([0, -0.014], [0.0345, -0.014], [0.0345, -0.034], [0.0392, -0.034]);
      prof.push([0.0392, -0.0045], [0.0366, -0.0045], [0.0366, -0.0005], [0.0392, -0.0005]);
      prof.push([0.0392, 0.0015], [0.0366, 0.0015], [0.0366, 0.0055], [0.0392, 0.0055]);
      prof.push([0.0392, 0.0085], [0.0366, 0.0085], [0.0366, 0.0125], [0.0392, 0.0125]);
      prof.push([0.0392, CROWN]);
      if (diesel) {
        prof.push([0.0345, CROWN], [0.0345, CROWN - 0.003], [0.0235, CROWN - 0.009], [0.012, CROWN - 0.009], [0.0035, CROWN - 0.003], [0, CROWN - 0.0035]);
      } else {
        prof.push([0.0335, CROWN], [0.0335, CROWN - 0.0012], [0, CROWN - 0.0012]);
      }
      const body = S.merge([S.lathe(prof, 36), xcyl(S, 0.009, -0.033, 0.033, 0, 0, 14)]);
      const rings = S.merge(
        [0.0105, 0.0035, -0.0025].map((y, k) =>
          S.xf(S.torus(0.0382, k === 2 ? 0.0021 : 0.0019, 6, 36), { p: [0, y, 0], r: [Math.PI / 2, 0, 0] }),
        ),
      );
      const mover = new Group();
      const bm = ctx.mesh(body, M.aluminyum);
      bm.name = 'piston-govde';
      const rm = ctx.mesh(rings, M.celikKoyu);
      const flame = noPick(ctx.mesh(S.cyl(0.0345, 0.0345, 1, 20), FX.alev));
      flame.visible = false;
      mover.add(bm, rm, flame);
      pistonG.push(mover);
      flameM.push(flame);
      add({
        id: `piston-${c}`,
        info: 'piston',
        system: 'motor',
        variants: ICE,
        at,
        meshes: [mover],
        detach: [0, 0.6, 0],
        explode: [0, 0.14, 0.05 * (c % 2 ? -1 : 1)],
        group: 'krank-takimi',
      });
    }
  }

  // ════════ 7. Eksantrik milleri ════════
  const camMesh = {};
  const camDefs = [
    { kind: 'emme', id: 'emme-eksantrigi', z: -CAM_Z },
    { kind: 'egzoz', id: 'egzoz-eksantrigi', z: CAM_Z },
  ];
  const CAM_BASE = 0.011;
  for (const { kind, id, z } of camDefs) {
    const at = [0, CAM_Y, z];
    const parts = [xcyl(S, 0.0075, -0.222, 0.19, 0, 0, 14)];
    for (const xm of XM) parts.push(xcyl(S, 0.0105, xm - 0.0055, xm + 0.0055, 0, 0, 16)); // yatak muylusu
    for (let c = 1; c <= 4; c++) {
      const cx = CX[c - 1];
      const peak = valvePeakAngle(c, kind); // krank derecesi
      const lam = (180 - peak / 2) * DEG; // lobun yerel açısı (+Y'den +Z'ye)
      const pts = [];
      const N = 72;
      for (let i = 0; i < N; i++) {
        const mu = (i / N) * 360 - 180; // lob burnundan uzaklık (eksantrik derecesi)
        const r = CAM_BASE + LIFT * valveLift(c, kind, peak - 2 * mu);
        const a = lam + mu * DEG;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      for (const dx of [-VALVE_DX, VALVE_DX]) parts.push(ext(S, pts, 0.008, cx + dx, [], 0.0003));
    }
    const m = mk(S.merge(parts), M.celikKoyu, at);
    camMesh[kind] = m;
    add({
      id,
      system: 'motor',
      variants: ICE,
      at,
      meshes: [m],
      detach: [0, 0.75, z < 0 ? -0.15 : 0.15],
      explode: [0, 0.3, z < 0 ? -0.12 : 0.12],
      group: 'supap-takimi',
    });
  }

  // ════════ 8. Supaplar ════════
  const valves = []; // { cyl, kind, valveMesh, springMesh }
  {
    const prof = [
      [0, 0], [0.0105, 0], [0.0105, 0.0012], [0.0045, 0.007], [0.0025, 0.012], [0.0025, 0.066],
      [0.0078, 0.066], [0.0078, 0.069], [0.0025, 0.069], [0.0025, 0.076], [0.0095, 0.076], [0.0095, 0.0825], [0, 0.0825],
    ];
    const valveGeo = S.lathe(prof, 20);
    const springGeo = S.coilSpring({ radius: 0.0066, wire: 0.0014, turns: 5, length: SPRING_FREE, radial: 5 });
    for (const [kind, sign] of [['emme', -1], ['egzoz', 1]]) {
      for (let n = 1; n <= 8; n++) {
        const c = Math.ceil(n / 2);
        const dx = n % 2 ? -VALVE_DX : VALVE_DX;
        const at = [CX[c - 1] + dx, HEAD_FACE, sign * VALVE_Z];
        const vm = ctx.mesh(valveGeo, M.celik);
        const sm = ctx.mesh(springGeo, M.celikKoyu, { p: [0, 0.0215, 0] });
        add({
          id: `${kind}-supabi-${n}`,
          info: `${kind}-supabi`,
          system: 'motor',
          variants: ICE,
          at,
          rot: [sign * VALVE_TILT, 0, 0],
          meshes: [vm, sm],
          detach: [0, 0.45, sign * 0.12],
          explode: [0, 0.3, sign * 0.1],
          group: 'supap-takimi',
        });
        valves.push({ cyl: c, kind, vm, sm });
      }
    }
  }

  // ════════ 9. Triger kayışı, kasnaklar, gergi ════════
  const pulleys = { crank: null, camE: null, camX: null };
  {
    const at = [-0.215, 0.15, 0];
    const mkGear = (teeth, r) => {
      const g = zToX(S.gear({ teeth, module: (2 * r) / (teeth + 2), width: 0.02 }));
      return g;
    };
    const rCrank = (0.0018 * 20) / 2; // 18 diş
    const rCam = (0.0018 * 38) / 2; // 36 diş
    const tens = { y: 0.13, z: -0.056, r: 0.013 };
    const outer = hull([
      ...circ(rCrank + 0.0035, 0, 0, 20),
      ...circ(rCam + 0.0035, CAM_Y, -CAM_Z, 28),
      ...circ(rCam + 0.0035, CAM_Y, CAM_Z, 28),
      ...circ(tens.r + 0.0035, tens.y, tens.z, 16),
    ]);
    const inner = hull([
      ...circ(rCrank + 0.0003, 0, 0, 20),
      ...circ(rCam + 0.0003, CAM_Y, -CAM_Z, 28),
      ...circ(rCam + 0.0003, CAM_Y, CAM_Z, 28),
      ...circ(tens.r + 0.0003, tens.y, tens.z, 16),
    ]);
    const belt = mk(ext(S, outer, 0.02, at[0], [inner], 0.0003), M.kaucuk, at);
    const tension = mk(
      S.merge([
        xcyl(S, tens.r, at[0] - 0.011, at[0] + 0.011, tens.y, tens.z, 20),
        xcyl(S, 0.0045, at[0] - 0.016, at[0] - 0.009, tens.y, tens.z, 10),
        ext(S, hull([...circ(0.008, tens.y, tens.z, 10), ...circ(0.007, tens.y + 0.03, tens.z - 0.02, 10)]), 0.004, at[0] - 0.0135, [], 0.0004),
      ]),
      M.celikKoyu,
      at,
    );
    const pc = ctx.mesh(mkGear(18, rCrank), M.celikKoyu, { p: [0, -at[1], 0] });
    const pe = ctx.mesh(mkGear(36, rCam), M.celikKoyu, { p: [0, CAM_Y - at[1], -CAM_Z] });
    const px = ctx.mesh(mkGear(36, rCam), M.celikKoyu, { p: [0, CAM_Y - at[1], CAM_Z] });
    pulleys.crank = pc;
    pulleys.camE = pe;
    pulleys.camX = px;
    add({
      id: 'triger-kayisi',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [belt, tension, pc, pe, px],
      detach: [-0.45, 0, 0],
      explode: [-0.2, 0, 0],
      group: 'supap-takimi',
    });
  }

  // ════════ 10. Volan ════════
  let flywheelMesh;
  {
    const at = [0.212, 0, 0];
    const disc = zToX(S.disc({ outer: 0.125, inner: 0, thickness: 0.016, holes: { count: 6, r: 0.017, radius: 0.075 }, segments: 40 }));
    const ring = zToX(S.gear({ teeth: 68, module: 0.004, width: 0.012, bore: 0.12 }));
    const hub = xcyl(S, 0.035, -0.012, 0.012, 0, 0, 20);
    flywheelMesh = mk(S.merge([disc.translate(0.212, 0, 0), ring.translate(0.212 + 0.002, 0, 0), hub.translate(0.212, 0, 0)]), M.dokum, at);
    add({
      id: 'volan',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [flywheelMesh],
      detach: [0.45, 0, 0],
      explode: [0.2, 0, 0],
      group: 'krank-takimi',
    });
  }

  // ════════ 11. Yağ pompası ════════
  let pumpGear;
  {
    const at = [-0.196, 0, 0];
    const housing = S.merge([
      zToX(S.disc({ outer: 0.048, inner: 0.032, thickness: 0.008, segments: 28 })).translate(at[0], 0, 0),
      ext(S, [[-0.048, -0.01], [-0.048, 0.01], [-0.075, 0.012], [-0.075, -0.012]], 0.008, at[0], [], 0.0004), // alt yağ girişi
    ]);
    const hm = mk(housing, M.dokum, at);
    pumpGear = ctx.mesh(zToX(S.gear({ teeth: 14, module: 0.0035, width: 0.007, bore: 0.0175 })), M.celik);
    add({
      id: 'yag-pompasi',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [hm, pumpGear],
      detach: [-0.3, 0, 0],
      explode: [-0.1, 0, 0],
      group: 'krank-takimi',
    });
  }

  // ════════ 12. Emme ve egzoz manifoldları ════════
  {
    const at = [0, 0.26, -0.13];
    const parts = [];
    parts.push(S.xf(S.box(0.38, 0.044, 0.006), { p: [0, 0.235, -0.091] })); // flanş
    for (const cx of CX) {
      parts.push(S.tube([[cx, 0.234, -0.088], [cx, 0.238, -0.108], [cx, 0.268, -0.142], [cx, 0.294, -0.168]], 0.0115, { segments: 20, radial: 10 }));
    }
    parts.push(xcyl(S, 0.032, -0.19, 0.19, 0.3, -0.178, 24)); // toplama haznesi (plenum)
    if (petrol) {
      parts.push(xcyl(S, 0.026, 0.19, 0.24, 0.3, -0.178, 20)); // gaz kelebeği gövdesi
    } else {
      parts.push(xcyl(S, 0.024, 0.19, 0.235, 0.3, -0.178, 20)); // dizelde kelebek yok; yalnızca giriş borusu
    }
    add({
      id: 'emme-manifoldu',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [mk(S.merge(parts), M.plastikAcik, at)],
      detach: [0, 0.15, -0.55],
      explode: [0, 0.1, -0.25],
      group: 'manifold-takimi',
    });
  }
  {
    const at = [0, 0.19, 0.12];
    const parts = [];
    for (const cx of CX) {
      parts.push(S.xf(S.box(0.044, 0.046, 0.007), { p: [cx, 0.234, 0.096] })); // flanş
      parts.push(S.tube([[cx, 0.234, 0.092], [cx, 0.228, 0.118], [cx, 0.205, 0.139], [cx, 0.188, 0.145]], 0.0105, { segments: 20, radial: 10 }));
    }
    parts.push(xcyl(S, 0.017, CX[0], 0.2, 0.186, 0.145, 20)); // toplayıcı
    parts.push(xcyl(S, 0.019, 0.2, 0.27, 0.186, 0.145, 20)); // çıkış borusu
    parts.push(xcyl(S, 0.026, 0.2, 0.206, 0.186, 0.145, 20)); // çıkış flanşı
    add({
      id: 'egzoz-manifoldu',
      system: 'motor',
      variants: ICE,
      at,
      meshes: [mk(S.merge(parts), M.dokum, at)],
      detach: [0, 0.05, 0.6],
      explode: [0, 0.05, 0.28],
      group: 'manifold-takimi',
    });
  }

  // ════════ 13. Benzin: buji, bobin, enjektör ════════
  const sparkM = [];
  const sprayM = [];
  if (petrol) {
    const prof = (pts) => S.lathe(pts, 14);
    const metal = prof([
      [0, -0.004], [0.0012, -0.004], [0.0012, 0], [0.0045, 0], [0.0045, 0.002], [0.0068, 0.002], [0.0068, 0.019], [0.0105, 0.019], [0.0105, 0.029], [0.0072, 0.029], [0.0072, 0.031], [0, 0.031],
    ]);
    const insul = prof([
      [0, 0.029], [0.0047, 0.029], [0.0047, 0.06], [0.0057, 0.062], [0.0057, 0.066], [0.0047, 0.068], [0.0057, 0.072], [0.0057, 0.076], [0.0047, 0.078],
      [0.0047, 0.12], [0.0025, 0.12], [0.0025, 0.142], [0, 0.142],
    ]);
    for (let c = 1; c <= 4; c++) {
      const at = [CX[c - 1], HEAD_FACE, 0];
      const spark = noPick(ctx.mesh(S.sphere(0.0055, 10, 8), FX.kivilcim, { p: [0, -0.0055, 0] }));
      spark.visible = false;
      sparkM.push(spark);
      add({
        id: `buji-${c}`,
        info: 'buji',
        system: 'yakit',
        variants: PET,
        at,
        meshes: [ctx.mesh(metal, M.celik), ctx.mesh(insul, M.plastikAcik), spark],
        detach: [0, 0.8, 0],
        explode: [0, 0.5, 0],
        group: 'atesleme-takimi',
      });
    }
    {
      const at = [0, 0.37, 0];
      const parts = [];
      for (const cx of CX) {
        parts.push(S.xf(S.roundedBox(0.026, 0.05, 0.03, 0.005, 2), { p: [cx, 0.38, 0] }));
        parts.push(S.xf(S.cyl(0.0075, 0.0075, 0.045, 12), { p: [cx, 0.3345, 0] })); // buji başlığı (boot)
        parts.push(S.xf(S.box(0.012, 0.012, 0.02), { p: [cx, 0.396, 0.02] })); // bağlantı
      }
      add({
        id: 'atesleme-bobini',
        system: 'yakit',
        variants: PET,
        at,
        meshes: [mk(S.merge(parts), M.plastik, at)],
        detach: [0, 0.9, 0],
        explode: [0, 0.6, 0],
        group: 'atesleme-takimi',
      });
    }
    // port enjektörü: nozul portun içine bakar
    const dir = new Vector3(0, 0.39, -0.92).normalize();
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
    const eul = new Euler().setFromQuaternion(q);
    const injGeo = S.merge([
      S.lathe([[0, 0], [0.0025, 0], [0.0045, 0.004], [0.0075, 0.012], [0.0075, 0.046], [0.0055, 0.048], [0.0055, 0.056], [0, 0.056]], 14),
    ]);
    const conn = S.merge([S.xf(S.box(0.014, 0.014, 0.016), { p: [0, 0.058, 0.0] })]);
    const spray = S.xf(S.cyl(0.002, 0.012, 0.035, 12), { p: [0, -0.0175, 0] });
    for (let c = 1; c <= 4; c++) {
      const at = [CX[c - 1], 0.246, -0.108];
      const sm = noPick(ctx.mesh(spray, FX.sprey));
      sm.visible = false;
      sprayM.push(sm);
      add({
        id: `benzin-enjektoru-${c}`,
        info: 'benzin-enjektoru',
        system: 'yakit',
        variants: PET,
        at,
        rot: [eul.x, eul.y, eul.z],
        meshes: [ctx.mesh(injGeo, M.celik), ctx.mesh(conn, M.plastik), sm],
        detach: [0, 0.35, -0.3],
        explode: [0, 0.18, -0.12],
        group: 'atesleme-takimi',
      });
    }
  }

  // ════════ 14. Dizel: kızdırma bujisi, enjektör ════════
  const glowSprayM = [];
  if (diesel) {
    const glow = S.lathe(
      [[0, 0], [0.0028, 0], [0.0028, 0.024], [0.0045, 0.026], [0.0045, 0.045], [0.0085, 0.045], [0.0085, 0.053], [0.0045, 0.053], [0.0045, 0.075], [0.0025, 0.075], [0.0025, 0.1], [0, 0.1]],
      12,
    );
    for (let c = 1; c <= 4; c++) {
      const at = [CX[c - 1] + 0.0275, HEAD_FACE - 0.0005, 0];
      add({
        id: `kizdirma-bujisi-${c}`,
        info: 'kizdirma-bujisi',
        system: 'dizel',
        variants: ['dizel'],
        at,
        meshes: [ctx.mesh(glow, M.celik)],
        detach: [0, 0.7, 0],
        explode: [0, 0.35, 0],
        group: 'yakit-takimi',
      });
    }
    const body = S.lathe(
      [[0, -0.002], [0.0022, -0.002], [0.0035, 0.004], [0.0058, 0.012], [0.0058, 0.016], [0.0085, 0.018], [0.0085, 0.062], [0.0065, 0.064], [0.0065, 0.076], [0, 0.076]],
      14,
    );
    const top = S.merge([
      S.xf(S.roundedBox(0.022, 0.026, 0.022, 0.004, 2), { p: [0, 0.089, 0] }),
      S.xf(S.cyl(0.0035, 0.0035, 0.03, 8), { p: [0.016, 0.07, 0.0], r: [0, 0, Math.PI / 2] }),
    ]);
    const spray = S.xf(S.cyl(0.004, 0.017, 0.007, 14), { p: [0, -0.0055, 0] });
    for (let c = 1; c <= 4; c++) {
      const at = [CX[c - 1], HEAD_FACE, 0];
      const sm = noPick(ctx.mesh(spray, FX.sprey));
      sm.visible = false;
      glowSprayM.push(sm);
      add({
        id: `dizel-enjektoru-${c}`,
        info: 'dizel-enjektoru',
        system: 'dizel',
        variants: ['dizel'],
        at,
        meshes: [ctx.mesh(body, M.celik), ctx.mesh(top, M.plastik), sm],
        detach: [0, 0.8, 0],
        explode: [0, 0.45, 0],
        group: 'yakit-takimi',
      });
    }
  }

  // ════════ Hareket ════════
  const rodPin = new Vector3();
  function setCrank(thetaDeg) {
    const th = mod(thetaDeg, 720);
    const rad = th * DEG;
    crankMesh.rotation.x = rad;
    pulleys.crank.rotation.x = rad;
    flywheelMesh.rotation.x = rad;
    pumpGear.rotation.x = rad;
    const cam = (th / 2) * DEG;
    camMesh.emme.rotation.x = cam;
    camMesh.egzoz.rotation.x = cam;
    pulleys.camE.rotation.x = cam;
    pulleys.camX.rotation.x = cam;

    for (let c = 1; c <= 4; c++) {
      const a = crankPinAngle(c, th) * DEG;
      const h = pistonHeight(a, R, L);
      const py = R * Math.cos(a);
      const pz = R * Math.sin(a);
      pistonG[c - 1].position.y = h - PIN_AT_Y;
      rodPin.set(0, py, pz);
      rodG[c - 1].position.copy(rodPin);
      rodG[c - 1].rotation.x = Math.atan2(-pz, h - py);

      // etkiler
      const chamber = Math.max(0.0008, HEAD_FACE - (h + CROWN));
      const fl = flameM[c - 1];
      const burning = combustionActive(c, th, variant);
      fl.visible = burning;
      if (burning) {
        fl.scale.set(1, chamber, 1);
        fl.position.y = CROWN + chamber / 2;
      }
      const inj = injectionActive(c, th, variant);
      if (petrol) {
        sparkM[c - 1].visible = sparkActive(c, th);
        sprayM[c - 1].visible = inj;
      } else {
        glowSprayM[c - 1].visible = inj;
      }
    }
    for (const v of valves) {
      const lift = valveLift(v.cyl, v.kind, th);
      v.vm.position.y = -LIFT * lift;
      v.sm.scale.y = (SPRING_FREE - LIFT * lift) / SPRING_FREE;
    }
  }
  setCrank(0);

  return { root, registry, setCrank, parts: registry.all() };
}
