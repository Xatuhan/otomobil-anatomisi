/**
 * Benzin yakıt ve ateşleme: buji, bobin, enjektör, yakıt rampası (motor üstünde),
 * yakıt deposu, pompa, hat, dolum boynu, filtre ve buharlaşma kanisteri (aracın altı ve arkası).
 *
 * Motor üstündeki parçalar `motor-takimi` takımındadır (motorla birlikte yukarı kalkar).
 * Yerel ölçüler ve yardımcılar ice.js'ten gelir (E, makeHelpers).
 * Depo ~58 L brüt hacimli, eğerli (orta tünelden geçen egzoz için çukurlu) bir plastik tanktır.
 */
import { E, makeHelpers, makeMeshes } from './ice.js';

const HALF = Math.PI / 2;

// ---- Bu modüle özgü yerel noktalar (dims.js'te karşılığı yok) ----
const POMPA = [-0.8, 0.384, 0.28]; // depo üstündeki pompa modülü flanşı (arka koltuk altı kapağından erişilir)
const HAT_Y = 0.238; // taban altı hat yüksekliği (taban sacının alt yüzü 0.26)
const FILTRE_X = 0.35; // hat üzerindeki benzin filtresi
const KANISTER = [-1.56, 0.34, 0.46]; // arka akstan sonra, stepne yuvasının yanında

export function build(ctx) {
  const { S, M, D, V, part } = ctx;
  const H = makeHelpers(ctx);
  const { cylZ, cylY, cylX, boxAt, prismX, rod } = H;
  const meshes = (at, list) => makeMeshes(ctx, H, at, list);
  const GRUP = 'motor-takimi';
  const UP = [0, 0.9, 0];
  const zC = D.silindirZ;
  const bx = E.bujiX;

  // ───────────────────────── Bujiler ─────────────────────────
  zC.forEach((z, i) => {
    const at = [bx, 0.76, z];
    const steel = [
      cylY(0.0065, 0.712, 0.739, bx, z, 14), // dişli gövde
      cylY(0.0105, 0.739, 0.753, bx, z, 6), // altıgen
      cylY(0.0075, 0.7385, 0.7395, bx, z, 14), // conta yüzü
      cylY(0.0012, 0.704, 0.713, bx, z, 8), // orta elektrot
      boxAt(bx + 0.0015, bx + 0.0068, 0.7085, 0.7105, z - 0.0015, z + 0.0015), // kütle elektrodu
      boxAt(bx + 0.0053, bx + 0.0068, 0.7105, 0.7135, z - 0.0015, z + 0.0015),
      cylY(0.0026, 0.8, 0.806, bx, z, 10), // bağlantı ucu
    ];
    const ceramic = [
      S.xf(S.lathe([[0, 0.753], [0.0058, 0.753], [0.0058, 0.772], [0.0068, 0.774], [0.0068, 0.78], [0.0058, 0.782], [0.0058, 0.8], [0, 0.8]], 18), { p: [bx, 0, z] }),
    ];
    part({
      id: `buji-${i + 1}`, info: 'buji', system: 'yakit', variants: V.PETROL, at, group: GRUP,
      meshes: meshes(at, [[steel, M.celik], [ceramic, M.plastikAcik]]),
      detach: UP, explode: [0, 0.2, 0],
    });
  });

  // ───────────────────────── Ateşleme bobinleri (bujinin başında) ─────────────────────────
  zC.forEach((z, i) => {
    const at = [bx, 0.86, z];
    const g = [
      S.xf(S.lathe([[0, 0.802], [0.0088, 0.802], [0.011, 0.82], [0.011, 0.855], [0.0145, 0.858], [0.0145, 0.906], [0, 0.906]], 24), { p: [bx, 0, z] }),
      boxAt(bx + 0.011, bx + 0.027, 0.874, 0.894, z - 0.007, z + 0.007), // 3 pimli soket
      boxAt(bx - 0.031, bx - 0.011, 0.868, 0.874, z - 0.007, z + 0.007), // bağlantı kulağı
      cylY(0.0055, 0.873, 0.879, bx - 0.027, z, 6), // kulak cıvatası başı
    ];
    // Kaputun altında kalsın: bobin gövdesi buji başından (0.802) itibaren dikeyde %69'a kısaltılır
    // (tepe ≈ 0.874 m; kaputun bu noktadaki alt yüzü ≈ 0.885 m).
    for (const geo of g) geo.translate(0, -0.802, 0).scale(1, 0.69, 1).translate(0, 0.802, 0);
    part({
      id: `atesleme-bobini-${i + 1}`, info: 'atesleme-bobini', system: 'yakit', variants: V.PETROL, at, group: GRUP,
      meshes: meshes(at, [[g, M.plastik]]),
      detach: UP, explode: [0, 0.38, 0],
    });
  });

  // ───────────────────────── Yakıt rampası ─────────────────────────
  const [rx, ry] = E.rampa;
  const tipX = 1.582;
  const tipY = 0.778;
  const railBody = [cylZ(0.0115, -0.28, 0.075, rx, ry, 18), cylZ(0.0128, -0.285, -0.278, rx, ry, 18), cylZ(0.0128, 0.07, 0.077, rx, ry, 18)];
  {
    const at = [rx, ry, -0.1];
    const plastic = [
      cylZ(0.0095, 0.075, 0.125, rx, ry, 14), // hızlı bağlantı soketi
      cylZ(0.0115, 0.1, 0.108, rx, ry, 14),
      cylY(0.0062, ry + 0.012, ry + 0.02, rx, -0.255, 12), // servis (basınç ölçüm) valfi kapağı
    ];
    railBody.push(cylY(0.0048, ry, ry + 0.012, rx, -0.255, 12)); // servis valfi gövdesi
    for (const z of zC) railBody.push(rod([rx, ry, z], [tipX + 0.011, tipY + 0.03, z], 0.0132, 14)); // enjektör yuvaları
    part({
      id: 'yakit-rampasi', system: 'yakit', variants: V.PETROL, at, group: GRUP,
      meshes: meshes(at, [[railBody, M.aluminyum], [plastic, M.plastik]]),
      detach: UP, explode: [0.18, 0.3, 0],
    });
  }

  // ───────────────────────── Benzin enjektörleri ─────────────────────────
  zC.forEach((z, i) => {
    const tip = [tipX, tipY, z];
    const top = [rx, ry, z];
    const L = Math.hypot(top[0] - tip[0], top[1] - tip[1]);
    const at = [(tip[0] + top[0]) / 2, (tip[1] + top[1]) / 2, z];
    const body = H.latheAlong(
      [[0, 0.012], [0.0055, 0.012], [0.0075, 0.02], [0.0085, 0.036], [0.0085, L - 0.014], [0.0105, L - 0.012], [0.0105, L - 0.004], [0, L - 0.004]],
      tip, top, 20,
    );
    const nozzle = H.latheAlong([[0, 0], [0.0035, 0], [0.0046, 0.004], [0.0056, 0.012], [0, 0.012]], tip, top, 14);
    // yan elektrik soketi (injektörün eksenine dik, +Z yönünde)
    const d = [(top[0] - tip[0]) / L, (top[1] - tip[1]) / L];
    const c = [tip[0] + d[0] * (L - 0.028), tip[1] + d[1] * (L - 0.028)];
    const sock = S.xf(S.box(0.012, 0.011, 0.014), { p: [c[0] + 0.004, c[1], z + 0.011] });
    part({
      id: `benzin-enjektoru-${i + 1}`, info: 'benzin-enjektoru', system: 'yakit', variants: V.PETROL, at, group: GRUP,
      meshes: meshes(at, [[[body, sock, nozzle], M.plastik]]),
      detach: UP, explode: [0.12, 0.22, 0],
    });
  });

  // ───────────────────────── Yakıt deposu ─────────────────────────
  {
    const at = D.yakitDeposu;
    const xa = at[0] - 0.25;
    const xb = at[0] + 0.25;
    // (z, y) kesiti: ortada egzozun geçtiği tünel çukuru
    const prof = [
      [-0.47, 0.245], [-0.455, 0.235], [-0.17, 0.235], [-0.14, 0.29], [0.14, 0.29], [0.17, 0.235],
      [0.455, 0.235], [0.47, 0.245], [0.47, 0.365], [0.455, 0.377], [-0.455, 0.377], [-0.47, 0.365],
    ];
    const shell = [prismX(prof, xa, xb, { bevel: 0.004 })];
    // üst yüzde sertleştirme nervürleri ve pompa yuvası kabarması
    for (const x of [at[0] - 0.14, at[0] + 0.14]) shell.push(boxAt(x - 0.01, x + 0.01, 0.377, 0.381, -0.4, -0.2));
    shell.push(cylY(0.082, 0.377, 0.381, POMPA[0], POMPA[2], 28));
    shell.push(cylY(0.03, 0.377, 0.385, at[0] - 0.22, -0.38, 18)); // dolum boynu girişi
    const straps = [];
    for (const x of [at[0] - 0.13, at[0] + 0.13]) {
      const x0 = x - 0.018;
      const x1 = x + 0.018;
      straps.push(boxAt(x0, x1, 0.2315, 0.2345, -0.472, -0.165)); // alt bantlar
      straps.push(boxAt(x0, x1, 0.2315, 0.2345, 0.165, 0.472));
      straps.push(boxAt(x0, x1, 0.2345, 0.3785, -0.4755, -0.4725)); // yan bantlar
      straps.push(boxAt(x0, x1, 0.2345, 0.3785, 0.4725, 0.4755));
      straps.push(boxAt(x0, x1, 0.3815, 0.3845, -0.47, 0.47)); // üst bant
    }
    part({
      id: 'yakit-deposu', system: 'yakit', variants: V.ICE, at,
      meshes: meshes(at, [[shell, M.plastik], [straps, M.celik]]),
      detach: [0, -0.45, 0], explode: [-0.25, -0.35, 0],
    });
  }

  // ───────────────────────── Yakıt pompası modülü ─────────────────────────
  {
    const at = POMPA;
    const [px, , pz] = POMPA;
    const plastic = [
      cylY(0.07, 0.382, 0.39, px, pz, 36), // flanş
      boxAt(px - 0.02, px + 0.02, 0.39, 0.416, pz - 0.015, pz + 0.025), // elektrik soketi
      cylX(0.0075, px + 0.01, px + 0.045, 0.397, pz - 0.03, 12), // çıkış memesi
    ];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      plastic.push(boxAt(px + Math.cos(a) * 0.06 - 0.006, px + Math.cos(a) * 0.06 + 0.006, 0.39, 0.394, pz + Math.sin(a) * 0.06 - 0.006, pz + Math.sin(a) * 0.06 + 0.006)); // kilit kulakları
    }
    const steel = [
      cylY(0.032, 0.262, 0.385, px, pz, 24), // pompa ve hazne gövdesi
      cylY(0.036, 0.255, 0.262, px, pz, 24), // emiş süzgeci
      rod([px, 0.37, pz + 0.03], [px - 0.12, 0.29, pz + 0.07], 0.0022, 8), // şamandıra kolu
      S.xf(S.box(0.04, 0.012, 0.03), { p: [px - 0.135, 0.285, pz + 0.075] }), // şamandıra
    ];
    part({
      id: 'yakit-pompasi', system: 'yakit', variants: V.ICE, at,
      meshes: meshes(at, [[plastic, M.plastik], [steel, M.celik]]),
      detach: [0, 0.4, 0], explode: [0, 0.35, 0.1],
    });
  }

  // ───────────────────────── Yakıt hattı ─────────────────────────
  const hatPts = [
    [POMPA[0] + 0.045, 0.397, POMPA[2] - 0.03], [-0.7, 0.4, 0.27], [-0.64, 0.38, 0.29], [-0.6, 0.3, 0.3],
    [-0.55, HAT_Y, 0.3], [-0.2, HAT_Y, 0.3], [0.2, HAT_Y, 0.3], [0.5, HAT_Y, 0.3], [0.8, HAT_Y, 0.3],
    [0.92, 0.27, 0.29], [1.0, 0.33, 0.27], [1.06, 0.45, 0.2], [1.1, 0.56, 0.05], [1.12, 0.64, -0.12],
    E.yakitHattiUcu, [1.14, 0.76, -0.12], [1.18, 0.82, -0.02], [1.25, 0.832, 0.08], [1.4, 0.835, 0.14],
    [1.52, 0.832, 0.15], [1.6, 0.826, 0.17], [rx, ry + 0.008, 0.14], [rx, ry, 0.126],
  ];
  {
    const at = [0.4, 0.5, 0.15];
    const line = [S.tube(hatPts, 0.0055, { segments: 260, radial: 8 })];
    const fit = [];
    for (const p of [hatPts[0], hatPts[hatPts.length - 1]]) fit.push(S.xf(S.sphere(0.0085, 10, 8), { p }));
    const clips = [];
    for (const x of [-0.5, -0.1, 0.3, 0.7]) {
      clips.push(boxAt(x - 0.008, x + 0.008, HAT_Y + 0.0055, 0.2585, 0.285, 0.315)); // taban sacına klips
      clips.push(boxAt(x - 0.008, x + 0.008, HAT_Y - 0.0085, HAT_Y - 0.0055, 0.292, 0.308));
    }
    part({
      id: 'yakit-hatti', system: 'yakit', variants: V.ICE, at,
      meshes: meshes(at, [[[...line, ...fit], M.celik], [clips, M.plastik]]),
      detach: [0, -0.3, 0.15], explode: [0.2, -0.25, 0.1],
    });
  }

  // ───────────────────────── Benzin filtresi (hat üzerinde) ─────────────────────────
  {
    const at = [FILTRE_X, HAT_Y, 0.3];
    const body = [cylX(0.02, FILTRE_X - 0.075, FILTRE_X + 0.075, HAT_Y, 0.3, 24)];
    for (const s of [-1, 1]) body.push(cylX(0.0235, FILTRE_X + s * 0.075 - 0.003, FILTRE_X + s * 0.075 + 0.003, HAT_Y, 0.3, 24)); // kenet bilezikleri
    for (const x of [FILTRE_X - 0.045, FILTRE_X + 0.045]) body.push(cylX(0.0212, x - 0.003, x + 0.003, HAT_Y, 0.3, 24)); // kıvrım izleri
    body.push(cylX(0.012, FILTRE_X - 0.095, FILTRE_X - 0.075, HAT_Y, 0.3, 14), cylX(0.012, FILTRE_X + 0.075, FILTRE_X + 0.095, HAT_Y, 0.3, 14));
    part({
      id: 'benzin-filtresi', system: 'yakit', variants: V.PETROL, at,
      meshes: meshes(at, [[body, M.celik]]),
      detach: [0, -0.3, 0], explode: [0, -0.25, 0.1],
    });
  }

  // ───────────────────────── Dolum boynu ─────────────────────────
  {
    const at = [-1.4, 0.62, -0.62];
    const pts = [
      [-1.52, 0.86, -0.826], [-1.52, 0.8, -0.72], [-1.47, 0.74, -0.62], [-1.4, 0.62, -0.56],
      [-1.3, 0.5, -0.53], [-1.2, 0.42, -0.5],
    ];
    const pipe = [S.tube(pts, 0.0225, { segments: 90, radial: 14 })];
    const hosePts = [[-1.2, 0.42, -0.5], [-1.16, 0.385, -0.47], [-1.12, 0.37, -0.42]];
    const hose = [S.tube(hosePts, 0.0285, { segments: 24, radial: 14 })];
    for (const p of [hosePts[0], hosePts[2]]) hose.push(S.xf(S.torus(0.03, 0.0035, 8, 24), { p, r: [HALF, 0, 0] }));
    // yakıt kapağı (boyun ağzında) – dış kapak gövdeye ait, bu iç kapaktır
    hose.push(cylZ(0.031, -0.84, -0.826, -1.52, 0.86, 24));
    hose.push(S.xf(S.torus(0.026, 0.004, 8, 24), { p: [-1.52, 0.86, -0.843] }));
    part({
      id: 'dolum-boynu', system: 'yakit', variants: V.ICE, at,
      meshes: meshes(at, [[pipe, M.celikKoyu], [hose, M.kaucuk]]),
      detach: [-0.2, 0, -0.5], explode: [-0.3, 0.1, -0.5],
    });
  }

  // ───────────────────────── Buharlaşma kanisteri (aktif karbon) ─────────────────────────
  {
    const at = KANISTER;
    const [kx, ky, kz] = KANISTER;
    const body = [cylX(0.046, kx - 0.12, kx + 0.12, ky, kz, 28), cylX(0.049, kx - 0.125, kx - 0.12, ky, kz, 28)];
    body.push(cylX(0.04, kx + 0.12, kx + 0.14, ky, kz, 24)); // uç kapağı
    const steel = [
      boxAt(kx - 0.04, kx + 0.04, ky - 0.066, ky - 0.058, kz - 0.03, kz + 0.03), // tutucu sac
      boxAt(kx - 0.04, kx - 0.034, ky - 0.058, ky + 0.052, kz - 0.027, kz + 0.027), // kayış
      boxAt(kx + 0.034, kx + 0.04, ky - 0.058, ky + 0.052, kz - 0.027, kz + 0.027),
      boxAt(kx - 0.04, kx + 0.04, ky + 0.0475, ky + 0.0535, kz - 0.027, kz + 0.027),
    ];
    for (const dz of [-0.02, 0, 0.02]) steel.push(cylX(0.005, kx + 0.14, kx + 0.17, ky + 0.012, kz + dz, 10)); // buhar, tahliye ve temiz hava bağlantıları
    part({
      id: 'kanister', system: 'yakit', variants: V.PETROL, at,
      meshes: meshes(at, [[body, M.plastik], [steel, M.celik]]),
      detach: [-0.2, -0.1, 0.4], explode: [-0.4, -0.1, 0.4],
    });
  }
}
