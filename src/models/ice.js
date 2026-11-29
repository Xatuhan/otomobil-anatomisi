/**
 * İçten yanmalı motor, dış görünüş: enine yerleşik sıra 4 silindirli motor.
 * İç parçalar (piston, krank, supap) burada değil, Motor Atölyesi sahnesinde modellenir.
 *
 * Yerleşim (dims.js): krank ekseni Z boyunca x=1.48, y=0.42; silindirler z=silindirZ;
 * triger ve kayış tarafı z=-0.36 (aracın sağı); emme önde (+X), egzoz arkada (yangın duvarı);
 * şanzıman solda (+Z). Tüm motor parçaları `motor-takimi` takımındadır: takım bütün olarak
 * yukarı (+Y 0.9 m) kaldırılabilir; kayış tarafındaki parçalar buna ek olarak dışa (−Z) açılır.
 *
 * Bu dosya petrol.js ve drivetrain.js ile paylaşılan yardımcıları ve yerel ölçüleri de dışa verir.
 */
import { CatmullRomCurve3, Quaternion, Vector3 } from 'three';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

/**
 * dims.js'te olmayan, bu üç modülün ortak kullandığı yerel ölçüler (metre, araç uzayı).
 * Başka bir modül bunlara bağlanacaksa dims.js'e taşınmalı (rapora yazıldı).
 */
export const E = Object.freeze({
  blokZ: [-0.295, 0.085], // blok uçları (triger tarafı / volan tarafı)
  blokAltY: 0.358, // karter yüzeyi
  kapakOnX: 1.566, // silindir kapağı ön (emme) yüzü
  kapakArkaX: 1.392, // silindir kapağı arka (egzoz) yüzü
  kapakUstY: 0.785, // silindir kapağı üstü (külbütör kapağı bunun üstünde, tepe 0.84)
  bujiX: 1.47, // buji / bobin ekseni (iki eksantrik arası)
  eksantrikY: 0.76,
  eksantrikX: [1.415, 1.525], // egzoz, emme eksantrik kasnakları
  trigerZ: -0.318, // triger kayışı düzlemi (V kayışının içinde)
  emmePortY: 0.757,
  plenum: [1.75, 0.7], // emme toplayıcı ekseni (Z boyunca)
  plenumZ: [-0.275, 0.075],
  plenumR: 0.042,
  plenumGirisi: [1.75, 0.7, 0.085], // gaz kelebeği / dizelde emme bağlantısı, +Z'ye bakar
  kelebekZ: [0.086, 0.13],
  rampa: [1.607, 0.828], // yakıt rampası ekseni (Z boyunca); kaputun altında kalacak yükseklikte
  rampaZ: [-0.275, 0.085],
  yakitHattiUcu: [1.12, 0.7, -0.2], // alt gövde yakıt hattının motor bölmesindeki bağlantı ucu
  volanR: 0.141,
  halkaDisliZ: [0.092, 0.104],
  marsPinyonu: [1.607, 0.331], // marş motoru ekseni (Z boyunca)
  diferansiyelR: 0.1, // diferansiyel yuvası yarıçapı
  vitesKoluTabani: [0.36, 0.38, 0.0], // orta konsoldaki vites kolu tabanı (iç mekân)
  suPompasiKasnakR: 0.05, // V kayışı hesabında kullanılan yarıçaplar (soğutma/klima modülleri için)
  klimaKasnakR: 0.055,
});

/** Bu üç modülün ortak geometri yardımcıları. */
export function makeHelpers({ S }) {
  const up = new Vector3(0, 1, 0);

  /** Araç uzayında kurulan geometriyi parçanın yerel uzayına taşır. */
  const local = (geo, at) => geo.translate(-at[0], -at[1], -at[2]);

  /** Y eksenli, y=0 merkezli geometriyi a→b doğrultusuna yerleştirir. */
  function along(geo, a, b) {
    const A = new Vector3(...a);
    const B = new Vector3(...b);
    const d = B.clone().sub(A).normalize();
    geo.applyQuaternion(new Quaternion().setFromUnitVectors(up, d));
    const m = A.add(B).multiplyScalar(0.5);
    geo.translate(m.x, m.y, m.z);
    return geo;
  }
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  /** a'dan b'ye silindir. */
  const rod = (a, b, r, seg = 16, r2 = r) => along(S.cyl(r2, r, dist(a, b), seg), a, b);
  /** profile: [[yarıçap, t]], t a'dan b'ye ölçülür (0..|ab|). */
  function latheAlong(profile, a, b, seg = 32) {
    const L = dist(a, b);
    const g = S.lathe(profile, seg);
    g.translate(0, -L / 2, 0);
    return along(g, a, b);
  }
  /** Z eksenli döndürme; profile [[r, z]] mutlak z değerleriyle, merkez (x, y). */
  const latheZ = (profile, x, y, seg = 32) => S.xf(S.lathe(profile, seg), { r: [HALF, 0, 0], p: [x, y, 0] });
  /** X eksenli döndürme; profile [[r, x]] mutlak x değerleriyle, merkez (y, z). */
  const latheX = (profile, y, z, seg = 32) => S.xf(S.lathe(profile, seg), { r: [0, 0, -HALF], p: [0, y, z] });
  const cylZ = (r, z0, z1, x, y, seg = 24) => S.xf(S.cyl(r, r, z1 - z0, seg), { r: [HALF, 0, 0], p: [x, y, (z0 + z1) / 2] });
  const cylX = (r, x0, x1, y, z, seg = 24) => S.xf(S.cyl(r, r, x1 - x0, seg), { r: [0, 0, -HALF], p: [(x0 + x1) / 2, y, z] });
  const cylY = (r, y0, y1, x, z, seg = 24) => S.xf(S.cyl(r, r, y1 - y0, seg), { p: [x, (y0 + y1) / 2, z] });
  /** Kutu: köşe koordinatlarıyla. */
  const boxAt = (x0, x1, y0, y1, z0, z1) =>
    S.xf(S.box(x1 - x0, y1 - y0, z1 - z0), { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
  const rbox = (c, [w, h, d], r = 0.008) => S.xf(S.roundedBox(w, h, d, r, 2), { p: c });
  /** XY profilini z0..z1 arasında Z boyunca uzatır. */
  const prismZ = (pts, z0, z1, { bevel = 0.0015, holes = [], curveSegments = 8 } = {}) =>
    S.extrudeProfile(pts, z1 - z0, { bevel, holes, curveSegments }).translate(0, 0, (z0 + z1) / 2);
  /** (z, y) profilini x0..x1 arasında X boyunca uzatır. */
  const prismX = (ptsZY, x0, x1, opts = {}) => {
    const g = S.extrudeProfile(ptsZY, x1 - x0, { bevel: 0.0015, ...opts });
    // Y etrafında −90°: yerel x → araç z, yerel z → araç −x (yansıma yok, yüz yönleri korunur)
    g.rotateY(-HALF);
    return g.translate((x0 + x1) / 2, 0, 0);
  };
  /** Açık 2B çizgiyi t kalınlığında kapalı çokgene çevirir (sac, kayış, kelepçe). */
  function ribbon(pts, t) {
    const L = [];
    const R = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0];
      let dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      L.push([p[0] - dy * (t / 2), p[1] + dx * (t / 2)]);
      R.push([p[0] + dy * (t / 2), p[1] - dx * (t / 2)]);
    }
    return [...L, ...R.reverse()];
  }
  /** Daire noktaları. */
  const circle = (cx, cy, r, n = 32, a0 = 0) => {
    const o = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU;
      o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return o;
  };
  /** Dışbükey zarf (monotone chain). */
  function hull(points) {
    const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [];
    for (const q of p) {
      while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
      lo.push(q);
    }
    const hi = [];
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop();
      hi.push(q);
    }
    hi.pop();
    lo.pop();
    return lo.concat(hi);
  }
  /**
   * Kayış yolu. pulleys: [{ c:[x,y], r, back }] saat yönünün tersine sırada. back=true kasnak
   * kayışın sırt tarafına (döngünün dışından) basar. radiusOf(p) her kasnak için kullanılacak
   * yarıçapı verir. Teğet doğrular ve yaylardan oluşan kapalı çokgen döner.
   */
  function beltPath(pulleys, radiusOf, arcStep = 0.1) {
    const n = pulleys.length;
    const rho = pulleys.map((p) => (p.back ? -1 : 1) * radiusOf(p));
    const tang = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = pulleys[i].c;
      const b = pulleys[j].c;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const d = Math.hypot(dx, dy);
      const k = Math.min(1, Math.max(-1, (rho[i] - rho[j]) / d));
      const ang = Math.atan2(dy, dx) - Math.acos(k);
      const m = [Math.cos(ang), Math.sin(ang)];
      tang.push({ from: [a[0] + rho[i] * m[0], a[1] + rho[i] * m[1]], to: [b[0] + rho[j] * m[0], b[1] + rho[j] * m[1]] });
    }
    const pts = [];
    for (let i = 0; i < n; i++) {
      const c = pulleys[i].c;
      const pin = tang[(i - 1 + n) % n].to;
      const pout = tang[i].from;
      const a0 = Math.atan2(pin[1] - c[1], pin[0] - c[0]);
      const a1 = Math.atan2(pout[1] - c[1], pout[0] - c[0]);
      let sweep = a1 - a0;
      if (rho[i] > 0) while (sweep <= 0) sweep += TAU;
      else while (sweep >= 0) sweep -= TAU;
      const r = Math.abs(rho[i]);
      const steps = Math.max(1, Math.ceil(Math.abs(sweep) / arcStep));
      for (let s = 0; s <= steps; s++) {
        const a = a0 + (sweep * s) / steps;
        pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
      }
    }
    return pts;
  }
  /** Düz (yassı) kayış: iç ve dış yoldan halka biçimli kesit, Z boyunca genişlik kadar. */
  function flatBelt(pulleys, t, width, z) {
    const outer = beltPath(pulleys, (p) => (p.back ? p.r : p.r + t));
    const inner = beltPath(pulleys, (p) => (p.back ? p.r + t : p.r));
    return prismZ(outer, z - width / 2, z + width / 2, { bevel: 0.0006, holes: [inner], curveSegments: 1 });
  }
  /** Kayış kanallı (poly-V) kasnak kesiti: kapalı (r, z) profili, saat yönünün tersine. */
  function polyVProfile(rIn, rOut, z0, z1, ribs = 6, depth = 0.0025) {
    const pts = [[rIn, z0]];
    pts.push([rOut, z0]);
    const lip = 0.0025;
    pts.push([rOut, z0 + lip]);
    const span = z1 - z0 - 2 * lip;
    for (let i = 0; i < ribs; i++) {
      const a = z0 + lip + (span * i) / ribs;
      pts.push([rOut - depth, a + span / ribs / 2]);
      pts.push([rOut, a + span / ribs]);
    }
    pts.push([rOut, z1]);
    pts.push([rIn, z1]);
    pts.push([rIn, z0]);
    return pts;
  }
  /** Altıgen cıvata başı (Z ekseni). */
  const hexZ = (x, y, z0, z1, r = 0.006) => cylZ(r, z0, z1, x, y, 6);
  const hexY = (x, z, y0, y1, r = 0.006) => cylY(r, y0, y1, x, z, 6);
  /** Körük (CV mafsal körüğü): açık lathe, t ekseni boyunca rs'den rb'ye. */
  function bellows(rs, rb, L, n = 6) {
    const prof = [[rs * 0.9, 0], [rs, L * 0.06]];
    const t0 = L * 0.12;
    const t1 = L * 0.92;
    for (let i = 0; i <= n * 2; i++) {
      const f = i / (n * 2);
      const t = t0 + (t1 - t0) * f;
      const base = rs + (rb - rs) * Math.pow(f, 0.8);
      prof.push([i % 2 === 0 ? base * 0.86 : base, t]);
    }
    prof.push([rb * 0.97, L * 0.96], [rb * 0.97, L]);
    return prof;
  }

  return {
    local, along, rod, latheAlong, latheZ, latheX, cylZ, cylX, cylY, boxAt, rbox, prismZ, prismX,
    ribbon, circle, hull, beltPath, flatBelt, polyVProfile, hexZ, hexY, bellows, dist,
  };
}

/** Kısa yol: [[geometriler], malzeme, ad?] listesinden parçanın yerel mesh'lerini kurar. */
export function makeMeshes(ctx, H, at, list) {
  return list.map(([geos, mat, name]) => {
    const g = H.local(ctx.S.merge(Array.isArray(geos) ? geos : [geos]), at);
    const m = ctx.mesh(g, mat);
    if (name) m.name = name;
    return m;
  });
}

export function build(ctx) {
  const { S, M, D, V, part } = ctx;
  const H = makeHelpers(ctx);
  const { cylZ, cylX, cylY, boxAt, rbox, prismZ, latheZ, latheX, rod, hexZ, hexY } = H;
  const meshes = (at, list) => makeMeshes(ctx, H, at, list);

  const GRUP = 'motor-takimi';
  const UP = [0, 0.9, 0]; // takımın ortak kaldırma vektörü
  const UP_SAG = [0, 0.9, -0.25]; // kayış tarafı: yukarı ve dışa
  const [kx, ky] = [D.krankX, D.krankY];
  const zC = D.silindirZ;
  const [bz0, bz1] = E.blokZ;
  const zMid = (bz0 + bz1) / 2;

  // ───────────────────────── Motor bloğu ─────────────────────────
  {
    const at = [kx, 0.51, zMid];
    const prof = [
      [1.395, 0.658], [1.565, 0.658], [1.565, 0.53], [1.585, 0.475], [1.59, 0.445],
      [1.59, E.blokAltY], [1.37, E.blokAltY], [1.37, 0.445], [1.375, 0.475], [1.395, 0.53],
    ];
    const g = [prismZ(prof, bz0, bz1)];
    g.push(boxAt(1.388, 1.572, 0.645, 0.656, bz0 - 0.004, bz1 + 0.004)); // üst yüzey flanşı
    g.push(boxAt(1.364, 1.596, 0.36, 0.372, bz0 - 0.002, bz1 + 0.002)); // karter flanşı
    for (const z of zC) {
      // silindir su ceketi çıkıntıları (ön ve arka yüz)
      g.push(cylY(0.045, 0.53, 0.65, 1.532, z, 20));
      g.push(cylY(0.045, 0.53, 0.65, 1.428, z, 20));
    }
    for (const z of [-0.285, -0.195, -0.105, -0.015, 0.075]) {
      // krank karteri nervürleri (ana yatak hizaları)
      g.push(boxAt(1.587, 1.598, 0.372, 0.47, z - 0.005, z + 0.005));
      g.push(boxAt(1.362, 1.373, 0.372, 0.47, z - 0.005, z + 0.005));
    }
    g.push(cylX(0.032, 1.588, 1.598, 0.41, -0.02, 24)); // yağ filtresi yuvası
    g.push(boxAt(1.362, 1.372, 0.374, 0.42, -0.245, -0.205)); // ara mil yatağı bağlantı yüzeyi
    for (const z of [-0.195, -0.015]) g.push(cylX(0.014, 1.389, 1.396, 0.6, z, 16)); // tapa
    // motor takozu bağlantı göbekleri (sağ uçta)
    g.push(boxAt(1.36, 1.39, 0.6, 0.65, -0.29, -0.255));
    part({
      id: 'motor-blogu', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[g, M.dokum]]),
      detach: UP, explode: [0, 0.05, 0],
    });
  }

  // ───────────────────────── Silindir kapağı ─────────────────────────
  {
    const at = [kx, 0.723, -0.1075];
    const prof = [
      [E.kapakArkaX, 0.662], [E.kapakOnX, 0.662], [E.kapakOnX, 0.772], [1.558, E.kapakUstY],
      [1.495, E.kapakUstY], [1.495, 0.738], [1.445, 0.738], [1.445, E.kapakUstY],
      [1.402, E.kapakUstY], [E.kapakArkaX, 0.775],
    ];
    const g = [prismZ(prof, -0.3, 0.085)];
    for (const x of E.eksantrikX) g.push(cylZ(0.018, 0.085, 0.093, x, E.eksantrikY, 20)); // eksantrik tapaları
    for (const x of E.eksantrikX) g.push(cylZ(0.012, -0.31, -0.3, x, E.eksantrikY, 16)); // eksantrik uçları
    // eksantrik yatak kuleleri (vadinin iki yanında)
    for (const z of [-0.285, -0.195, -0.105, -0.015, 0.075]) {
      g.push(boxAt(1.445, 1.455, 0.738, 0.78, z - 0.008, z + 0.008));
      g.push(boxAt(1.485, 1.495, 0.738, 0.78, z - 0.008, z + 0.008));
    }
    part({
      id: 'silindir-kapagi', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[g, M.aluminyum]]),
      detach: UP, explode: [0, 0.18, 0],
    });
  }

  // ───────────────────────── Külbütör kapağı ─────────────────────────
  {
    const at = [kx, 0.815, -0.1075];
    const body = [
      rbox([kx, 0.808, -0.1075], [0.156, 0.036, 0.362], 0.01),
      rbox([E.bujiX, 0.825, -0.1075], [0.082, 0.03, 0.35], 0.008),
      cylX(0.006, 1.39, 1.405, 0.805, 0.055, 16), // karter havalandırma (PCV) çıkışı
    ];
    for (const z of zC) body.push(S.xf(S.torus(0.016, 0.0035, 8, 24), { r: [HALF, 0, 0], p: [E.bujiX, 0.84, z] }));
    for (const z of [-0.235, -0.015]) body.push(boxAt(1.52, 1.552, 0.824, 0.829, z - 0.04, z + 0.04)); // takviye nervürü
    // yağ doldurma kapağı: Y eksenli, tutma kulakçıklı
    const cap = [
      S.xf(S.lathe([[0, 0], [0.017, 0], [0.017, 0.016], [0.014, 0.021], [0, 0.021]], 28), { p: [1.535, 0.826, -0.105] }),
      boxAt(1.531, 1.539, 0.846, 0.853, -0.117, -0.093),
    ];
    const bolts = [];
    for (const z of [-0.27, -0.19, -0.105, -0.02, 0.055]) {
      bolts.push(hexY(1.412, z, 0.826, 0.832, 0.0055));
      bolts.push(hexY(1.548, z, 0.826, 0.832, 0.0055));
    }
    part({
      id: 'kulbutor-kapagi', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[body, M.plastik], [cap, M.plastikAcik], [bolts, M.celik]]),
      detach: UP, explode: [0, 0.34, 0],
    });
  }

  // ───────────────────────── Karter ─────────────────────────
  {
    const at = [kx, 0.28, -0.106];
    const prof = [
      [1.366, 0.354], [1.594, 0.354], [1.594, 0.346], [1.584, 0.346], [1.574, 0.25], [1.556, 0.207],
      [1.404, 0.207], [1.386, 0.25], [1.376, 0.346], [1.366, 0.346],
    ];
    const pan = [prismZ(prof, -0.292, 0.08)];
    for (const z of [-0.2, -0.1, 0.0]) pan.push(boxAt(1.41, 1.55, 0.2025, 0.209, z - 0.006, z + 0.006)); // takviye
    const steel = [hexY(1.48, -0.08, 0.1955, 0.2025, 0.009), cylY(0.011, 0.2025, 0.2045, 1.48, -0.08, 20)];
    for (const z of [-0.27, -0.18, -0.09, 0.0, 0.06]) {
      steel.push(hexY(1.589, z, 0.338, 0.345, 0.005));
      steel.push(hexY(1.371, z, 0.338, 0.345, 0.005));
    }
    part({
      id: 'karter', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[pan, M.celikKoyu], [steel, M.celik]]),
      detach: UP, explode: [0, -0.14, 0],
    });
  }

  // ───────────────────────── Triger kayışı ve kapağı ─────────────────────────
  const timing = [
    { c: [kx, ky], r: 0.027, ad: 'krank-dislisi' },
    { c: [E.eksantrikX[1], E.eksantrikY], r: 0.05, ad: 'emme-eksantrigi' },
    { c: [E.eksantrikX[0], E.eksantrikY], r: 0.05, ad: 'egzoz-eksantrigi' },
    { c: [1.37, 0.5], r: 0.03, ad: 'gergi' },
  ];
  {
    const at = [1.47, 0.59, E.trigerZ];
    const belt = H.flatBelt(timing, 0.004, 0.022, E.trigerZ);
    const z0 = E.trigerZ - 0.012;
    const z1 = E.trigerZ + 0.012;
    const steel = [];
    // eksantrik kasnakları: dişli (40 diş) + göbek + cıvata
    for (const x of E.eksantrikX) {
      steel.push(S.xf(S.gear({ teeth: 40, module: 0.1 / 42, width: 0.024, bore: 0 }), { p: [x, E.eksantrikY, E.trigerZ] }));
      steel.push(cylZ(0.02, z0 - 0.004, z0, x, E.eksantrikY, 20));
      steel.push(hexZ(x, E.eksantrikY, z0 - 0.009, z0 - 0.004, 0.009));
    }
    // krank dişlisi (20 diş, eksantriğin yarısı: krank iki tur atarken eksantrik bir tur)
    steel.push(S.xf(S.gear({ teeth: 20, module: 0.054 / 22, width: 0.024, bore: 0 }), { p: [kx, ky, E.trigerZ] }));
    // gergi kasnağı + eksantrik ayar plakası
    steel.push(latheZ([[0.012, z0], [0.03, z0], [0.03, z1], [0.012, z1], [0.012, z0]], 1.37, 0.5, 28));
    steel.push(cylZ(0.012, z0 - 0.006, z1, 1.37, 0.5, 16));
    steel.push(hexZ(1.37, 0.5, z0 - 0.011, z0 - 0.006, 0.008));
    part({
      id: 'triger-kayisi', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[belt, M.kaucuk], [steel, M.celik]]),
      detach: UP_SAG, explode: [0, 0.05, -0.24],
    });

    // kapak: kayış yolunun 1 cm dışından geçen kalıplanmış plastik kabuk
    const outline = H.beltPath(timing, (p) => p.r + 0.004 + 0.009, 0.15);
    const holes = [H.circle(kx, ky, 0.02, 20).reverse(), H.circle(1.4, 0.58, 0.028, 20).reverse()];
    const cover = [prismZ(outline, -0.342, -0.302, { bevel: 0.003, holes })];
    // ön yüzde kalıp nervürü (üst/alt kapak birleşimi)
    cover.push(boxAt(1.36, 1.6, 0.645, 0.652, -0.346, -0.341));
    const atC = [1.47, 0.6, -0.322];
    part({
      id: 'triger-kapagi', system: 'motor', variants: V.ICE, at: atC, group: GRUP,
      meshes: meshes(atC, [[cover, M.plastik]]),
      detach: UP_SAG, explode: [0, 0.05, -0.34],
    });
  }

  // ───────────────────────── V kayışı (kanallı kayış) ─────────────────────────
  const zK = D.kayisDuzlemiZ;
  const accessory = [
    { c: D.klimaKasnagi.slice(0, 2), r: E.klimaKasnakR },
    { c: D.alternatorKasnagi.slice(0, 2), r: 0.03 },
    { c: D.gerdiriciKasnagi.slice(0, 2), r: 0.035, back: true },
    { c: D.suPompasiKasnagi.slice(0, 2), r: E.suPompasiKasnakR },
    { c: D.krankKasnagi.slice(0, 2), r: 0.075 },
  ];
  {
    const at = [1.53, 0.5, zK];
    const belt = H.flatBelt(accessory, 0.0045, 0.021, zK);
    const [gx, gy] = D.gerdiriciKasnagi;
    const pulley = [latheZ([[0.012, zK - 0.012], [0.035, zK - 0.012], [0.0365, zK - 0.0105], [0.0365, zK + 0.0105], [0.035, zK + 0.012], [0.012, zK + 0.012], [0.012, zK - 0.012]], gx, gy, 36)];
    pulley.push(cylZ(0.012, zK - 0.014, zK + 0.014, gx, gy, 16));
    // gergi kolu, yay gövdesi ve mafsalı (kasnağın arkasında)
    const pivot = [1.505, 0.645];
    const arm = [];
    const ang = Math.atan2(pivot[1] - gy, pivot[0] - gx);
    const len = Math.hypot(pivot[0] - gx, pivot[1] - gy);
    arm.push(S.xf(S.box(len, 0.03, 0.009), { r: [0, 0, ang], p: [(gx + pivot[0]) / 2, (gy + pivot[1]) / 2, zK + 0.0175] }));
    arm.push(cylZ(0.016, zK + 0.013, -0.31, pivot[0], pivot[1], 20));
    arm.push(cylZ(0.024, zK + 0.013, zK + 0.03, pivot[0], pivot[1], 24));
    arm.push(hexZ(gx, gy, zK - 0.017, zK - 0.012, 0.008));
    arm.push(hexZ(pivot[0], pivot[1], zK + 0.008, zK + 0.013, 0.009));
    part({
      id: 'v-kayisi', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[belt, M.kaucuk], [pulley, M.celik, 'kasnak'], [arm, M.aluminyum]]),
      detach: UP_SAG, explode: [0, 0.05, -0.44],
    });
  }

  // ───────────────────────── Krank kasnağı (titreşim sönümleyici) ─────────────────────────
  {
    const at = D.krankKasnagi;
    const [x, y, z] = at;
    const rim = H.polyVProfile(0.068, 0.0765, z - 0.013, z + 0.013, 6, 0.003);
    const steel = [latheZ(rim, x, y, 64)];
    steel.push(latheZ([[0.025, z - 0.006], [0.058, z - 0.006], [0.058, z + 0.002], [0.025, z + 0.002], [0.025, z - 0.006]], x, y, 48));
    steel.push(cylZ(0.025, z - 0.015, z + 0.015, x, y, 28));
    steel.push(hexZ(x, y, z - 0.02, z - 0.015, 0.011));
    const rubber = [latheZ([[0.058, z - 0.011], [0.068, z - 0.011], [0.068, z + 0.011], [0.058, z + 0.011], [0.058, z - 0.011]], x, y, 48)];
    part({
      id: 'krank-kasnagi', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[steel, M.celikKoyu, 'kasnak'], [rubber, M.kaucuk]]),
      detach: UP_SAG, explode: [0, 0.05, -0.4],
    });
  }

  // ───────────────────────── Emme manifoldu ─────────────────────────
  {
    const at = [1.66, 0.74, -0.1];
    const [px, py] = E.plenum;
    const g = [];
    for (const z of zC) {
      const pts = [
        [1.57, E.emmePortY, z], [1.598, 0.783, z], [1.635, 0.804, z], [1.675, 0.805, z],
        [1.708, 0.79, z], [1.735, 0.76, z], [1.748, 0.73, z],
      ];
      g.push(S.tube(pts, 0.018, { segments: 28, radial: 14 }));
    }
    const [p0, p1] = E.plenumZ;
    g.push(latheZ([[0, p0 - 0.012], [0.03, p0 - 0.009], [E.plenumR, p0 + 0.01], [E.plenumR, p1 - 0.005], [0.034, p1], [0.03, p1 + 0.004], [0.03, 0.08], [0, 0.08]], px, py, 32));
    g.push(S.xf(S.disc({ outer: 0.044, inner: 0, thickness: 0.006, holes: { count: 4, r: 0.004, radius: 0.037 } }), { p: [px, py, 0.082] }));
    // silindir kapağı flanşı ve cıvata göbekleri
    g.push(boxAt(1.567, 1.578, 0.73, 0.785, -0.275, 0.065));
    for (const z of [-0.285 + 0.09, -0.105, -0.015]) g.push(cylX(0.007, 1.578, 1.586, 0.78, z, 12));
    // toplayıcı takviye nervürleri
    for (const z of [-0.195, -0.015]) g.push(boxAt(1.74, 1.76, 0.655, 0.745, z - 0.003, z + 0.003));
    part({
      id: 'emme-manifoldu', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[g, M.aluminyum]]),
      detach: UP, explode: [0.24, 0.18, 0],
    });
  }

  // ───────────────────────── Gaz kelebeği (yalnız benzinli) ─────────────────────────
  {
    const [px, py] = E.plenum;
    const [z0, z1] = E.kelebekZ;
    const at = [px, 0.69, (z0 + z1) / 2];
    const body = [latheZ([[0.03, z0], [0.036, z0], [0.036, z1], [0.03, z1], [0.03, z0]], px, py, 32)];
    for (const zf of [z0 + 0.003, z1 - 0.003]) {
      body.push(S.xf(S.disc({ outer: 0.044, inner: 0.03, thickness: 0.006, holes: { count: 4, r: 0.004, radius: 0.038 } }), { p: [px, py, zf] }));
    }
    body.push(S.xf(S.cyl(0.029, 0.029, 0.0025, 32), { r: [HALF - 0.12, 0, 0], p: [px, py, (z0 + z1) / 2] })); // kelebek plakası
    body.push(cylX(0.004, px - 0.038, px + 0.038, py, (z0 + z1) / 2, 12)); // kelebek mili
    const act = [rbox([px, 0.636, (z0 + z1) / 2], [0.05, 0.05, 0.04], 0.006)];
    act.push(boxAt(px + 0.025, px + 0.042, 0.628, 0.646, 0.1, 0.118)); // soket
    act.push(boxAt(px - 0.012, px + 0.012, 0.66, 0.67, z0 + 0.008, z1 - 0.008)); // gövde bağlantısı
    part({
      id: 'gaz-kelebegi', system: 'motor', variants: V.PETROL, at, group: GRUP,
      meshes: meshes(at, [[body, M.aluminyum], [act, M.plastik]]),
      detach: UP, explode: [0.3, 0.18, 0.1],
    });
  }

  // ───────────────────────── Hava filtresi kutusu ─────────────────────────
  {
    const at = D.havaFiltresi;
    const [x, , z] = at;
    const g = [
      rbox([x, 0.8175, z], [0.3, 0.055, 0.24], 0.012),
      rbox([x, 0.8685, z], [0.296, 0.043, 0.236], 0.015),
      boxAt(x - 0.152, x + 0.152, 0.843, 0.849, z - 0.122, z + 0.122), // kapak birleşim dudağı
      rbox([1.815, 0.835, 0.46], [0.1, 0.03, 0.07], 0.01), // emiş ağzı (radyatör önünden hava alır)
      cylZ(0.034, 0.262, 0.282, 1.7, 0.83, 28), // çıkış ağzı
    ];
    for (const [dx, dz] of [[-0.11, -0.123], [0.11, -0.123], [-0.11, 0.123], [0.11, 0.123]]) {
      g.push(boxAt(x + dx - 0.012, x + dx + 0.012, 0.835, 0.858, z + dz - 0.003, z + dz + 0.003)); // kilit klipsi
    }
    // Kaput burnu bu bölgede ≈ 0.84 m'ye iner (alt yüzü ≈ 0.83): kutu bütünüyle 8 cm aşağıda durur.
    for (const geo of g) geo.translate(0, -0.08, 0);
    part({
      id: 'hava-filtresi-kutusu', system: 'motor', variants: V.ICE, at,
      meshes: meshes(at, [[g, M.plastik]]),
      detach: [0, 0.4, 0], explode: [0.1, 0.4, 0.15],
    });
  }

  // Filtreden gaz kelebeğine kauçuk emiş kanalı (benzinli; dizelde kanal turboya gider)
  {
    const at = [1.73, 0.76, 0.2];
    const [px, py] = E.plenum;
    const pts = [[px, py, E.kelebekZ[1] + 0.002], [px, py, 0.16], [1.745, 0.722, 0.2], [1.73, 0.735, 0.235], [1.71, 0.745, 0.258], [1.7, 0.75, 0.268]];
    const g = [S.tube(pts, 0.032, { segments: 32, radial: 16 })];
    const curve = new CatmullRomCurve3(pts.map((p) => new Vector3(...p)));
    for (const t of [0.3, 0.42, 0.54]) {
      const p = curve.getPointAt(t);
      const d = curve.getTangentAt(t);
      g.push(H.along(S.xf(S.torus(0.033, 0.0035, 8, 28), { r: [HALF, 0, 0] }), [p.x - d.x * 0.001, p.y - d.y * 0.001, p.z - d.z * 0.001], [p.x + d.x * 0.001, p.y + d.y * 0.001, p.z + d.z * 0.001]));
    }
    g.push(S.xf(S.torus(0.035, 0.003, 8, 28), { p: [px, py, E.kelebekZ[1] + 0.012] })); // kelepçe
    part({
      id: 'emme-kanali', info: 'hava-filtresi-kutusu', system: 'motor', variants: V.PETROL, at,
      meshes: meshes(at, [[g, M.kaucuk]]),
      detach: [0, 0.4, 0.05], explode: [0.2, 0.3, 0.12],
    });
  }

  // ───────────────────────── Egzoz manifoldu ─────────────────────────
  {
    const at = [1.32, 0.64, -0.1];
    const out = D.egzozManifoldCikisi;
    const zc = out[2];
    const g = [];
    for (const z of zC) {
      const pts = [
        [1.393, 0.722, z], [1.356, 0.718, z], [1.32, 0.692, z + (zc - z) * 0.35],
        [1.3, 0.632, z + (zc - z) * 0.8], [1.29, 0.59, zc],
      ];
      g.push(S.tube(pts, 0.017, { segments: 24, radial: 14 }));
    }
    // flanş plakası (silindir kapağı arka yüzü) ve egzoz portu çıkıntıları
    g.push(boxAt(1.382, 1.3905, 0.7, 0.745, -0.275, 0.065));
    for (const z of zC) g.push(cylX(0.021, 1.372, 1.384, 0.722, z, 18));
    // toplayıcı: çıkış eksenine hizalı koni + 3 delikli flanş (dış yüzü bağlantı noktasında)
    const dir = [out[0] - 1.29, out[1] - 0.59, 0];
    const dl = Math.hypot(dir[0], dir[1]);
    const u = [dir[0] / dl, dir[1] / dl, 0];
    const back = (s) => [out[0] - u[0] * s, out[1] - u[1] * s, zc];
    g.push(H.latheAlong([[0.034, 0], [0.032, 0.03], [0.027, 0.058], [0.026, 0.064]], back(0.074), back(0.01), 24));
    const flange = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + HALF;
      flange.push([Math.cos(a) * 0.05, Math.sin(a) * 0.05]);
      flange.push([Math.cos(a + 0.6) * 0.036, Math.sin(a + 0.6) * 0.036]);
      flange.push([Math.cos(a + TAU / 3 - 0.6) * 0.036, Math.sin(a + TAU / 3 - 0.6) * 0.036]);
    }
    const holes = [H.circle(0, 0, 0.022, 20).reverse()];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + HALF;
      holes.push(H.circle(Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0.0045, 10).reverse());
    }
    const fl = S.extrudeProfile(flange, 0.01, { bevel: 0.001, holes });
    fl.rotateX(-HALF); // kalınlık ekseni Z → Y
    g.push(H.along(fl.translate(0, 0, 0), back(0.01), back(0)));
    // ısı kalkanı: manifoldun üstünü ve arkasını saran nervürlü sac
    const shieldLine = [[1.388, 0.783], [1.36, 0.781], [1.33, 0.768], [1.305, 0.745], [1.284, 0.705], [1.272, 0.66], [1.266, 0.605]];
    const shield = [prismZ(H.ribbon(shieldLine, 0.0016), -0.255, 0.07, { bevel: 0.0005, curveSegments: 1 })];
    for (const z of [-0.18, -0.1, -0.02]) {
      shield.push(prismZ(H.ribbon(shieldLine.map(([x, y]) => [x - 0.003, y + 0.003]), 0.0016), z - 0.006, z + 0.006, { bevel: 0.0005, curveSegments: 1 }));
    }
    part({
      id: 'egzoz-manifoldu', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[g, M.dokum], [shield, M.aluminyum]]),
      detach: UP, explode: [-0.25, 0.1, 0],
    });
  }

  // ───────────────────────── Yağ filtresi ─────────────────────────
  {
    const at = [1.64, 0.41, -0.02];
    const g = [latheX([[0, 1.598], [0.033, 1.598], [0.033, 1.603], [0.0385, 1.604], [0.0395, 1.609], [0.038, 1.612], [0.038, 1.672], [0.034, 1.682], [0.022, 1.687], [0, 1.688]], 0.41, -0.02, 32)];
    // anahtar oyukları için uçta 12 nervür
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      g.push(S.xf(S.box(0.012, 0.004, 0.004), { p: [1.674, 0.41 + Math.cos(a) * 0.036, -0.02 + Math.sin(a) * 0.036], r: [a, 0, 0] }));
    }
    part({
      id: 'yag-filtresi', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[g, M.mavi]]),
      detach: UP, explode: [0.22, 0, 0],
    });
  }

  // ───────────────────────── Yağ çubuğu ─────────────────────────
  {
    const z = -0.195;
    const at = [1.588, 0.64, z];
    const tube = [S.tube([[1.588, 0.47, z], [1.59, 0.55, z], [1.59, 0.74, z], [1.586, 0.785, z], [1.581, 0.8, z]], 0.0045, { segments: 24, radial: 12 })];
    tube.push(cylY(0.007, 0.465, 0.48, 1.588, z, 14));
    const handle = [S.xf(S.torus(0.01, 0.003, 8, 20), { p: [1.58, 0.815, z] }), cylY(0.0055, 0.798, 0.806, 1.581, z, 14)];
    part({
      id: 'yag-cubugu', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[tube, M.celik], [handle, M.sari]]),
      detach: UP, explode: [0.15, 0.35, 0],
    });
  }

  // ───────────────────────── Motor takozları ─────────────────────────
  {
    // Sağ: hidrolik takoz (gövde sağ şasi kolunda), motor tarafı kolu silindir kapağına bağlı
    const at = [1.44, 0.79, -0.45];
    const mx = 1.48;
    const mz = -0.55;
    const arm = [S.tube([[1.376, 0.762, -0.265], [1.362, 0.8, -0.285], [1.375, 0.852, -0.322], [1.42, 0.855, -0.4], [1.465, 0.82, -0.5], [mx, 0.8, mz]], 0.016, { segments: 28, radial: 14 })];
    arm.push(boxAt(1.37, 1.39, 0.745, 0.79, -0.29, -0.255)); // bağlantı ayağı
    arm.push(latheZ([[0, -0.01], [0.04, -0.01], [0.04, 0.01], [0, 0.01]], 0, 0, 24).translate(0, 0, 0).rotateX(HALF).translate(mx, 0.79, mz));
    arm.push(latheZ([[0.032, -0.03], [0.047, -0.03], [0.047, 0.03], [0.032, 0.03], [0.032, -0.03]], 0, 0, 32).rotateX(HALF).translate(mx, 0.735, mz)); // hidrolik gövde
    arm.push(boxAt(mx - 0.06, mx + 0.06, 0.698, 0.706, mz - 0.05, mz + 0.05)); // şasi bağlantı plakası
    const rub = [cylY(0.032, 0.708, 0.776, mx, mz, 28)];
    part({
      id: 'motor-takozu-sag', info: 'motor-takozu', system: 'motor', variants: V.ICE, at,
      meshes: meshes(at, [[arm, M.aluminyum], [rub, M.kaucuk]]),
      detach: [0, 0.4, -0.1], explode: [0, 0.2, -0.3],
    });
  }
  {
    // Sol: şanzıman takozu (şanzıman üstü → sol şasi kolu)
    const at = [1.43, 0.63, 0.46];
    const x = 1.44;
    const br = [
      boxAt(x - 0.035, x + 0.035, 0.576, 0.628, 0.41, 0.47),
      boxAt(x - 0.04, x + 0.04, 0.668, 0.684, 0.4, 0.545),
      boxAt(x - 0.05, x + 0.05, 0.66, 0.69, 0.53, 0.545),
    ];
    for (const dz of [0.42, 0.46]) br.push(hexY(x, dz, 0.684, 0.692, 0.007));
    const rub = [rbox([x, 0.648, 0.44], [0.065, 0.038, 0.065], 0.01)];
    part({
      id: 'motor-takozu-sol', info: 'motor-takozu', system: 'motor', variants: V.ICE, at,
      meshes: meshes(at, [[br, M.aluminyum], [rub, M.kaucuk]]),
      detach: [0, 0.4, 0.1], explode: [0, 0.25, 0.3],
    });
  }
  {
    // Arka: tork çubuğu (motorun öne-arkaya devrilmesini sınırlar)
    const at = [1.2, 0.19, 0.17];
    const z = 0.17;
    const rod = [
      H.rod([1.32, 0.175, z], [1.08, 0.185, z], 0.011, 16),
      latheZ([[0.022, z - 0.014], [0.03, z - 0.014], [0.03, z + 0.014], [0.022, z + 0.014], [0.022, z - 0.014]], 1.32, 0.175, 24),
      latheZ([[0.028, z - 0.02], [0.037, z - 0.02], [0.037, z + 0.02], [0.028, z + 0.02], [0.028, z - 0.02]], 1.08, 0.185, 28),
      boxAt(1.3, 1.34, 0.196, 0.218, z - 0.03, z + 0.03), // diferansiyel yuvasına bağlantı
    ];
    const rub = [cylZ(0.022, z - 0.013, z + 0.013, 1.32, 0.175, 20), cylZ(0.028, z - 0.019, z + 0.019, 1.08, 0.185, 20)];
    part({
      id: 'motor-takozu-arka', info: 'motor-takozu', system: 'motor', variants: V.ICE, at,
      meshes: meshes(at, [[rod, M.aluminyum], [rub, M.kaucuk]]),
      detach: [0, -0.12, 0], explode: [-0.2, -0.1, 0],
    });
  }

  // ───────────────────────── Volan (çift kütleli) ─────────────────────────
  {
    const at = [kx, ky, 0.106];
    const [r0, r1] = E.halkaDisliZ;
    const prim = [
      latheZ([[0.03, 0.09], [0.133, 0.09], [0.133, 0.106], [0.11, 0.107], [0.03, 0.107], [0.03, 0.09]], kx, ky, 64),
      S.xf(S.gear({ teeth: 118, module: (2 * E.volanR) / 120, width: r1 - r0, bore: 0.126 }), { p: [kx, ky, (r0 + r1) / 2] }),
      S.xf(S.torus(0.1, 0.009, 10, 48), { p: [kx, ky, 0.106] }), // yay kanalı (yay sönümleyici)
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      prim.push(hexZ(kx + Math.cos(a) * 0.038, ky + Math.sin(a) * 0.038, 0.107, 0.112, 0.006));
    }
    const sec = [latheZ([[0.04, 0.109], [0.118, 0.109], [0.118, 0.122], [0.04, 0.122], [0.04, 0.109]], kx, ky, 64)];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      sec.push(cylZ(0.004, 0.122, 0.125, kx + Math.cos(a) * 0.112, ky + Math.sin(a) * 0.112, 10)); // baskı cıvatası pimleri
    }
    part({
      id: 'volan', system: 'motor', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[prim, M.celikKoyu], [sec, M.celik]]),
      detach: UP, explode: [0, 0.05, 0.14],
    });
  }

  // ───────────────────────── Alternatör (elektrik) ─────────────────────────
  {
    const [ax, ay, az] = D.alternatorKasnagi;
    const at = [ax, ay, -0.28];
    const prof = [[0, -0.347], [0.012, -0.347], [0.02, -0.344], [0.026, -0.336], [0.033, -0.304], [0.046, -0.297]];
    for (let i = 0; i < 8; i++) {
      const z = -0.294 + i * 0.01;
      prof.push([0.046, z], [0.049, z + 0.002], [0.049, z + 0.006], [0.046, z + 0.008]);
    }
    prof.push([0.046, -0.214], [0.04, -0.207], [0.02, -0.203], [0, -0.203]);
    const housing = [latheZ(prof, ax, ay, 40)];
    housing.push(boxAt(1.566, ax, 0.646, 0.658, -0.3, -0.285)); // bağlantı kulakları (bloğa)
    housing.push(boxAt(1.566, ax, 0.646, 0.658, -0.235, -0.22));
    housing.push(boxAt(ax - 0.02, ax + 0.02, 0.745, 0.756, -0.24, -0.225)); // ayar kulağı
    const pulley = [latheZ(H.polyVProfile(0.012, 0.0315, az - 0.012, az + 0.012, 6, 0.003), ax, ay, 40)];
    pulley.push(hexZ(ax, ay, az - 0.015, az - 0.012, 0.009));
    const steel = [cylZ(0.0035, -0.203, -0.19, ax + 0.025, ay - 0.012, 10), hexZ(ax + 0.025, ay - 0.012, -0.199, -0.195, 0.006)]; // B+ çıkış saplaması
    part({
      id: 'alternator', system: 'elektrik', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[housing, M.aluminyum], [pulley, M.celik, 'kasnak'], [steel, M.bakir]]),
      detach: UP, explode: [0.28, 0.05, -0.2],
    });
  }

  // ───────────────────────── Marş motoru (elektrik) ─────────────────────────
  {
    const [sx, sy] = E.marsPinyonu;
    const at = [sx, sy, 0.21];
    // pinyon dişlisi volan halka dişlisinin dış çevresinde: merkez uzaklığı ≈ 0.141 + 0.012
    const body = [latheZ([[0, 0.205], [0.038, 0.205], [0.038, 0.322], [0.032, 0.33], [0.008, 0.334], [0, 0.334]], sx, sy, 32)];
    for (let i = 0; i < 4; i++) body.push(cylZ(0.0395, 0.22 + i * 0.028, 0.224 + i * 0.028, sx, sy, 32)); // gövde bilezikleri
    const dir = [sx - D.krankX, sy - D.krankY];
    const dl = Math.hypot(dir[0], dir[1]);
    const sol = [sx + (dir[0] / dl) * 0.058, sy + (dir[1] / dl) * 0.058];
    const steel = [
      latheZ([[0, 0.212], [0.022, 0.212], [0.022, 0.3], [0.016, 0.306], [0, 0.306]], sol[0], sol[1], 24), // selenoid
      cylZ(0.0035, 0.306, 0.318, sol[0] + 0.01, sol[1], 10),
      cylZ(0.0035, 0.306, 0.318, sol[0] - 0.01, sol[1], 10),
      latheZ([[0, 0.1], [0.026, 0.1], [0.03, 0.125], [0.03, 0.19], [0.042, 0.19], [0.042, 0.205], [0, 0.205]], sx, sy, 28), // burun yuvası + flanş
      S.xf(S.gear({ teeth: 10, module: (2 * 0.0125) / 12, width: 0.011, bore: 0 }), { p: [sx, sy, (E.halkaDisliZ[0] + E.halkaDisliZ[1]) / 2] }),
    ];
    part({
      id: 'mars-motoru', system: 'elektrik', variants: V.ICE, at, group: 'sanziman-takimi',
      meshes: meshes(at, [[body, M.celikKoyu], [steel, M.celik]]),
      detach: [0, -0.25, 0.45], explode: [0.25, -0.1, 0.3],
    });
  }
}
