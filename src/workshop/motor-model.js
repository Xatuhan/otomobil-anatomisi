/**
 * Motor Atölyesi: kalıcı mıknatıslı senkron elektrik motoru (PMSM — Permanent Magnet Synchronous Motor).
 *
 * Çerçeve: orijin motor ekseninin ortası, mil ekseni X boyunca, çıkış tarafı +X, resolver tarafı −X.
 * Gövde, stator ve kapaklar +Z/+Y ön-üst bölgesinde (120°) kesitlidir; böylece stator olukları,
 * üç fazlı sargılar, V-düzenli gömülü K/G mıknatıslı rotor ve dönen manyetik alan oku net görünür.
 * Hareketli parçalar parça grubunun çocukları döndürülerek canlandırılır; söküm/patlatma bağımsızdır.
 */
import { Group, MeshStandardMaterial } from 'three';
import { createRegistry } from '../core/registry.js';
import { createContext } from '../models/context.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// ── Temel ölçüler (metre, tipik C segmenti EV çekiş motoru) ─────────
const POLE_PAIRS = 3; // 6 kutup (3 Kuzey + 3 Güney)
const SLOTS = 18; // kutup ve faz başına 1 oluk
const SLOT_PITCH = TAU / SLOTS; // 20°
const POLE0_ANG = 40 * DEG; // ilk Kuzey kutbunun başlangıç açısı (+Y'den +Z'ye)
const FIELD_LEAD = Math.PI / 2 / POLE_PAIRS; // 90° elektriksel = 30° mekanik önde

const CUT_START = 130 * DEG; // kapalı yayın başlangıcı (alt-ön)
const CUT_SPAN = 240 * DEG; // 12 tam oluk adımı (130° → 370°)
const CUT_END = CUT_START + CUT_SPAN;

const STACK_L = 0.156;
const HOUSING_L = 0.22;
const R_HOUSE_IN = 0.12;
const R_JACKET_IN = 0.126;
const R_JACKET_OUT = 0.134;
const R_HOUSE_OUT = 0.142;
const R_FIN_OUT = 0.151;
const R_STAT_OUT = 0.119;
const R_SLOT_OUT = 0.104;
const R_TIP = 0.0815;
const R_STAT_IN = 0.078;
const R_ROT_OUT = 0.076;
const R_ROT_IN = 0.024;

// Dönen manyetik alan oku için parlak turuncu malzeme
const FIELD_MAT = new MeshStandardMaterial({
  color: 0xff7a1a,
  emissive: 0xff5a0a,
  emissiveIntensity: 1.15,
  roughness: 0.35,
  metalness: 0.05,
});
FIELD_MAT.name = 'fx-manyetik-alan';

// ── Geometri yardımcıları ───────────────────────────────────────────
const pt = (r, phi) => [Math.cos(phi) * r, Math.sin(phi) * r];

function circ(r, cy = 0, cz = 0, n = 24, cw = false) {
  const a = [];
  for (let i = 0; i < n; i++) {
    const ang = ((cw ? -i : i) / n) * TAU;
    a.push([cy + Math.cos(ang) * r, cz + Math.sin(ang) * r]);
  }
  return a;
}

function arcRing(rIn, rOut, a0, a1, seg = 36) {
  const pts = [];
  for (let i = 0; i <= seg; i++) pts.push(pt(rOut, a0 + (i / seg) * (a1 - a0)));
  for (let i = seg; i >= 0; i--) pts.push(pt(rIn, a0 + (i / seg) * (a1 - a0)));
  return pts;
}

/** (y, z) düzlemindeki çokgeni X boyunca thick kalınlığında uzatır (X merkezi = x). */
function ext(S, pts, thick, x = 0, holes = [], bevel = 0) {
  const m = ([y, z]) => [-z, y];
  const g = S.extrudeProfile(pts.map(m), thick, {
    bevel,
    holes: holes.map((h) => h.map(m)),
    curveSegments: 8,
  });
  g.rotateY(Math.PI / 2);
  g.translate(x, 0, 0);
  return g;
}

/** X eksenli silindir (rTop: +X ucu, rBot: −X ucu). */
function xcyl(S, rTop, rBot, x0, x1, y = 0, z = 0, seg = 20) {
  const g = S.cyl(rTop, rBot, x1 - x0, seg);
  g.rotateZ(-Math.PI / 2);
  g.translate((x0 + x1) / 2, y, z);
  return g;
}

const zToX = (g) => g.rotateY(Math.PI / 2);

/** Döndürülmüş dikdörtgen (y, z) düzleminde; cw=true delikler için. */
function rectYZ(cy, cz, dirAng, hl, ht, cw = false) {
  const ux = Math.cos(dirAng);
  const uz = Math.sin(dirAng);
  const nx = -uz;
  const nz = ux;
  const ccw = [
    [cy - hl * ux - ht * nx, cz - hl * uz - ht * nz],
    [cy + hl * ux - ht * nx, cz + hl * uz - ht * nz],
    [cy + hl * ux + ht * nx, cz + hl * uz + ht * nz],
    [cy - hl * ux + ht * nx, cz - hl * uz + ht * nz],
  ];
  return cw ? ccw.reverse() : ccw;
}

export function buildMotor() {
  const registry = createRegistry();
  const root = new Group();
  root.name = 'elektrik-motoru-atolyesi';
  const ctx = createContext(registry, root);
  const { M, S } = ctx;
  const EV = ['ev'];

  const rel = (g, at) => g.translate(-at[0], -at[1], -at[2]);
  const mk = (g, mat, at, opts) => ctx.mesh(rel(g, at), mat, opts);
  const noPick = (m) => {
    m.userData.noEdges = true;
    m.raycast = () => {};
    return m;
  };
  const add = (def) => ctx.part(def);

  // ════════ 1. Motor gövdesi (soğutma ceketli, kesitli) ════════
  {
    const at = [0, 0, 0];
    const parts = [];
    // İç ve dış ceket cidarları (kesit yüzünde soğutma kanalı görünür)
    parts.push(ext(S, arcRing(R_HOUSE_IN, R_JACKET_IN, CUT_START, CUT_END, 40), HOUSING_L, 0));
    parts.push(ext(S, arcRing(R_JACKET_OUT, R_HOUSE_OUT, CUT_START, CUT_END, 40), HOUSING_L, 0));
    // Su ceketi ayırıcı bölmeleri (4 dairesel soğutma kanalı oluşturur)
    for (const x of [-0.106, -0.053, 0, 0.053, 0.106]) {
      parts.push(ext(S, arcRing(R_JACKET_IN - 0.0005, R_JACKET_OUT + 0.0005, CUT_START, CUT_END, 36), 0.008, x));
    }
    // Dış soğutma kanatçıkları
    for (let i = 0; i < 9; i++) {
      const x = -0.088 + (i / 8) * 0.176;
      parts.push(ext(S, arcRing(R_HOUSE_OUT - 0.0005, R_FIN_OUT, CUT_START, CUT_END, 36), 0.0055, x));
    }
    // Ön ve arka kapak flanşları + cıvata kulakları
    for (const side of [-1, 1]) {
      const xf = side * (HOUSING_L / 2 - 0.0045);
      parts.push(ext(S, arcRing(R_HOUSE_OUT - 0.001, R_FIN_OUT + 0.003, CUT_START, CUT_END, 36), 0.009, xf));
      for (let k = 0; k < 6; k++) {
        const ang = CUT_START + 16 * DEG + (k / 5) * (CUT_SPAN - 32 * DEG);
        const [by, bz] = pt(R_FIN_OUT + 0.005, ang);
        parts.push(xcyl(S, 0.0085, 0.0085, xf - 0.006, xf + 0.006, by, bz, 12));
      }
    }
    // Alt montaj ayakları (sehpa tabanı)
    for (const x of [-0.07, 0.07]) {
      parts.push(S.xf(S.box(0.036, 0.022, 0.12), { p: [x, -R_FIN_OUT + 0.003, -0.01] }));
    }
    // Üst-arka yüksek gerilim klemens kutusu (3 faz bağlantı girişi)
    const boxAng = 305 * DEG;
    const [ty, tz] = pt(R_HOUSE_OUT + 0.016, boxAng);
    parts.push(S.xf(S.roundedBox(0.082, 0.036, 0.056, 0.005, 2), { p: [0, ty, tz], r: [boxAng, 0, 0] }));
    // 3 turuncu yüksek gerilim kablo rakoru
    const glands = [];
    for (const dx of [-0.022, 0, 0.022]) {
      const [gy, gz] = pt(R_HOUSE_OUT + 0.042, boxAng);
      glands.push(S.xf(S.cyl(0.0085, 0.0095, 0.024, 14), { p: [dx, gy, gz], r: [boxAng, 0, 0] }));
    }
    add({
      id: 'motor-govdesi',
      system: 'ev',
      variants: EV,
      at,
      meshes: [mk(S.merge(parts), M.aluminyum, at), mk(S.merge(glands), M.yuksekGerilim, at)],
      detach: [0, 0, -0.45],
      explode: [0, 0, -0.14],
      group: 'govde-takimi',
    });
  }

  // ════════ 2. Stator çekirdeği (oluklu silisli sac paket, kesitli) ════════
  {
    const at = [0, 0, 0];
    const poly = [];
    const outerSegs = 48;
    for (let i = 0; i <= outerSegs; i++) {
      poly.push(pt(R_STAT_OUT, CUT_START + (i / outerSegs) * CUT_SPAN));
    }
    // İç diş ve yarı kapalı oluk profili (12 oluk, CUT_END → CUT_START)
    const visibleSlots = Math.round(CUT_SPAN / SLOT_PITCH);
    for (let i = visibleSlots - 1; i >= 0; i--) {
      const a0 = CUT_START + i * SLOT_PITCH;
      const a1 = a0 + SLOT_PITCH;
      if (i === visibleSlots - 1) poly.push(pt(R_STAT_IN, a1));
      poly.push(
        pt(R_STAT_IN, a0 + 0.7 * SLOT_PITCH),
        pt(R_TIP, a0 + 0.73 * SLOT_PITCH),
        pt(R_SLOT_OUT, a0 + 0.73 * SLOT_PITCH),
        pt(R_SLOT_OUT, a0 + 0.27 * SLOT_PITCH),
        pt(R_TIP, a0 + 0.27 * SLOT_PITCH),
        pt(R_STAT_IN, a0 + 0.3 * SLOT_PITCH),
        pt(R_STAT_IN, a0),
      );
    }
    const core = ext(S, poly, STACK_L, 0, [], 0);
    add({
      id: 'stator',
      system: 'ev',
      variants: EV,
      at,
      meshes: [mk(core, M.celikKoyu, at)],
      detach: [0, 0.35, -0.25],
      explode: [0, 0.08, -0.08],
      group: 'stator-takimi',
    });
  }

  // ════════ 3. Üç fazlı stator sargıları (U / V / W) ════════
  {
    const at = [0, 0, 0];
    const copperBars = [];
    const phaseGeos = [[], [], []]; // 0: U (kırmızı), 1: V (sarı), 2: W (mavi)
    const phaseMats = [M.kirmizi, M.sari, M.mavi];
    const phaseR = [0.0865, 0.0925, 0.0985];
    const phasePeakX = [0.098, 0.101, 0.104];
    const visibleSlots = Math.round(CUT_SPAN / SLOT_PITCH);

    // Oluk içi bakır iletken demetleri
    for (let i = 0; i < visibleSlots; i++) {
      const a0 = CUT_START + i * SLOT_PITCH;
      const sc = a0 + 0.5 * SLOT_PITCH;
      const slotPoly = [
        pt(0.0835, a0 + 0.32 * SLOT_PITCH),
        pt(0.1025, a0 + 0.32 * SLOT_PITCH),
        pt(0.1025, a0 + 0.68 * SLOT_PITCH),
        pt(0.0835, a0 + 0.68 * SLOT_PITCH),
      ];
      copperBars.push(ext(S, slotPoly, STACK_L + 0.008, 0, [], 0));
      // Oluk çıkışında faz renkli yalıtım manşonu
      const pIdx = i % 3;
      const [sy, sz] = pt(phaseR[pIdx], sc);
      for (const side of [-1, 1]) {
        phaseGeos[pIdx].push(xcyl(S, 0.0052, 0.0052, side * (STACK_L / 2 + 0.001), side * (STACK_L / 2 + 0.009), sy, sz, 10));
      }
    }

    // Üç faz sargı başları (kutup adımı = 3 oluk = 60°, i → i+3)
    for (let i = 0; i < visibleSlots - 3; i++) {
      const pIdx = i % 3;
      const aA = CUT_START + (i + 0.5) * SLOT_PITCH;
      const aB = CUT_START + (i + 3.5) * SLOT_PITCH;
      const rLoop = phaseR[pIdx];
      const xPeak = phasePeakX[pIdx];
      for (const side of [-1, 1]) {
        const xBase = side * (STACK_L / 2 + 0.003);
        const xMid = side * xPeak;
        const pts = [];
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          const ang = aA + t * (aB - aA);
          const x = xBase + (xMid - xBase) * Math.sin(Math.PI * t);
          const [y, z] = pt(rLoop, ang);
          pts.push([x, y, z]);
        }
        phaseGeos[pIdx].push(S.tube(pts, 0.0042, { segments: 14, radial: 7 }));
      }
    }

    // Klemens kutusuna çıkan üç faz besleme barası (arka-üst)
    const boxAng = 305 * DEG;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      const dx = (pIdx - 1) * 0.022;
      const [y0, z0] = pt(phaseR[pIdx], boxAng + (pIdx - 1) * 0.08);
      const [y1, z1] = pt(R_HOUSE_OUT + 0.012, boxAng);
      phaseGeos[pIdx].push(
        S.tube(
          [
            [-STACK_L / 2 - 0.015, y0, z0],
            [dx, (y0 + y1) / 2, (z0 + z1) / 2],
            [dx, y1, z1],
          ],
          0.0034,
          { segments: 10, radial: 6 },
        ),
      );
    }

    add({
      id: 'stator-sargilari',
      system: 'ev',
      variants: EV,
      at,
      meshes: [
        mk(S.merge(copperBars), M.bakir, at),
        ...phaseGeos.map((gs, idx) => mk(S.merge(gs), phaseMats[idx], at)),
      ],
      detach: [0, 0.42, 0.2],
      explode: [0, 0.16, 0.06],
      group: 'stator-takimi',
    });
  }

  // ════════ 4. Rotor (V-düzenli gömülü K/G kalıcı mıknatıslar) ════════
  const rotorSpin = new Group();
  rotorSpin.name = 'rotor-donen';
  {
    const at = [0, 0, 0];
    const outer = circ(R_ROT_OUT, 0, 0, 48, false);
    const holes = [circ(R_ROT_IN, 0, 0, 24, true)];
    const northGeos = [];
    const southGeos = [];
    const poleCount = POLE_PAIRS * 2;
    const polePitch = TAU / poleCount;

    for (let p = 0; p < poleCount; p++) {
      const pa = POLE0_ANG + p * polePitch;
      const isNorth = p % 2 === 0;
      const target = isNorth ? northGeos : southGeos;
      // V-düzenli iki mıknatıs çubuğu + rotor sacındaki yuvaları
      for (const side of [-1, 1]) {
        const ca = pa + side * 12.5 * DEG;
        const [cy, cz] = pt(0.0565, ca);
        const dirAng = pa + Math.PI / 2 - side * 22 * DEG;
        holes.push(rectYZ(cy, cz, dirAng, 0.0105, 0.0033, true));
        target.push(ext(S, rectYZ(cy, cz, dirAng, 0.01, 0.0028, false), STACK_L + 0.002, 0, [], 0));
      }
      // Dış yüzey kutup şeridi (hava aralığından K/G kutuplarını net gösterir)
      target.push(ext(S, arcRing(R_ROT_OUT + 0.0001, R_ROT_OUT + 0.0007, pa - 13 * DEG, pa + 13 * DEG, 8), STACK_L - 0.006, 0, [], 0));
      // Kutuplar arasında soğutma/hafifletme delikleri
      const [hy, hz] = pt(0.036, pa + polePitch / 2);
      holes.push(circ(0.006, hy, hz, 12, true));
    }

    const coreGeo = ext(S, outer, STACK_L - 0.002, 0, holes, 0);
    rotorSpin.add(
      ctx.mesh(coreGeo, M.celik),
      ctx.mesh(S.merge(northGeos), M.kirmizi),
      ctx.mesh(S.merge(southGeos), M.mavi),
    );
    add({
      id: 'rotor',
      system: 'ev',
      variants: EV,
      at,
      meshes: [rotorSpin],
      detach: [0.48, 0, 0],
      explode: [0.18, 0, 0],
      group: 'rotor-takimi',
    });
  }

  // ════════ 5. Motor mili (freze dişli çelik çıkış mili) ════════
  let shaftMesh;
  {
    const at = [0, 0, 0];
    const prof = [
      [0, -0.172],
      [0.015, -0.172],
      [0.015, -0.132],
      [0.02, -0.132],
      [0.02, -0.098],
      [0.0235, -0.098],
      [0.0235, 0.098],
      [0.02, 0.098],
      [0.02, 0.132],
      [0.018, 0.132],
      [0.018, 0.164],
      [0.0145, 0.164],
      [0.0145, 0.214],
      [0, 0.214],
    ];
    const shaftBody = S.lathe(prof, 24);
    shaftBody.rotateZ(-Math.PI / 2); // +Y → +X
    const spline = zToX(S.gear({ teeth: 16, module: 0.00195, width: 0.046 })).translate(0.189, 0, 0);
    shaftMesh = mk(S.merge([shaftBody, spline]), M.celik, at);
    add({
      id: 'motor-mili',
      system: 'ev',
      variants: EV,
      at,
      meshes: [shaftMesh],
      detach: [0.58, 0, 0],
      explode: [0.34, 0, 0],
      group: 'rotor-takimi',
    });
  }

  // ════════ 6. Ön ve arka rulmanlar (info: rulman) ════════
  const bearingCages = [];
  for (const [id, xPos, sign] of [
    ['rulman-on', 0.116, 1],
    ['rulman-arka', -0.116, -1],
  ]) {
    const at = [xPos, 0, 0];
    const innerRace = zToX(S.disc({ outer: 0.0265, inner: 0.0205, thickness: 0.018, segments: 28 }));
    const outerRace = zToX(S.disc({ outer: 0.045, inner: 0.0385, thickness: 0.018, segments: 32 }));
    const balls = [];
    const nBalls = 10;
    for (let i = 0; i < nBalls; i++) {
      const a = (i / nBalls) * TAU;
      const [by, bz] = pt(0.0325, a);
      balls.push(S.xf(S.sphere(0.0055, 10, 8), { p: [0, by, bz] }));
    }
    balls.push(zToX(S.torus(0.0325, 0.0014, 6, 24)));
    const cageMesh = ctx.mesh(S.merge(balls), M.krom);
    bearingCages.push(cageMesh);
    add({
      id,
      info: 'rulman',
      system: 'ev',
      variants: EV,
      at,
      meshes: [ctx.mesh(S.merge([innerRace, outerRace]), M.celikKoyu), cageMesh],
      detach: [sign * 0.38, 0, 0],
      explode: [sign * 0.24, 0, 0],
      group: 'rotor-takimi',
    });
  }

  // ════════ 7. Resolver (rotor konum algılayıcısı) ════════
  let reluctorMesh;
  {
    const at = [-0.155, 0, 0];
    // 3 loblu (3X değişken relüktanslı) dönen hedef disk
    const lobePts = [];
    const nLobe = 48;
    for (let i = 0; i < nLobe; i++) {
      const a = (i / nLobe) * TAU;
      const r = 0.025 + 0.0045 * Math.cos(POLE_PAIRS * (a - POLE0_ANG));
      lobePts.push(pt(r, a));
    }
    reluctorMesh = ctx.mesh(ext(S, lobePts, 0.012, 0, [circ(0.0155, 0, 0, 18, true)], 0), M.celik);

    // Sabit okuyucu stator halkası + 12 algılama bobini
    const statorRing = zToX(S.disc({ outer: 0.046, inner: 0.0335, thickness: 0.015, segments: 28 }));
    const connector = S.xf(S.box(0.016, 0.018, 0.014), { p: [-0.004, 0.049, -0.012] });
    const coils = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const [cy, cz] = pt(0.0365, a);
      coils.push(S.xf(S.cyl(0.0036, 0.0036, 0.007, 8), { p: [0, cy, cz], r: [a, 0, 0] }));
    }
    add({
      id: 'resolver',
      system: 'ev',
      variants: EV,
      at,
      meshes: [reluctorMesh, ctx.mesh(S.merge([statorRing, connector]), M.plastik), ctx.mesh(S.merge(coils), M.bakir)],
      detach: [-0.46, 0, 0],
      explode: [-0.36, 0, 0],
      group: 'sensor-takimi',
    });
  }

  // ════════ 8. Ön ve arka motor kapakları (info: motor-kapagi, kesitli) ════════
  for (const [id, sign] of [
    ['on-kapak', 1],
    ['arka-kapak', -1],
  ]) {
    const at = [sign * 0.118, 0, 0];
    const parts = [];
    const plateX = sign * 0.116;
    // Kesitli kapak diski (1 mm boşlukla gövdeden ayrılır)
    parts.push(ext(S, arcRing(0.046, R_FIN_OUT + 0.002, CUT_START, CUT_END, 36), 0.009, plateX));
    // Rulman yatağı kovanı
    parts.push(ext(S, arcRing(0.0455, 0.0565, CUT_START, CUT_END, 28), 0.021, sign * 0.1175));
    // Radyal takviye nervürleri
    for (let k = 0; k < 5; k++) {
      const a = CUT_START + 22 * DEG + (k / 4) * (CUT_SPAN - 44 * DEG);
      const [cy, cz] = pt(0.098, a);
      parts.push(ext(S, rectYZ(cy, cz, a, 0.044, 0.0035, false), 0.007, sign * 0.1235));
    }
    // Kapak cıvata kulakları ve altıgen cıvata başları
    for (let k = 0; k < 6; k++) {
      const ang = CUT_START + 16 * DEG + (k / 5) * (CUT_SPAN - 32 * DEG);
      const [by, bz] = pt(R_FIN_OUT + 0.005, ang);
      parts.push(xcyl(S, 0.0085, 0.0085, plateX - 0.0045, plateX + 0.0045, by, bz, 12));
      const bx0 = sign > 0 ? plateX + 0.0045 : plateX - 0.0105;
      parts.push(xcyl(S, 0.005, 0.005, bx0, bx0 + 0.006, by, bz, 6));
    }
    // Arka kapakta resolver koruma bileziği (kesitli)
    if (sign < 0) {
      parts.push(ext(S, arcRing(0.0485, 0.055, CUT_START, CUT_END, 24), 0.036, -0.147));
    }
    add({
      id,
      info: 'motor-kapagi',
      system: 'ev',
      variants: EV,
      at,
      meshes: [mk(S.merge(parts), M.aluminyum, at)],
      detach: [sign * 0.44, 0, 0],
      explode: [sign * 0.3, 0, 0],
      group: 'govde-takimi',
    });
  }

  // ════════ 9. Dönen manyetik alan göstergesi (parlak turuncu 3B ok) ════════
  const fieldArrow = (() => {
    const xArrow = 0.091;
    // Radyal ok gövdesi (+Y yönünde inşa edilir; setAngle ile döndürülür)
    const shaft = S.xf(S.cyl(0.0042, 0.0042, 0.034, 12), { p: [xArrow, 0.045, 0] });
    const head = S.xf(S.cyl(0.0004, 0.0105, 0.017, 14), { p: [xArrow, 0.0705, 0] });
    // Dönme yönünü gösteren teğetsel çekme yayı
    const arcPts = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * 28 * DEG;
      const [ay, az] = pt(0.055, a);
      arcPts.push([xArrow, ay, az]);
    }
    const arc = S.tube(arcPts, 0.0026, { segments: 10, radial: 6 });
    const [ty, tz] = pt(0.055, 30 * DEG);
    const arcHead = S.xf(S.cyl(0.0004, 0.006, 0.011, 10), { p: [xArrow, ty, tz], r: [30 * DEG + Math.PI / 2, 0, 0] });
    const m = noPick(ctx.mesh(S.merge([shaft, head, arc, arcHead]), FIELD_MAT));
    m.name = 'manyetik-alan-oku';
    root.add(m);
    return m;
  })();

  // ════════ Hareket ════════
  function setAngle(rad) {
    const a = Number.isFinite(rad) ? rad : 0;
    rotorSpin.rotation.x = a;
    shaftMesh.rotation.x = a;
    reluctorMesh.rotation.x = a;
    for (const cage of bearingCages) cage.rotation.x = a * 0.5;
    fieldArrow.rotation.x = POLE0_ANG + a + FIELD_LEAD;
  }
  setAngle(0);

  return { root, registry, setAngle, parts: registry.all() };
}
