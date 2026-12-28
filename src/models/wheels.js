/**
 * Tekerlekler: lastik, alaşım jant, bijon somunları, teker göbeği ve rulmanı.
 * Referans modelleyici: diğer modelleyiciler bu dosyanın üslubunu izler —
 * aynı malzemeli alt şekiller `S.merge` ile tek mesh'e birleştirilir, tekrar eden parçalar
 * köşe başına ayrı kimlikle ama ortak `info` ile eklenir, ölçüler gerçek değerlerden türetilir.
 */
import { Vector3 } from 'three';
const TAU = Math.PI * 2;

/** 205/55 R16 lastik kesiti: sırt, omuz, yanak; sırtta 3 boyuna diş kanalı. */
const TREAD_FROM = 6; // profilde sırtın başladığı nokta
function tireProfile(D) {
  const R = D.tekerYaricap;
  const rb = D.jantYaricap + 0.006; // topuk
  const hw = D.lastikGenislik / 2;
  const g = 0.006; // kanal derinliği
  const half = [
    [rb, 0.84], [rb + 0.012, 0.95], [rb + 0.035, 1.0], [R - 0.045, 1.02], [R - 0.022, 0.985], [R - 0.009, 0.925], [R - 0.0025, 0.84],
  ].map(([r, k]) => [r, hw * k]);
  const tread = [
    [R, -hw * 0.72], [R, -0.052], [R - g, -0.049], [R - g, -0.039], [R, -0.036], [R, -0.009], [R - g, -0.006], [R - g, 0.006],
    [R, 0.009], [R, 0.036], [R - g, 0.039], [R - g, 0.049], [R, 0.052], [R, hw * 0.72],
  ];
  return [...half.map(([r, z]) => [r, -z]), ...tread, ...[...half].reverse()];
}

/** Lastik gövdesi; doku koordinatı kesit boyunca: yanak 0–0,24, sırt 0,24–0,76, dış yanak 0,76–1. */
function tireGeometry(S, D) {
  const prof = tireProfile(D);
  const n = prof.length;
  const len = [0];
  for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const [t0, t1] = [len[TREAD_FROM], len[n - 1 - TREAD_FROM]];
  const v = len.map((l) => (l < t0 ? (l / t0) * 0.24 : l > t1 ? 0.76 + ((l - t1) / (len[n - 1] - t1)) * 0.24 : 0.24 + ((l - t0) / (t1 - t0)) * 0.52));
  const g = S.lathe(prof, 96);
  const uv = g.getAttribute('uv');
  for (let k = 0; k < uv.count; k++) uv.setY(k, v[k % n]);
  return g;
}

/** Beş çift kollu jant yüzü: göbeğe doğru içe çökük, kolları dışa doğru açılan döküm (dış yüz +Z). */
function rimFace(S, D) {
  const r0 = 0.05;
  const r1 = D.jantYaricap - 0.005;
  const parts = [];
  const N = 9;
  for (let k = 0; k < 10; k++) {
    const mid = (Math.floor(k / 2) / 5) * TAU + TAU / 10;
    const s = k % 2 ? 1 : -1;
    const [cx, cy] = [Math.cos(mid), Math.sin(mid)];
    const rings = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = r0 + (r1 - r0) * t;
      const off = s * (0.0135 + 0.0265 * t ** 1.3); // kolun çift ekseninden uzaklığı
      const hw = 0.0098 - 0.0028 * Math.sin(Math.PI * Math.min(1, t * 1.05)) + 0.004 * t ** 6;
      const zf = 0.054 + 0.024 * t * t;
      const zb = zf - (0.028 - 0.008 * t);
      // yuvarlak omuzlu kesit
      const sec = [[-1.12, zb], [-1.08, zf - 0.007], [-0.86, zf - 0.0018], [-0.4, zf], [0.4, zf], [0.86, zf - 0.0018], [1.08, zf - 0.007], [1.12, zb]];
      const across = Math.sqrt(Math.max(r * r - off * off, 0));
      rings.push(sec.map(([a, z]) => {
        const q = off + a * hw;
        return new Vector3(cx * across - cy * q, cy * across + cx * q, z);
      }));
    }
    parts.push(S.loft(rings));
  }
  const lathe = (p, n) => S.xf(S.lathe(p, n), { r: [Math.PI / 2, 0, 0] });
  parts.push(lathe([[0.001, 0.03], [0.074, 0.03], [0.077, 0.044], [0.073, 0.0535], [0.066, 0.056], [0.001, 0.056]], 48)); // göbek tablası
  parts.push(lathe([[D.jantYaricap - 0.004, 0.056], [0.186, 0.066], [0.1845, 0.074], [0.188, 0.0795], [0.194, 0.083], [D.jantYaricap, 0.0845]], 96)); // dış dudak
  return S.merge(parts);
}

function rimBarrel(S, D) {
  const r = D.jantYaricap;
  const w = 0.165 / 2; // 6.5J jant genişliği
  return S.lathe(
    [
      [r + 0.012, -w], // iç flanş
      [r + 0.012, -w + 0.008],
      [r - 0.002, -w + 0.012],
      [r - 0.004, -w + 0.03],
      [r - 0.028, -w + 0.05], // drop center
      [r - 0.028, w - 0.06],
      [r - 0.004, w - 0.03],
      [r - 0.002, w - 0.012],
      [r + 0.012, w - 0.008],
      [r + 0.012, w], // dış flanş
      [r - 0.004, w + 0.002],
    ],
    64,
  );
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;

  const tireGeo = S.xf(tireGeometry(S, D), { r: [Math.PI / 2, 0, 0] });
  const barrelGeo = S.xf(rimBarrel(S, D), { r: [Math.PI / 2, 0, 0] });
  const faceGeo = rimFace(S, D);

  // bijon somunları: altıgen gövde + konik oturma yüzeyi, eksen Z
  const lug = (a) =>
    S.merge([
      S.xf(S.cyl(0.0095, 0.0095, 0.018, 6), { r: [Math.PI / 2, 0, 0], p: [Math.cos(a) * 0.054, Math.sin(a) * 0.054, 0.062] }),
      S.xf(S.cyl(0.006, 0.0095, 0.006, 12), { r: [Math.PI / 2, 0, 0], p: [Math.cos(a) * 0.054, Math.sin(a) * 0.054, 0.05] }),
    ]);
  const lugGeo = S.merge([0, 1, 2, 3, 4].map((k) => lug((k / 5) * TAU + TAU / 10)));
  const capGeo = S.xf(S.lathe([[0, 0.012], [0.028, 0.008], [0.031, 0], [0.031, -0.006], [0, -0.006]], 32), {
    r: [Math.PI / 2, 0, 0],
    p: [0, 0, 0.058],
  });

  const rimGeo = S.merge([barrelGeo, faceGeo, capGeo]); // göbek kapağı jantla tek mesh

  // teker göbeği: flanş + rulman yuvası + saplamalar (eksen Z, dışa bakan yüz +Z)
  const hubGeo = S.merge([
    S.disc({ outer: 0.072, inner: 0.016, thickness: 0.012, holes: { count: 5, r: 0.0065, radius: 0.054 } }),
    S.xf(S.cyl(0.042, 0.046, 0.055, 32), { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.034] }),
    S.xf(S.cyl(0.03, 0.03, 0.02, 24), { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.012] }),
  ]);
  const bearingGeo = S.xf(S.lathe([[0.026, -0.022], [0.04, -0.022], [0.04, 0.022], [0.026, 0.022]], 32), {
    r: [Math.PI / 2, 0, 0],
    p: [0, 0, -0.034],
  });

  const corners = [
    ['on-sol', D.onAksX, D.onIz / 2, 1],
    ['on-sag', D.onAksX, -D.onIz / 2, -1],
    ['arka-sol', D.arkaAksX, D.arkaIz / 2, 1],
    ['arka-sag', D.arkaAksX, -D.arkaIz / 2, -1],
  ];

  for (const [name, x, z, side] of corners) {
    // Sağ taraftakiler Y ekseni etrafında 180° çevrilir: dış yüz her zaman araç dışına bakar.
    const rot = side > 0 ? [0, 0, 0] : [0, Math.PI, 0];
    const at = [x, D.tekerYaricap, z];
    part({
      id: `lastik-${name}`,
      info: 'lastik',
      system: 'tekerlek',
      variants: V.ALL,
      at,
      rot,
      meshes: [mesh(tireGeo, M.lastik)],
      detach: [0, 0, side * 0.75],
      explode: [x > 0 ? 0.35 : -0.35, 0, side * 0.9],
    });
    part({
      id: `jant-${name}`,
      info: 'jant',
      system: 'tekerlek',
      variants: V.ALL,
      at,
      rot,
      meshes: [mesh(rimGeo, M.jant)],
      detach: [0, 0, side * 0.55],
      explode: [x > 0 ? 0.35 : -0.35, 0, side * 0.72],
    });
    part({
      id: `bijon-${name}`,
      info: 'bijon-somunlari',
      system: 'tekerlek',
      variants: V.ALL,
      at,
      rot,
      meshes: [mesh(lugGeo, M.krom)],
      detach: [0, 0, side * 0.95],
      explode: [x > 0 ? 0.35 : -0.35, 0, side * 1.1],
    });
    const hubZ = z - side * 0.06; // göbek jant yüzünün içinde
    part({
      id: `teker-gobegi-${name}`,
      info: 'teker-gobegi',
      system: 'tekerlek',
      variants: V.ALL,
      at: [x, D.tekerYaricap, hubZ],
      rot,
      meshes: [mesh(hubGeo, M.dokum), mesh(bearingGeo, M.celik)],
      detach: [0, 0, side * 0.4],
      explode: [x > 0 ? 0.35 : -0.35, 0, side * 0.45],
    });
  }
}
