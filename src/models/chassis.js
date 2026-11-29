/**
 * Şasi ve süspansiyon: ön alt şasi, önde McPherson kuleli bağımsız süspansiyon
 * (amortisör + yay, L salıncak, rotil, aks taşıyıcı, viraj demiri),
 * arkada torsiyon kirişli yarı bağımsız süspansiyon (torsiyon kirişi, ayrı amortisör ve yaylar).
 */
import { Matrix4, Quaternion, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);
const X_AXIS = new Vector3(1, 0, 0);
const ONE = new Vector3(1, 1, 1);

/** Yerel bağlantı sabitleri (dims.js tabanlı). */
const SUBFRAME_AT = [1.36, 0.24, 0];
const STRUT_TOP_Z = 0.58;
const KNUCKLE_Z = 0.655;
const STRUT_BOT_Y = 0.405;
const STRUT_BOT_Z = 0.65;
const BALL_JOINT_Y = 0.225;
const BALL_JOINT_Z = 0.645;
const REAR_SPRING_X = -1.26;
const REAR_SPRING_Z = 0.52;
const REAR_DAMPER_BOT = [-1.36, 0.26, 0.58];
const REAR_DAMPER_TOP = [-1.30, 0.72, 0.53];

/** İki 3B nokta arasına yönlendirilmiş silindir yerleştirir. */
function cylBetween(S, a, b, rTop, rBot = rTop, seg = 14) {
  const va = new Vector3(...a);
  const vb = new Vector3(...b);
  const diff = vb.clone().sub(va);
  const len = diff.length();
  if (len < 1e-6) return null;
  const dir = diff.clone().divideScalar(len);
  const q = new Quaternion();
  if (dir.y < -0.9999) q.setFromAxisAngle(X_AXIS, Math.PI);
  else q.setFromUnitVectors(UP, dir);
  const mid = va.clone().add(vb).multiplyScalar(0.5);
  const geo = S.cyl(rTop, rBot, len, seg);
  geo.applyMatrix4(new Matrix4().compose(mid, q, ONE));
  return geo;
}

/** Ön alt şasi (H/U çevre çerçevesi + burç kuleleri + salıncak/kremayer kulakları). */
function buildSubframeGeo(S) {
  const parts = [];
  // Ana arka travers (kremayer ve arka salıncak bağlantıları)
  parts.push(S.xf(S.roundedBox(0.115, 0.044, 0.78, 0.008), { p: [-0.22, 0, 0] }));
  // Ön radyatör/beşik traversi
  parts.push(S.xf(S.roundedBox(0.055, 0.036, 0.74, 0.006), { p: [0.34, 0.025, 0] }));
  // Orta takviye köprüsü (alt motor takozu yuvası)
  parts.push(S.xf(S.roundedBox(0.11, 0.04, 0.09, 0.006), { p: [-0.21, -0.008, 0.03] }));

  for (const side of [1, -1]) {
    // Yan boyuna şasi kolları (kıvrımlı boru profil)
    parts.push(
      S.tube(
        [
          [-0.32, 0.008, side * 0.40],
          [-0.20, 0.0, side * 0.38],
          [0.04, -0.005, side * 0.36],
          [0.24, 0.015, side * 0.37],
          [0.36, 0.028, side * 0.36],
        ],
        0.023,
        { segments: 20, radial: 8 },
      ),
    );
    // Köşe takviye plakaları
    parts.push(S.xf(S.roundedBox(0.16, 0.032, 0.075, 0.006), { p: [-0.24, 0.002, side * 0.35] }));
    parts.push(S.xf(S.roundedBox(0.12, 0.032, 0.068, 0.006), { p: [0.04, -0.006, side * 0.35] }));
    // Gövdeye bağlanan 4 kauçuk burç kulesi (flanşlı)
    for (const [bx, by, bz] of [
      [-0.32, 0.015, side * 0.40],
      [0.34, 0.035, side * 0.36],
    ]) {
      parts.push(S.xf(S.cyl(0.026, 0.028, 0.068, 16), { p: [bx, by, bz] }));
      parts.push(S.xf(S.cyl(0.035, 0.035, 0.008, 16), { p: [bx, by + 0.032, bz] }));
      parts.push(S.xf(S.cyl(0.035, 0.035, 0.008, 16), { p: [bx, by - 0.032, bz] }));
    }
    // Ön salıncak yatay burç çatalı
    parts.push(S.xf(S.box(0.062, 0.046, 0.012), { p: [0.04, -0.01, side * 0.39] }));
    parts.push(S.xf(S.box(0.062, 0.046, 0.012), { p: [0.04, -0.01, side * 0.32] }));
    // Kremayer bağlantı dikmeleri
    parts.push(S.xf(S.cyl(0.016, 0.018, 0.052, 12), { p: [-0.18, 0.045, side * 0.22] }));
  }
  return S.merge(parts);
}

/** McPherson ön amortisör gövde + tablalar + üst takoz (kendi ekseni Y boyunca). */
function buildFrontStrutBodyGeo(S, side, len) {
  const half = len / 2;
  const parts = [];
  // Alt amortisör kovanı
  parts.push(S.xf(S.cyl(0.025, 0.026, 0.23, 20), { p: [0, -half + 0.125, 0] }));
  // Aks taşıyıcı bağlantı çatalı (çift kulak + 2 cıvata)
  parts.push(S.xf(S.roundedBox(0.042, 0.062, 0.010, 0.002), { p: [0, -half + 0.025, 0.019] }));
  parts.push(S.xf(S.roundedBox(0.042, 0.062, 0.010, 0.002), { p: [0, -half + 0.025, -0.019] }));
  parts.push(S.xf(S.cyl(0.007, 0.007, 0.056, 6), { r: [Math.PI / 2, 0, 0], p: [0.008, -half + 0.014, 0] }));
  parts.push(S.xf(S.cyl(0.007, 0.007, 0.056, 6), { r: [Math.PI / 2, 0, 0], p: [0.008, -half + 0.042, 0] }));
  // Viraj demiri bağlantı kulağı
  parts.push(S.xf(S.roundedBox(0.026, 0.028, 0.014, 0.002), { p: [-0.028, -half + 0.088, -side * 0.024] }));
  // Alt yay tablası (konik çanak)
  parts.push(
    S.xf(
      S.lathe(
        [
          [0.026, -0.014],
          [0.056, -0.008],
          [0.080, 0.0],
          [0.082, 0.014],
          [0.074, 0.014],
          [0.072, 0.004],
          [0.026, 0.002],
        ],
        28,
      ),
      { p: [0, -0.046, 0] },
    ),
  );
  // Körük (toz koruyucu)
  parts.push(S.xf(S.ribbedCylinder({ r: 0.021, h: 0.115, ribs: 7, depth: 0.004 }), { p: [0, 0.065, 0] }));
  // Üst yay tablası
  parts.push(
    S.xf(
      S.lathe(
        [
          [0.022, 0.0],
          [0.074, 0.0],
          [0.080, -0.012],
          [0.080, 0.006],
          [0.045, 0.014],
          [0.022, 0.014],
        ],
        28,
      ),
      { p: [0, 0.184, 0] },
    ),
  );
  // Üst amortisör takozu ve 3 kule saplaması
  parts.push(S.xf(S.cyl(0.062, 0.066, 0.028, 24), { p: [0, half - 0.016, 0] }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    parts.push(
      S.xf(S.cyl(0.0055, 0.0055, 0.022, 6), {
        p: [Math.cos(a) * 0.046, half + 0.004, Math.sin(a) * 0.046],
      }),
    );
  }
  return S.merge(parts);
}

/** McPherson helezon yayı + krom piston mili. */
function buildFrontStrutSpringGeo(S, len) {
  const half = len / 2;
  const spring = S.xf(S.coilSpring({ radius: 0.066, wire: 0.013, turns: 5.5, length: 0.222, radial: 8 }), {
    p: [0, -0.040, 0],
  });
  const rod = S.xf(S.cyl(0.011, 0.011, 0.19, 14), { p: [0, 0.12, 0] });
  const topNut = S.xf(S.cyl(0.014, 0.014, 0.012, 6), { p: [0, half + 0.004, 0] });
  return S.merge([spring, rod, topNut]);
}

/** L tipi ön alt salıncak (burç yuvaları ve hafifletme boşluklu pres/döküm gövde). */
function buildControlArmGeo(S, side) {
  // Yerel merkez [1.28, 0.225, side*0.48]
  // Ön burç: [+0.12, +0.005, -side*0.12], arka burç: [-0.16, +0.005, -side*0.12], rotil ucu: [+0.04, -0.008, +side*0.165]
  const pts = [
    [0.145, -0.135],
    [0.145, -0.095],
    [0.075, 0.168],
    [0.012, 0.172],
    [-0.035, 0.045],
    [-0.135, -0.092],
    [-0.185, -0.105],
    [-0.185, -0.145],
    [-0.115, -0.145],
    [0.02, -0.055],
    [0.095, -0.135],
  ];
  const hole = [
    [0.058, -0.025],
    [0.032, 0.068],
    [-0.025, -0.015],
  ];
  // side > 0 için z = +y (extrude XY → rotateX(PI/2) y→+z); side < 0 için z = -y (rotateX(-PI/2) y→-z)
  const plate = S.extrudeProfile(pts, 0.022, { bevel: 0.003, holes: [hole], curveSegments: 8 });
  S.xf(plate, { r: [side > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0] });

  const parts = [
    plate,
    // Ön yatay burç kovanı (eksen X)
    S.xf(S.cyl(0.022, 0.022, 0.056, 16), { r: [0, 0, Math.PI / 2], p: [0.12, 0.004, -side * 0.12] }),
    // Arka dikey konfor burcu (eksen Y)
    S.xf(S.cyl(0.028, 0.028, 0.052, 18), { p: [-0.16, 0.004, -side * 0.12] }),
    // Dış rotil bağlantı flanşı ve 3 perçin başı
    S.xf(S.cyl(0.024, 0.026, 0.018, 16), { p: [0.04, -0.006, side * 0.165] }),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    parts.push(
      S.xf(S.cyl(0.0045, 0.0045, 0.026, 6), {
        p: [0.04 + Math.cos(a) * 0.016, -0.004, side * 0.165 + Math.sin(a) * 0.016],
      }),
    );
  }
  return S.merge(parts);
}

/** Alt rotil (küresel mafsal + körük + konik saplama + somun). */
function buildBallJointGeo(S) {
  const parts = [
    S.lathe(
      [
        [0.0, -0.018],
        [0.018, -0.018],
        [0.021, -0.008],
        [0.026, -0.004],
        [0.026, 0.003],
        [0.019, 0.005],
        [0.021, 0.012],
        [0.015, 0.018],
        [0.010, 0.024],
        [0.008, 0.040],
        [0.0, 0.042],
      ],
      20,
    ),
    S.xf(S.cyl(0.012, 0.012, 0.009, 6), { p: [0, 0.036, 0] }),
  ];
  return S.merge(parts);
}

/** Aks taşıyıcı / direksiyon mafsalı (rulman yuvası, amortisör kulağı, rot kolu, kaliper kulakları). */
function buildKnuckleGeo(S, side) {
  // Yerel merkez [1.32, 0.316, side * 0.655]
  const parts = [
    // Merkezi rulman yuvası (göbek rulmanı r=0.042 çevresinde)
    S.disc({ outer: 0.056, inner: 0.041, thickness: 0.046, segments: 28 }),
    // Üst amortisör bağlantı kolu → [0, +0.092, -side*0.005]
    cylBetween(S, [0, 0.044, 0], [0, 0.092, -side * 0.005], 0.018, 0.022, 14),
    S.xf(S.roundedBox(0.032, 0.048, 0.026, 0.004), { p: [0, 0.088, -side * 0.005] }),
    // Alt rotil yuvası kolu → [0, -0.072, -side*0.010]
    cylBetween(S, [0, -0.044, 0], [0, -0.072, -side * 0.010], 0.017, 0.021, 14),
    S.xf(S.cyl(0.020, 0.020, 0.022, 16), { p: [0, -0.072, -side * 0.010] }),
    // Direksiyon rot kolu → [-0.12, +0.019, -side*0.035] (dünya [1.20, 0.335, side*0.62])
    cylBetween(S, [-0.036, 0.008, -side * 0.008], [-0.12, 0.019, -side * 0.035], 0.012, 0.017, 12),
    S.xf(S.cyl(0.016, 0.016, 0.020, 14), { p: [-0.12, 0.019, -side * 0.035] }),
    // Üst ve alt fren kaliperi taşıyıcı kulakları
    cylBetween(S, [-0.038, 0.030, side * 0.004], [-0.084, 0.064, side * 0.008], 0.013, 0.015, 12),
    cylBetween(S, [-0.038, -0.030, side * 0.004], [-0.084, -0.064, side * 0.008], 0.013, 0.015, 12),
    S.xf(S.cyl(0.015, 0.015, 0.022, 12), { r: [Math.PI / 2, 0, 0], p: [-0.084, 0.064, side * 0.008] }),
    S.xf(S.cyl(0.015, 0.015, 0.022, 12), { r: [Math.PI / 2, 0, 0], p: [-0.084, -0.064, side * 0.008] }),
  ];
  return S.merge(parts);
}

/** Viraj demiri + alt şasi burç kelepçeleri + iki dikey bağlantı çubuğu (Z rot). */
function buildAntiRollBarGeo(S) {
  // Yerel merkez [1.20, 0.32, 0]
  const pts = [
    [0.07, -0.04, -0.56],
    [0.02, -0.042, -0.50],
    [-0.05, -0.048, -0.42],
    [-0.06, -0.052, -0.22],
    [-0.06, -0.052, 0.22],
    [-0.05, -0.048, 0.42],
    [0.02, -0.042, 0.50],
    [0.07, -0.04, 0.56],
  ];
  const parts = [S.tube(pts, 0.0115, { segments: 36, radial: 8 })];
  for (const side of [1, -1]) {
    // Alt şasiye sabitleyen kauçuk burç ve D kelepçe
    parts.push(S.xf(S.roundedBox(0.040, 0.036, 0.038, 0.006), { p: [-0.056, -0.050, side * 0.34] }));
    // Dikey Z-rot çubuğu (viraj demiri ucundan amortisör kulağına)
    const bot = [0.07, -0.04, side * 0.56];
    const top = [0.095, 0.165, side * 0.60];
    parts.push(cylBetween(S, bot, top, 0.006, 0.006, 10));
    parts.push(S.xf(S.cyl(0.012, 0.012, 0.018, 12), { r: [Math.PI / 2, 0, 0], p: bot }));
    parts.push(S.xf(S.cyl(0.012, 0.012, 0.018, 12), { r: [Math.PI / 2, 0, 0], p: top }));
  }
  return S.merge(parts);
}

/** Arka torsiyon kirişi (ters U profilli burulma kirişi + salıncak kolları + yay/amortisör yuvaları + dingil flanşları). */
function buildTorsionBeamGeo(S, D) {
  // Yerel merkez [-1.18, 0.29, 0]
  const pivotX = D.arkaKirisPivotX - -1.18; // +0.20
  const axleX = D.arkaAksX - -1.18; // -0.14
  const parts = [];

  // Ters U kesitli burulma kirişi (Z boyunca ±0.56)
  const uProf = [
    [-0.036, -0.030],
    [-0.036, 0.032],
    [0.036, 0.032],
    [0.036, -0.030],
    [0.024, -0.030],
    [0.024, 0.020],
    [-0.024, 0.020],
    [-0.024, -0.030],
  ];
  parts.push(S.xf(S.extrudeProfile(uProf, 1.12, { bevel: 0.002 }), { p: [0.02, -0.025, 0] }));

  for (const side of [1, -1]) {
    // Arka salıncak kolu (pivot → arka aks flanşı)
    parts.push(
      S.tube(
        [
          [pivotX, -0.005, side * 0.57],
          [0.06, -0.018, side * 0.575],
          [-0.06, -0.004, side * 0.60],
          [axleX, 0.026, side * 0.632],
        ],
        0.026,
        { segments: 18, radial: 8 },
      ),
    );
    // Köşe takviye plakası (kiriş-kol birleşimi)
    parts.push(S.xf(S.roundedBox(0.11, 0.048, 0.08, 0.006), { p: [0.02, -0.018, side * 0.54] }));
    // Gövde pivot burç kovanı (x = D.arkaKirisPivotX = -0.98, y = 0.285 > EV batarya yMax 0.25)
    parts.push(S.xf(S.cyl(0.030, 0.030, 0.072, 18), { r: [Math.PI / 2, 0, 0], p: [pivotX, -0.005, side * 0.57] }));
    // Alt yay oturağı (REAR_SPRING_X = -1.26 → yerel -0.08, z = ±0.52)
    parts.push(S.xf(S.cyl(0.064, 0.056, 0.016, 20), { p: [REAR_SPRING_X + 1.18, -0.016, side * REAR_SPRING_Z] }));
    parts.push(S.xf(S.cyl(0.022, 0.026, 0.032, 14), { p: [REAR_SPRING_X + 1.18, 0.004, side * REAR_SPRING_Z] }));
    // Alt amortisör bağlantı çatalı ([-1.36, 0.26, ±0.58] → yerel [-0.18, -0.03, ±0.58])
    parts.push(S.xf(S.roundedBox(0.042, 0.038, 0.044, 0.004), { p: [-0.18, -0.03, side * 0.58] }));
    // Teker göbeği / fren tablası montaj flanşı (x = -1.32 → yerel -0.14, y = 0.316 → +0.026, z = ±0.634)
    parts.push(S.xf(S.roundedBox(0.095, 0.095, 0.014, 0.008), { p: [axleX, 0.026, side * 0.632] }));
    parts.push(
      S.xf(S.cyl(0.022, 0.024, 0.038, 16), { r: [Math.PI / 2, 0, 0], p: [axleX, 0.026, side * 0.652] }),
    );
  }
  return S.merge(parts);
}

/** Ayrı arka teleskopik hidrolik amortisör. */
function buildRearDamperGeo(S, side) {
  const bot = [REAR_DAMPER_BOT[0], REAR_DAMPER_BOT[1], side * REAR_DAMPER_BOT[2]];
  const top = [REAR_DAMPER_TOP[0], REAR_DAMPER_TOP[1], side * REAR_DAMPER_TOP[2]];
  const mid = [
    (bot[0] + top[0]) / 2,
    (bot[1] + top[1]) / 2,
    (bot[2] + top[2]) / 2,
  ];
  const lb = [bot[0] - mid[0], bot[1] - mid[1], bot[2] - mid[2]];
  const lt = [top[0] - mid[0], top[1] - mid[1], top[2] - mid[2]];
  const vBot = new Vector3(...lb);
  const vTop = new Vector3(...lt);
  const pMidLower = vBot.clone().lerp(vTop, 0.54).toArray();
  const pMidUpper = vBot.clone().lerp(vTop, 0.48).toArray();
  const pCap = vBot.clone().lerp(vTop, 0.94).toArray();

  const parts = [
    // Alt silindir gövdesi
    cylBetween(S, lb, pMidLower, 0.022, 0.022, 18),
    // Üst toz kılıfı
    cylBetween(S, pMidUpper, pCap, 0.026, 0.026, 18),
    // Üst bağlantı saplaması + kauçuk takoz
    cylBetween(S, pCap, lt, 0.010, 0.010, 12),
    S.xf(S.cyl(0.024, 0.024, 0.024, 16), { p: lt }),
    // Alt göz burcu (X ekseni etrafında cıvata deliği)
    S.xf(S.cyl(0.019, 0.019, 0.038, 16), { r: [Math.PI / 2, 0, 0], p: lb }),
  ];
  return { at: mid, geo: S.merge(parts) };
}

/** Ayrı arka helezon yay + alt/üst kauçuk izolatörler. */
function buildRearSpringGeo(S) {
  const spring = S.xf(S.coilSpring({ radius: 0.056, wire: 0.013, turns: 6, length: 0.242, radial: 8 }), {
    p: [0, -0.121, 0],
  });
  const botPad = S.xf(S.cyl(0.062, 0.064, 0.014, 20), { p: [0, -0.124, 0] });
  const topPad = S.xf(S.cyl(0.064, 0.062, 0.014, 20), { p: [0, 0.124, 0] });
  return S.merge([spring, botPad, topPad]);
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;

  // 1. Ön alt şasi (1 mesh)
  part({
    id: 'on-alt-sasi',
    system: 'sasi',
    variants: V.ALL,
    at: SUBFRAME_AT,
    meshes: [mesh(buildSubframeGeo(S), M.celikKoyu)],
    detach: [0, -0.48, 0],
    explode: [0.22, -0.45, 0],
  });

  // 2–5. Ön süspansiyon köşeleri (sol & sağ)
  const strutDy = D.onGozlerUst[1] - STRUT_BOT_Y; // 0.455
  const strutDz = STRUT_BOT_Z - STRUT_TOP_Z; // 0.07
  const strutLen = Math.hypot(strutDy, strutDz);
  const strutTilt = Math.atan2(strutDz, strutDy);
  const strutMidY = (D.onGozlerUst[1] + STRUT_BOT_Y) / 2;
  const strutMidZ = (STRUT_TOP_Z + STRUT_BOT_Z) / 2;

  const ballJointGeo = buildBallJointGeo(S);
  const strutSpringGeo = buildFrontStrutSpringGeo(S, strutLen);

  for (const [label, side] of [
    ['sol', 1],
    ['sag', -1],
  ]) {
    // McPherson ön amortisör + yay (2 mesh)
    part({
      id: `on-amortisor-${label}`,
      info: 'on-amortisor',
      system: 'sasi',
      variants: V.ALL,
      at: [D.onAksX, strutMidY, side * strutMidZ],
      rot: [-side * strutTilt, 0, 0],
      meshes: [mesh(buildFrontStrutBodyGeo(S, side, strutLen), M.celikKoyu), mesh(strutSpringGeo, M.celik)],
      detach: [0, -0.35, side * 0.45],
      explode: [0.22, 0.25, side * 0.50],
    });

    // Ön alt salıncak (1 mesh)
    part({
      id: `on-salincak-${label}`,
      info: 'on-salincak',
      system: 'sasi',
      variants: V.ALL,
      at: [1.28, 0.225, side * 0.48],
      meshes: [mesh(buildControlArmGeo(S, side), M.dokum)],
      detach: [0, -0.35, side * 0.35],
      explode: [0.18, -0.32, side * 0.38],
    });

    // Rotil (1 mesh)
    part({
      id: `rotil-${label}`,
      info: 'rotil',
      system: 'sasi',
      variants: V.ALL,
      at: [D.onAksX, BALL_JOINT_Y, side * BALL_JOINT_Z],
      meshes: [mesh(ballJointGeo, M.celik)],
      detach: [0, -0.25, side * 0.35],
      explode: [0.22, -0.22, side * 0.45],
    });

    // Aks taşıyıcı / direksiyon mafsalı (1 mesh)
    part({
      id: `aks-tasiyici-${label}`,
      info: 'aks-tasiyici',
      system: 'sasi',
      variants: V.ALL,
      at: [D.onAksX, D.tekerYaricap, side * KNUCKLE_Z],
      meshes: [mesh(buildKnuckleGeo(S, side), M.dokum)],
      detach: [0, 0, side * 0.42],
      explode: [0.25, 0, side * 0.48],
    });
  }

  // 6. Ön viraj demiri + bağlantı çubukları (1 mesh)
  part({
    id: 'viraj-demiri',
    system: 'sasi',
    variants: V.ALL,
    at: [1.20, 0.32, 0],
    meshes: [mesh(buildAntiRollBarGeo(S), M.celikKoyu)],
    detach: [0, -0.40, 0],
    explode: [0.15, -0.35, 0],
  });

  // 7. Arka torsiyon kirişi (1 mesh)
  part({
    id: 'arka-torsiyon-kirisi',
    system: 'sasi',
    variants: V.ALL,
    at: [-1.18, 0.29, 0],
    meshes: [mesh(buildTorsionBeamGeo(S, D), M.celikKoyu)],
    detach: [0, -0.45, 0],
    explode: [-0.25, -0.40, 0],
  });

  // 8–9. Arka amortisörler ve arka yaylar (2+2 = 4 mesh)
  const rearSpringGeo = buildRearSpringGeo(S);
  for (const [label, side] of [
    ['sol', 1],
    ['sag', -1],
  ]) {
    const damper = buildRearDamperGeo(S, side);
    part({
      id: `arka-amortisor-${label}`,
      info: 'arka-amortisor',
      system: 'sasi',
      variants: V.ALL,
      at: damper.at,
      meshes: [mesh(damper.geo, M.celikKoyu)],
      detach: [0, -0.35, side * 0.35],
      explode: [-0.25, 0.15, side * 0.40],
    });

    part({
      id: `arka-yay-${label}`,
      info: 'arka-yay',
      system: 'sasi',
      variants: V.ALL,
      at: [REAR_SPRING_X, 0.40, side * REAR_SPRING_Z],
      meshes: [mesh(rearSpringGeo, M.celik)],
      detach: [0, -0.22, -side * 0.18],
      explode: [-0.20, 0.08, side * 0.32],
    });
  }
}
