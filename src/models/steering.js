/**
 * Direksiyon sistemi: 3 kollu direksiyon simidi, mafsallı direksiyon mili ve kolonu,
 * elektrikli direksiyon destek motoru (EPS), körüklü kremayer dişli kutusu ve rot milleri.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);
const X_AXIS = new Vector3(1, 0, 0);
const ONE = new Vector3(1, 1, 1);

/** Yerel bağlantı sabitleri (dims.js ve chassis.js ile uyumlu). */
const WHEEL_TILT = (22 * Math.PI) / 180; // sürücüye dönük ~22° eğim
const PINION_Z = 0.25;
const PINION_TOP_DY = 0.088;
const KNUCKLE_TIE_X = 1.20;
const KNUCKLE_TIE_Y = 0.335;
const KNUCKLE_TIE_Z = 0.62;
const RACK_BOOT_OUTER_Z = 0.395;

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

/** 3 kollu direksiyon simidi: yerel yüz -X'e (sürücüye) bakar; göbekte hava yastığı girintisi vardır. */
function buildSteeringWheelGeos(S) {
  const R = 0.180;
  // Deri simit halkası (YZ düzleminde) + 10-2 başparmak çıkıntıları + arka göbek kılıfı
  const rimParts = [
    S.xf(S.torus(R, 0.0175, 10, 36), { r: [0, Math.PI / 2, 0] }),
    // 10 ve 2 yönü ergonomik tutuş destekleri
    S.xf(S.sphere(0.020, 12, 10), { p: [0, R * 0.5, R * 0.866], s: [0.9, 1.3, 1.1] }),
    S.xf(S.sphere(0.020, 12, 10), { p: [0, R * 0.5, -R * 0.866], s: [0.9, 1.3, 1.1] }),
    // Göbek arka çanağı (ön yüz -X tarafı hava yastığı için açık bırakılır)
    S.xf(
      S.lathe(
        [
          [0.024, 0.062],
          [0.044, 0.056],
          [0.068, 0.036],
          [0.072, 0.008],
          [0.064, 0.008],
          [0.060, 0.034],
          [0.024, 0.048],
        ],
        28,
      ),
      { r: [0, 0, -Math.PI / 2] },
    ),
  ];

  // 3 metalik kol (9, 3 ve çift çatallı 6 yönü)
  const spokeParts = [
    // Sol kol (9 yönü, +Z)
    cylBetween(S, [0.024, 0.0, 0.062], [0.0, 0.0, R - 0.012], 0.013, 0.019, 10),
    // Sağ kol (3 yönü, -Z)
    cylBetween(S, [0.024, 0.0, -0.062], [0.0, 0.0, -(R - 0.012)], 0.013, 0.019, 10),
    // Alt çift çatallı kol (6 yönü, -Y)
    cylBetween(S, [0.024, -0.058, 0.024], [0.0, -(R - 0.012), 0.018], 0.010, 0.014, 10),
    cylBetween(S, [0.024, -0.058, -0.024], [0.0, -(R - 0.012), -0.018], 0.010, 0.014, 10),
    // Alt kol birleştirici köprü
    S.xf(S.roundedBox(0.014, 0.022, 0.050, 0.004), { p: [0.004, -(R - 0.030), 0] }),
    // Göbek çevre çerçeve halkası
    S.xf(S.torus(0.068, 0.005, 8, 28), { r: [0, Math.PI / 2, 0], p: [0.008, 0, 0] }),
  ];

  return {
    leather: S.merge(rimParts),
    metal: S.merge(spokeParts),
  };
}

/** Direksiyon kolonu, yangın duvarı geçişi ve kardan mafsallı ara mil. */
function buildColumnGeo(S, D) {
  const [wx, wy, wz] = D.direksiyonMerkez;
  const at = [0.82, 0.68, 0.34];
  const loc = (p) => [p[0] - at[0], p[1] - at[1], p[2] - at[2]];

  const cosT = Math.cos(WHEEL_TILT);
  const sinT = Math.sin(WHEEL_TILT);
  const distToFirewall = (D.torpidoX - wx) / cosT;

  const pWheelBack = [wx + 0.04 * cosT, wy - 0.04 * sinT, wz];
  const pJacketEnd = [wx + (distToFirewall - 0.05) * cosT, wy - (distToFirewall - 0.05) * sinT, wz];
  const pFirewall = [D.torpidoX, wy - distToFirewall * sinT, wz];
  const pUpperUJ = [D.torpidoX + 0.025, pFirewall[1] - 0.01, wz];
  const pLowerUJ = [D.kremayerX, D.kremayerY + PINION_TOP_DY, PINION_Z];
  const pBracket = [wx + 0.24 * cosT, wy - 0.24 * sinT, wz];

  const lWheel = loc(pWheelBack);
  const lJacket = loc(pJacketEnd);
  const lFire = loc(pFirewall);
  const lUJ1 = loc(pUpperUJ);
  const lUJ2 = loc(pLowerUJ);
  const lBrk = loc(pBracket);

  const parts = [
    // Üst kolon dış kovanı
    cylBetween(S, lWheel, lJacket, 0.026, 0.029, 18),
    // İç teleskopik mil (kovandan üst kardana)
    cylBetween(S, lJacket, lUJ1, 0.013, 0.013, 14),
    // Üst ön panel bağlantı braketi
    S.xf(S.roundedBox(0.085, 0.065, 0.095, 0.006), { p: [lBrk[0], lBrk[1] + 0.018, lBrk[2]], r: [0, 0, -WHEEL_TILT] }),
    // Yangın duvarı sızdırmazlık flanşı
    S.xf(S.cyl(0.040, 0.042, 0.018, 20), { p: lFire, r: [0, 0, Math.PI / 2 - WHEEL_TILT] }),
    // Üst kardan mafsalı gövdesi
    S.xf(S.roundedBox(0.036, 0.030, 0.030, 0.005), { p: lUJ1 }),
    // Ara mil (üst kardandan alt kremayer pinyon kardanına)
    cylBetween(S, lUJ1, lUJ2, 0.0115, 0.0115, 14),
    // Alt kardan mafsalı + sıkma kelepçesi
    S.xf(S.roundedBox(0.034, 0.034, 0.030, 0.005), { p: lUJ2 }),
  ];

  return { at, geo: S.merge(parts) };
}

/** Kolon tipi elektrikli direksiyon destek motoru (C-EPS) + sonsuz dişli gövdesi + kontrol modülü. */
function buildEpsMotorGeo(S, D) {
  const [wx, wy, wz] = D.direksiyonMerkez;
  const dist = 0.32;
  const colX = wx + dist * Math.cos(WHEEL_TILT);
  const colY = wy - dist * Math.sin(WHEEL_TILT);
  const at = [colX, colY, wz - 0.06];

  const parts = [
    // Kolonu saran sonsuz dişli redüksiyon gövdesi (z = +0.06 → kolon ekseninde)
    S.xf(S.cyl(0.046, 0.046, 0.082, 22), { p: [0, 0, 0.06], r: [0, 0, Math.PI / 2 - WHEEL_TILT] }),
    // Tork sensörü bileziği
    S.xf(S.cyl(0.034, 0.034, 0.042, 18), { p: [-0.056, 0.023, 0.06], r: [0, 0, Math.PI / 2 - WHEEL_TILT] }),
    // Kanatçıklı fırçasız elektrik motoru (kolondan içe -Z yönünde uzanır)
    S.xf(S.ribbedCylinder({ r: 0.042, h: 0.130, ribs: 9, depth: 0.004 }), {
      p: [0.012, -0.016, -0.035],
      r: [Math.PI / 2, 0, 0],
    }),
    // Motor arka kapağı
    S.xf(S.cyl(0.040, 0.042, 0.016, 20), { p: [0.012, -0.016, -0.105], r: [Math.PI / 2, 0, 0] }),
    // Entegre EPS elektronik kontrol ünitesi (ECU) kutusu + soket
    S.xf(S.roundedBox(0.072, 0.038, 0.095, 0.005), { p: [0.012, 0.036, -0.030] }),
    S.xf(S.roundedBox(0.024, 0.022, 0.028, 0.003), { p: [0.048, 0.036, -0.055] }),
  ];

  return { at, geo: S.merge(parts) };
}

/** Kremayer dişli kutusu (alüminyum gövde + pinyon kulesi + kauçuk körükler). */
function buildRackGeos(S) {
  const bodyParts = [
    // Ana kremayer boru gövdesi (Z boyunca ±0.30)
    S.xf(S.cyl(0.023, 0.023, 0.60, 22), { r: [Math.PI / 2, 0, 0] }),
    // Orta takviye bilezikleri
    S.xf(S.cyl(0.029, 0.029, 0.045, 20), { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.22] }),
    S.xf(S.cyl(0.029, 0.029, 0.045, 20), { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.22] }),
    // Alt şasiye bağlanan 2 montaj ayağı (y = -0.055 → alt şasi dikmeleriyle buluşur)
    S.xf(S.roundedBox(0.046, 0.058, 0.042, 0.005), { p: [0, -0.032, -0.22] }),
    S.xf(S.roundedBox(0.046, 0.058, 0.042, 0.005), { p: [0, -0.032, 0.22] }),
    // Pinyon dişli kulesi (z = +0.25, sürücü tarafı)
    S.xf(S.cyl(0.026, 0.031, 0.088, 20), { p: [0, 0.038, PINION_Z] }),
    S.xf(S.cyl(0.015, 0.015, 0.024, 14), { p: [0, PINION_TOP_DY - 0.004, PINION_Z] }),
    // Alt pinyon ön yükleme ayar tapası
    S.xf(S.cyl(0.020, 0.020, 0.020, 6), { p: [0, -0.024, PINION_Z] }),
  ];

  // Akordeon tipi kauçuk toz körükleri (her iki uçta |z| = 0.295 → 0.405)
  const bellowsProfile = [
    [0.025, 0.0],
    [0.028, 0.008],
    [0.019, 0.020],
    [0.028, 0.032],
    [0.018, 0.044],
    [0.026, 0.056],
    [0.017, 0.068],
    [0.024, 0.080],
    [0.015, 0.092],
    [0.013, 0.106],
  ];
  const bootParts = [
    S.xf(S.lathe(bellowsProfile, 22), { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.295] }),
    S.xf(S.lathe(bellowsProfile, 22), { r: [-Math.PI / 2, 0, 0], p: [0, 0, -0.295] }),
  ];

  return {
    body: S.merge(bodyParts),
    boots: S.merge(bootParts),
  };
}

/** Rot mili (iç rot + altıgen ayar somunu + dış rot başı mafsalı ve saplaması). */
function buildTieRodGeo(S, D, side) {
  const pIn = [D.kremayerX, D.kremayerY, side * RACK_BOOT_OUTER_Z];
  const pOut = [KNUCKLE_TIE_X, KNUCKLE_TIE_Y, side * KNUCKLE_TIE_Z];
  const at = [(pIn[0] + pOut[0]) / 2, (pIn[1] + pOut[1]) / 2, (pIn[2] + pOut[2]) / 2];

  const vIn = new Vector3(pIn[0] - at[0], pIn[1] - at[1], pIn[2] - at[2]);
  const vOut = new Vector3(pOut[0] - at[0], pOut[1] - at[1], pOut[2] - at[2]);
  const vAdjA = vIn.clone().lerp(vOut, 0.56);
  const vAdjB = vIn.clone().lerp(vOut, 0.70);
  const vNeck = vIn.clone().lerp(vOut, 0.90);

  const parts = [
    // İç rot çubuğu
    cylBetween(S, vIn.toArray(), vNeck.toArray(), 0.0085, 0.0085, 12),
    // Ayar kovanı ve kontra somun (rot ayarı noktası)
    cylBetween(S, vAdjA.toArray(), vAdjB.toArray(), 0.0135, 0.0135, 6),
    // Dış rot başı dövme küresel mafsal gövdesi
    S.xf(S.cyl(0.017, 0.017, 0.022, 16), { p: vOut.toArray() }),
    // Körük + aks taşıyıcı koluna geçen dikey saplama ve somun
    S.xf(S.cyl(0.013, 0.016, 0.012, 14), { p: [vOut.x, vOut.y - 0.015, vOut.z] }),
    S.xf(S.cyl(0.007, 0.009, 0.026, 12), { p: [vOut.x, vOut.y - 0.028, vOut.z] }),
    S.xf(S.cyl(0.011, 0.011, 0.008, 6), { p: [vOut.x, vOut.y - 0.036, vOut.z] }),
  ];

  return { at, geo: S.merge(parts) };
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;

  // 1. Direksiyon simidi (2 mesh)
  const wheelGeos = buildSteeringWheelGeos(S);
  part({
    id: 'direksiyon-simidi',
    system: 'direksiyon',
    variants: V.ALL,
    at: D.direksiyonMerkez,
    rot: [0, 0, -WHEEL_TILT],
    meshes: [mesh(wheelGeos.leather, M.deri), mesh(wheelGeos.metal, M.aluminyum)],
    detach: [-0.45, 0.18, 0],
    explode: [-0.35, 0.28, 0.25],
  });

  // 2. Direksiyon mili ve kolonu (1 mesh)
  const column = buildColumnGeo(S, D);
  part({
    id: 'direksiyon-mili',
    system: 'direksiyon',
    variants: V.ALL,
    at: column.at,
    meshes: [mesh(column.geo, M.celik)],
    detach: [-0.35, 0.30, 0],
    explode: [-0.15, 0.22, 0.22],
  });

  // 3. Elektrikli direksiyon destek motoru — EPS (1 mesh)
  const eps = buildEpsMotorGeo(S, D);
  part({
    id: 'eps-motoru',
    system: 'direksiyon',
    variants: V.ALL,
    at: eps.at,
    meshes: [mesh(eps.geo, M.aluminyum)],
    detach: [-0.25, 0.28, -0.20],
    explode: [-0.10, 0.28, 0.12],
  });

  // 4. Kremayer dişli kutusu (2 mesh: alüminyum gövde + kauçuk körükler)
  const rack = buildRackGeos(S);
  part({
    id: 'kremayer',
    system: 'direksiyon',
    variants: V.ALL,
    at: [D.kremayerX, D.kremayerY, 0],
    meshes: [mesh(rack.body, M.aluminyum), mesh(rack.boots, M.kaucuk)],
    detach: [0, -0.40, 0],
    explode: [0.12, -0.25, 0],
  });

  // 5–6. Rot milleri — sol & sağ (info: 'rot', 2 mesh)
  for (const [label, side] of [
    ['sol', 1],
    ['sag', -1],
  ]) {
    const tie = buildTieRodGeo(S, D, side);
    part({
      id: `rot-mili-${label}`,
      info: 'rot',
      system: 'direksiyon',
      variants: V.ALL,
      at: tie.at,
      meshes: [mesh(tie.geo, M.celik)],
      detach: [0, -0.22, side * 0.35],
      explode: [0.16, -0.18, side * 0.35],
    });
  }
}
