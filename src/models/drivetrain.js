/**
 * Şanzıman ve aktarma: enine yerleşik 6 ileri manuel şanzıman (diferansiyel içinde), debriyaj,
 * diferansiyel, iki yarım mil (homokinetik mafsallı) ve vites halatları.
 *
 * Düzen (araç uzayı): krank ekseni (x 1.48, y 0.42) Z boyunca; volan z 0.09–0.125. Debriyaj
 * volanın solunda (z 0.127–0.215) çan gövdesinin içinde, onun arkasında dişli kutusu (z 0.215–0.42).
 * Giriş mili krank ekseniyle aynı çizgide; çıkış mili girişten 90 mm, diferansiyelden ~101 mm uzakta.
 * Diferansiyel dims.diferansiyel ekseninde (halka dişli z 0.234'te, debriyajın arkasında kalır).
 * Yarım miller (x 1.32, y 0.316) diferansiyelden teker göbeklerine gider; sağdaki 0.8 m'ye yakın
 * uzunluktadır (gerçek araçlarda burada ara mil kullanılır; bu modelde sadeleştirildi).
 * Vites oranları: 1. 3.44, 2. 1.96, 3. 1.29, 4. 0.95, 5. 0.78, 6. 0.63 (çıkış/giriş diş sayısı).
 * Geri vites dişlisi ve senkromeç manşonları modellenmedi.
 */
import { E, makeHelpers, makeMeshes } from './ice.js';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

const GRUP = 'sanziman-takimi';
/** Şanzıman takımı bir bütün olarak sökülür (mars-motoru ile aynı vektör: aşağı ve sola). */
const SOK = [0.2, -0.3, 0.12]; // öne-aşağı: sol ön teker göbeğine çarpmasın

// Yerel ölçüler
const Z_CAN = [0.088, 0.2155]; // çan gövdesi (debriyaj haznesi)
const Z_KUTU = [0.2145, 0.405]; // dişli kutusu gövdesi
const Z_KAPAK = [0.405, 0.42];
const Z_AKS_SOL = 0.425; // sol yarım mil, kutu kapağından başlar
const Z_AKS_SAG = 0.085; // sağ yarım mil, çan gövdesinin sağ yüzünden (blok yüzü z 0.085)
const Z_GOBEK = 0.645; // dış mafsal gövdesi göbek rulmanının 3 mm gerisinde biter
const ORAN = [[18, 62], [27, 53], [35, 45], [41, 39], [45, 35], [49, 31]]; // [giriş, çıkış] diş sayısı, toplam 80
const Z_CIFT = [0.268, 0.292, 0.316, 0.34, 0.364, 0.388]; // dişli çiftlerinin z merkezleri
const FINAL = [14, 52]; // son tahrik: pinyon, halka dişli
const Z_FINAL = 0.234;

/** 4 noktalı yamuk dişli düz dişli (eksen Z, z=0 merkezli); az üçgenle gerçek diş sayısı. */
function spurGear(S, teeth, m, width, bore = 0) {
  const ra = (m * (teeth + 2)) / 2;
  const rf = (m * (teeth - 2.5)) / 2;
  const step = TAU / teeth;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    for (const [f, r] of [[0, rf], [0.22, ra], [0.5, ra], [0.72, rf]]) {
      const a = (i + f) * step;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }
  const holes = [];
  if (bore > 0) {
    const h = [];
    for (let i = 0; i < 20; i++) h.push([Math.cos((-i / 20) * TAU) * bore, Math.sin((-i / 20) * TAU) * bore]);
    holes.push(h);
  }
  return S.extrudeProfile(pts, width, { bevel: 0, holes });
}

export function build(ctx) {
  const { S, M, D, V, part } = ctx;
  const H = makeHelpers(ctx);
  const { cylZ, boxAt, rbox, prismZ, latheZ, rod, hexZ, circle, hull } = H;
  const meshes = (at, list) => makeMeshes(ctx, H, at, list);

  const I = [D.krankX, D.krankY]; // giriş mili = krank ekseni
  const [dx, dy] = D.diferansiyel;
  const u = [(dx - I[0]), (dy - I[1])];
  const ul = Math.hypot(...u);
  const O = [I[0] + (u[0] / ul) * 0.09, I[1] + (u[1] / ul) * 0.09]; // çıkış mili
  const mOran = (2 * 0.09) / 80; // giriş-çıkış mili arası 90 mm, diş toplamı 80
  const mFinal = (2 * Math.hypot(dx - O[0], dy - O[1])) / (FINAL[0] + FINAL[1]);

  // ───────────────────────── Şanzıman ─────────────────────────
  {
    const at = D.sanzimanMerkez;
    const poly = (cs, n = 40) => hull(cs.flatMap(([c, r]) => circle(c[0], c[1], r, n)));
    // çan gövdesi: debriyajı saran halka, diferansiyel tarafı şişkin; arka (blok) tarafı açık
    const can = [prismZ(poly([[I, 0.165], [[dx, dy], 0.105]], 48), Z_CAN[0], Z_CAN[1], { bevel: 0.003, holes: [circle(I[0], I[1], 0.147, 48)] })];
    const kutu = [prismZ(poly([[I, 0.08], [O, 0.09], [[dx, dy], 0.05]]), Z_KUTU[0], Z_KUTU[1], { bevel: 0.003 })];
    kutu.push(prismZ(poly([[I, 0.074], [O, 0.084], [[dx, dy], 0.044]]), Z_KAPAK[0], Z_KAPAK[1], { bevel: 0.002 }));
    // seçici gövdesi, motor takozu ayağı (ice.js: takoz braketi y 0.576'dan başlar)
    kutu.push(rbox([1.375, 0.485, 0.33], [0.09, 0.05, 0.12], 0.008));
    kutu.push(boxAt(1.405, 1.475, 0.47, 0.574, 0.38, 0.47));
    // çan gövdesi dış nervürleri
    for (const a of [0.9, 2.2, 3.6, 5.2]) {
      kutu.push(S.xf(S.box(0.05, 0.008, 0.115), { p: [I[0] + Math.cos(a) * 0.166, I[1] + Math.sin(a) * 0.166, 0.151], r: [0, 0, a] }));
    }
    const bolts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      bolts.push(hexZ(I[0] + Math.cos(a) * 0.156, I[1] + Math.sin(a) * 0.156, 0.2155, 0.221, 0.007)); // çan-blok cıvataları
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      bolts.push(hexZ(I[0] + Math.cos(a) * 0.058, I[1] + Math.sin(a) * 0.058, 0.42, 0.426, 0.0055)); // kapak cıvataları
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.5;
      bolts.push(hexZ(O[0] + Math.cos(a) * 0.066, O[1] + Math.sin(a) * 0.066, 0.42, 0.426, 0.0055));
    }

    // iç düzen: giriş/çıkış milleri, altı dişli çifti, son tahrik pinyonu, yataklar
    const inner = [
      cylZ(0.0095, 0.127, 0.41, I[0], I[1], 14), // giriş mili (debriyaj diskinin kanallı bölgesi dahil)
      cylZ(0.012, 0.225, 0.403, O[0], O[1], 14), // çıkış mili
      cylZ(0.02, 0.215, 0.226, I[0], I[1], 18),
      cylZ(0.02, 0.397, 0.407, I[0], I[1], 18),
      cylZ(0.026, 0.397, 0.407, O[0], O[1], 18),
    ];
    ORAN.forEach(([zi, zo], k) => {
      const z = Z_CIFT[k];
      inner.push(S.xf(spurGear(S, zi, mOran, 0.018), { p: [I[0], I[1], z] }));
      inner.push(S.xf(spurGear(S, zo, mOran, 0.018), { p: [O[0], O[1], z] }));
    });
    inner.push(S.xf(spurGear(S, FINAL[0], mFinal, 0.018), { p: [O[0], O[1], Z_FINAL] }));

    // seçici kolları (iki halat ucu: seçme ve vites)
    const levers = [
      rod([1.345, 0.51, 0.275], [1.345, 0.545, 0.275], 0.0045, 10),
      S.xf(S.sphere(0.008, 10, 8), { p: [1.345, 0.545, 0.275] }),
      rod([1.4, 0.51, 0.345], [1.4, 0.545, 0.345], 0.0045, 10),
      S.xf(S.sphere(0.008, 10, 8), { p: [1.4, 0.545, 0.345] }),
      boxAt(1.33, 1.41, 0.508, 0.512, 0.265, 0.355), // kol bağlantı plakası
    ];
    // hız sensörü ve geri vites müşiri (gövdenin arka yüzünde)
    const sens = [];
    for (const z of [0.27, 0.33]) {
      sens.push(H.cylX(0.011, 1.285, 1.3205, 0.4, z, 16));
      sens.push(boxAt(1.268, 1.288, 0.392, 0.408, z - 0.008, z + 0.008));
    }
    part({
      id: 'sanziman', system: 'aktarma', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[[...can, ...kutu], M.aluminyum], [[...inner, ...bolts], M.celik], [levers, M.celikKoyu], [sens, M.plastik]]),
      detach: SOK, explode: [0.1, -0.15, 0.45],
    });
  }

  // ───────────────────────── Debriyaj ─────────────────────────
  {
    const at = [I[0], I[1], 0.17];
    const [x, y] = I;
    const disc = [
      latheZ([[0.0105, 0.127], [0.022, 0.127], [0.022, 0.152], [0.0105, 0.152], [0.0105, 0.127]], x, y, 28), // kanallı göbek
      latheZ([[0.022, 0.1292], [0.105, 0.1292], [0.105, 0.1328], [0.022, 0.1328], [0.022, 0.1292]], x, y, 64), // disk plakası
    ];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      disc.push(cylZ(0.006, 0.1292, 0.1328, x + Math.cos(a) * 0.035, y + Math.sin(a) * 0.035, 10)); // sönümleme yayı penceresi yuvaları
    }
    // balata (sürtünme) halkaları
    const lining = [
      latheZ([[0.065, 0.1265], [0.105, 0.1265], [0.105, 0.1295], [0.065, 0.1295], [0.065, 0.1265]], x, y, 64),
      latheZ([[0.065, 0.1325], [0.105, 0.1325], [0.105, 0.1355], [0.065, 0.1355], [0.065, 0.1325]], x, y, 64),
    ];
    const plate = [latheZ([[0.055, 0.138], [0.104, 0.138], [0.104, 0.15], [0.055, 0.15], [0.055, 0.138]], x, y, 64)];
    const cover = [latheZ([
      [0.108, 0.1255], [0.1185, 0.1255], [0.1185, 0.13], [0.115, 0.133], [0.115, 0.157], [0.06, 0.186], [0.045, 0.186],
      [0.045, 0.1835], [0.058, 0.1835], [0.112, 0.155], [0.112, 0.131], [0.108, 0.131], [0.108, 0.1255],
    ], x, y, 64)];
    // bilyalı bastırma rulmanı ve çatal
    const fork = [
      latheZ([[0.0205, 0.19], [0.032, 0.19], [0.032, 0.212], [0.0205, 0.212], [0.0205, 0.19]], x, y, 32),
      rod([x - 0.008, y - 0.03, 0.2], [x + 0.015, y + 0.08, 0.206], 0.007, 12),
      S.xf(S.sphere(0.01, 12, 8), { p: [x + 0.015, y + 0.082, 0.206] }),
    ];
    part({
      id: 'debriyaj', system: 'aktarma', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[disc, M.celikKoyu], [lining, M.plastikAcik], [plate, M.dokum], [[...cover, ...fork], M.celik]]),
      detach: SOK, explode: [0, 0, 0.25],
    });
  }

  // ───────────────────────── Diferansiyel ─────────────────────────
  {
    const at = D.diferansiyel;
    const [x, y] = [dx, dy];
    const car = [
      latheZ([[0, 0.098], [0.032, 0.098], [0.046, 0.102], [0.056, 0.122], [0.056, 0.155], [0, 0.155]], x, y, 40), // sağ yarı
      latheZ([[0, 0.215], [0.056, 0.215], [0.056, 0.222], [0.0665, 0.222], [0.0665, 0.246], [0.056, 0.246], [0.056, 0.268], [0.044, 0.288], [0.03, 0.298], [0, 0.298]], x, y, 40), // sol yarı + halka dişli flanşı
      cylZ(0.03, Z_AKS_SAG, 0.1, x, y, 20), // sağ çıkış yuvası
      cylZ(0.028, 0.298, 0.43, x, y, 20), // sol çıkış tüpü
    ];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + Math.PI / 4;
      car.push(cylZ(0.007, 0.15, 0.22, x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05, 10)); // pencere ayakları
    }
    const ring = [S.xf(spurGear(S, FINAL[1], mFinal, 0.016, 0.066), { p: [x, y, Z_FINAL] })];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      ring.push(hexZ(x + Math.cos(a) * 0.071, y + Math.sin(a) * 0.071, 0.2425, 0.2475, 0.0042));
    }
    const gears = [
      H.cylX(0.006, x - 0.045, x + 0.045, y, 0.185, 10), // planet mili (çapraz mil)
      H.cylY(0.006, y - 0.045, y + 0.045, x, 0.185, 10),
      S.xf(S.cyl(0.0165, 0.007, 0.022, 16), { r: [0, 0, -HALF], p: [x + 0.027, y, 0.185] }), // planet dişlileri
      S.xf(S.cyl(0.0165, 0.007, 0.022, 16), { r: [0, 0, HALF], p: [x - 0.027, y, 0.185] }),
      S.xf(S.cyl(0.0165, 0.007, 0.022, 16), { p: [x, y + 0.027, 0.185] }),
      S.xf(S.cyl(0.0165, 0.007, 0.022, 16), { r: [Math.PI, 0, 0], p: [x, y - 0.027, 0.185] }),
      S.xf(S.cyl(0.012, 0.026, 0.022, 20), { r: [HALF, 0, 0], p: [x, y, 0.166] }), // yan dişliler (aks dişlileri)
      S.xf(S.cyl(0.012, 0.026, 0.022, 20), { r: [-HALF, 0, 0], p: [x, y, 0.204] }),
    ];
    part({
      id: 'diferansiyel', system: 'aktarma', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[car, M.dokum], [ring, M.celikKoyu], [gears, M.celik]]),
      detach: SOK, explode: [0.15, -0.2, 0.3],
    });
  }

  // ───────────────────────── Yarım miller (homokinetik mafsallı) ─────────────────────────
  for (const side of [1, -1]) {
    const zIn = side > 0 ? Z_AKS_SOL : Z_AKS_SAG;
    const zOut = side * Z_GOBEK;
    const s = Math.sign(zOut - zIn);
    const L = Math.abs(zOut - zIn);
    const hIn = 0.055;
    const hOut = 0.05;
    const R = L - hIn - hOut;
    const bIn = Math.min(0.12, 0.38 * R);
    const bOut = Math.min(0.14, 0.42 * R);
    const [x, y] = [dx, dy];
    const P = (z) => [x, y, z];
    const zi1 = zIn + s * hIn; // iç mafsal gövdesi biter
    const zo0 = zOut - s * hOut; // dış mafsal gövdesi başlar
    const at = [x, y, (zIn + zOut) / 2];

    const steel = [
      rod(P(zi1), P(zo0), 0.0145, 16), // mil
      rod(P(zOut), P(side * 0.738), 0.0145, 14), // kanallı uç, göbekten geçer
      hexZ(x, y, Math.min(side * 0.733, side * 0.748), Math.max(side * 0.733, side * 0.748), 0.0185), // göbek somunu
    ];
    // iç mafsal (üç ayaklı): flanşlı gövde
    steel.push(H.latheAlong([[0, 0], [0.044, 0], [0.044, 0.005], [0.04, 0.007], [0.04, hIn - 0.008], [0.03, hIn], [0, hIn]], P(zIn), P(zi1), 28));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      steel.push(cylZ(0.0045, Math.min(zIn, zIn - s * 0.004), Math.max(zIn, zIn - s * 0.004), x + Math.cos(a) * 0.036, y + Math.sin(a) * 0.036, 6)); // flanş cıvata başları
    }
    // dış mafsal (bilyalı): fıçı biçimli gövde
    steel.push(H.latheAlong([[0, 0], [0.036, 0], [0.045, 0.012], [0.045, 0.038], [0.032, hOut], [0, hOut]], P(zo0), P(zOut), 28));

    const boots = [];
    // iç körük: büyük ucu gövdede, küçük ucu milde
    const bi0 = zi1 + s * bIn;
    boots.push(H.latheAlong(H.bellows(0.0195, 0.041, bIn, bIn > 0.08 ? 6 : 3), P(bi0), P(zi1), 28));
    // dış körük
    const bo0 = zo0 - s * bOut;
    boots.push(H.latheAlong(H.bellows(0.0195, 0.0425, bOut, bOut > 0.08 ? 6 : 3), P(bo0), P(zo0), 28));
    for (const z of [bi0, bo0]) boots.push(S.xf(S.torus(0.0215, 0.0025, 8, 24), { p: P(z) })); // küçük kelepçeler
    for (const z of [zi1 + s * 0.002, zo0 - s * 0.002]) boots.push(S.xf(S.torus(z === zi1 + s * 0.002 ? 0.0415 : 0.043, 0.0025, 8, 28), { p: P(z) })); // büyük kelepçeler

    part({
      id: side > 0 ? 'aks-mili-sol' : 'aks-mili-sag', info: 'aks-mili', system: 'aktarma', variants: V.ALL, at,
      meshes: meshes(at, [[steel, M.celik], [boots, M.kaucuk]]),
      detach: [0, -0.05, side * 0.5], explode: [0.25, -0.1, side * 0.55],
    });
  }

  // ───────────────────────── Vites halatları ─────────────────────────
  {
    const at = [0.9, 0.45, 0.15];
    const [bx0, by0, bz0] = E.vitesKoluTabani;
    const A = [[bx0, by0 - 0.005, bz0 + 0.02], [0.45, 0.33, 0.04], [0.7, 0.32, 0.06], [0.92, 0.4, 0.09], [1.02, 0.48, 0.14], [1.15, 0.53, 0.2], [1.27, 0.55, 0.255], [1.345, 0.548, 0.275]];
    const B = [[bx0, by0 - 0.005, bz0 - 0.02], [0.45, 0.325, 0.0], [0.7, 0.315, 0.03], [0.92, 0.395, 0.07], [1.03, 0.47, 0.17], [1.17, 0.53, 0.26], [1.3, 0.55, 0.33], [1.4, 0.548, 0.345]];
    const sheath = [A, B].map((p) => S.tube(p, 0.0055, { segments: 120, radial: 8 }));
    const ends = [];
    for (const p of [A, B]) {
      for (const q of [p[0], p[p.length - 1]]) ends.push(S.xf(S.sphere(0.0085, 10, 8), { p: q }));
    }
    for (const p of [A, B]) {
      // ayar kovanı: hat ortasına yakın metal manşon
      const q = p[3];
      const d = [p[4][0] - p[2][0], p[4][1] - p[2][1], p[4][2] - p[2][2]];
      const l = Math.hypot(...d);
      ends.push(H.along(S.cyl(0.0085, 0.0085, 0.05, 10), [q[0] - (d[0] / l) * 0.025, q[1] - (d[1] / l) * 0.025, q[2] - (d[2] / l) * 0.025], [q[0] + (d[0] / l) * 0.025, q[1] + (d[1] / l) * 0.025, q[2] + (d[2] / l) * 0.025]));
    }
    part({
      id: 'vites-halatlari', system: 'aktarma', variants: V.ICE, at, group: GRUP,
      meshes: meshes(at, [[sheath, M.kaucuk], [ends, M.celik]]),
      detach: SOK, explode: [0.1, 0.3, 0.2],
    });
  }
}
