/**
 * Kaporta ve gövde: monokok gövde iskeleti, dış sac paneller, tamponlar, darbe kirişleri,
 * radyatör ızgarası, camlar, yan aynalar, farlar, stoplar ve yakıt/şarj kapağı.
 * Tüm dış paneller aynı analitik gövde yüzeyinden ~4 mm panel boşluklarıyla kesilir.
 */
import { Vector3 } from 'three';
import {
  ARCH_R, DECK_C, HOOD_C, LEN, archY, beltY, clamp, creaseY, deckX, deckY, deckZ, drop, hoodX, hoodY, hoodZ,
  lAtX, lerp, outward, rail, railY, railZ, rockerY, roof, shell, side as sideSurf, sideZ, smooth, inset, hoodInset, deckInset,
} from './body-surface.js';

const linspace = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** Verilen kırılma noktaları arasını bölerek ızgara düğümleri üretir. */
const steps = (knots, n) => {
  const out = [knots[0]];
  for (let i = 1; i < knots.length; i++) {
    const k = Array.isArray(n) ? n[i - 1] : n;
    for (let j = 1; j <= k; j++) out.push(lerp(knots[i - 1], knots[i], j / k));
  }
  return out;
};
const J = 1e-4; // sıçramalı kenarlarda (kemer ağzı, far başlangıcı) iki düğüm arası
const GAP = 0.004; // panel aralığı

// Panel sınırları (araç x'i)
const FRONT_DOOR = [-0.146, 0.898];
const REAR_DOOR = [-1.1, -0.15];
const FENDER_X1 = 1.797;
const HEAD_L0 = 0.504; // farın ızgara tarafındaki ucu (plan eğrisi, ortadan uzaklık)
const HEAD_L1 = lAtX(1.804);
const TAIL_L0 = lAtX(-1.93);
const TAIL_L1 = LEN - 0.564;
const REAR_BUMPER_X = -1.744;
const BUMPER_TOP = 0.655;

/** Dünya koordinatlarında kurulan geometriyi parça merkezine (`at`) taşır. */
function toLocal(geo, at) {
  geo.translate(-at[0], -at[1], -at[2]);
  return geo;
}

/** İki 3B nokta arasına kutu profil kiriş yerleştirir. */
function beamBetween(S, p0, p1, w, h) {
  const a = new Vector3(...p0);
  const b = new Vector3(...p1);
  const dir = new Vector3().subVectors(b, a);
  const len = dir.length();
  const mid = new Vector3().addVectors(a, b).multiplyScalar(0.5);
  // Y ekseni +dir yönüne bakacak şekilde yönelim
  const g = S.box(w, len, h);
  const yaw = Math.atan2(dir.x, dir.z);
  const horiz = Math.hypot(dir.x, dir.z);
  const pitch = Math.atan2(horiz, dir.y);
  // Eksen yönlendirmesi: önce Z=0 düzleminde X etrafında pitch, sonra Y etrafında yaw
  S.xf(g, { r: [pitch, 0, 0] });
  S.xf(g, { r: [0, yaw, 0], p: [mid.x, mid.y, mid.z] });
  return g;
}

/** Monokok gövde iskeleti (dış paneller sökülünce görünen taşıyıcı güvenlik kafesi). */
function buildSkeleton(S, D) {
  const dark = []; // M.celikKoyu: taban sacı, tünel, marşpiyeller, yangın duvarı, traversler
  const light = []; // M.celik: güvenlik kafesi (A/B/C direkleri, tavan rayları, ön/arka şasi kolları, amortisör kuleleri)

  // 1) Ana yolcu taban sacı (alt yüz y = 0.26, EV bataryası y ≤ 0.25'in üstünde)
  // Ön ve arka ayak bölgesi: yangın duvarından (x 0.93) arka koltuk basamağına (x -0.55) kadar.
  for (const side of [1, -1]) {
    dark.push(S.xf(S.box(1.48, 0.012, 0.63), { p: [0.19, D.tabanY + 0.006, side * 0.435] }));
  }
  // Orta tünel (z ±0.12, tepe y = 0.36, altı egzoz için boş)
  dark.push(S.xf(S.box(1.74, 0.012, 0.24), { p: [0.06, D.tunelYukseklik - 0.006, 0] }));
  for (const side of [1, -1]) {
    dark.push(S.xf(S.box(1.74, 0.10, 0.012), { p: [0.06, D.tabanY + 0.05, side * 0.118] }));
  }

  // Arka koltuk basamağı (heel board) ve koltuk altı yükseltilmiş taban: yakıt deposu (tepe ≈0.38),
  // pompa modülü (≈0.42) ve torsiyon kirişi bu tabanın altında kalır; arka koltuk (alt yüz 0.43) üstüne oturur.
  dark.push(S.xf(S.box(0.012, 0.17, 1.48), { r: [0, 0, 0.25], p: [-0.575, 0.344, 0] }));
  dark.push(S.xf(S.box(0.47, 0.014, 1.48), { p: [-0.83, 0.428, 0] }));
  // Arka koltuk altı düz sahanlık + bagaj tabanı (stepne/LPG yuvası [-1.88, 0.34, 0] üstünde temiz çevre)
  dark.push(S.xf(S.box(0.52, 0.014, 1.42), { p: [-1.32, 0.445, 0] }));
  // Bagaj taban yan kanatları ve arka panel (stepne yuvası etrafında açık orta boşluk)
  for (const side of [1, -1]) {
    dark.push(S.xf(S.box(0.58, 0.014, 0.32), { p: [-1.86, 0.455, side * 0.56] }));
  }
  dark.push(S.xf(S.box(0.16, 0.014, 0.88), { p: [-2.08, 0.455, 0] }));
  // Arka bagaj eşik duvarı
  dark.push(S.xf(S.box(0.025, 0.24, 1.18), { p: [-2.12, 0.57, 0] }));

  // Taban enine traversleri (koltuk bağlantıları ve yanal darbe rijitliği)
  for (const tx of [0.46, -0.15, -0.78]) {
    for (const side of [1, -1]) {
      dark.push(S.xf(S.box(0.075, 0.045, 0.62), { p: [tx, D.tabanY + 0.028, side * 0.44] }));
    }
  }
  // Kutu kesitli marşpiyeller (yan eşikler, EV bataryası z=±0.68'in dışında)
  for (const side of [1, -1]) {
    dark.push(S.xf(S.roundedBox(1.94, 0.088, 0.082, 0.012, 2), { p: [0.0, 0.268, side * 0.785] }));
  }

  // Yangın duvarı (x = 0.95: motor bölmesi / kabin ayrımı)
  dark.push(S.xf(S.box(0.024, 0.58, 1.52), { p: [D.torpidoX, 0.56, 0] }));
  // Ön cam altı su kanalı (cowl plenum kutusu)
  dark.push(S.xf(S.roundedBox(0.11, 0.08, 1.48, 0.012, 2), { p: [0.955, 0.885, 0] }));

  // --- Üst güvenlik kafesi ve ön/arka şasi kolları (M.celik) ---
  for (const side of [1, -1]) {
    // Ön şasi kolları (yangın duvarından ön darbe kirişi flanşına: z = ±0.46, motor/şanzıman/radyatör dışı)
    light.push(S.xf(S.roundedBox(0.98, 0.085, 0.068, 0.008, 2), { p: [1.44, 0.44, side * 0.46] }));
    // Ön darbe kirişi bağlantı flanş plakası
    light.push(S.xf(S.box(0.016, 0.12, 0.11), { p: [1.93, 0.44, side * 0.46] }));
    // Şasi kolu — yangın duvarı alt diyagonal köprüsü
    light.push(beamBetween(S, [0.96, 0.44, side * 0.46], [0.68, 0.29, side * 0.56], 0.055, 0.055));

    // McPherson amortisör kuleleri (D.onGozlerUst = [1.32, 0.86], z = ±0.58)
    light.push(S.xf(S.cyl(0.088, 0.105, 0.14, 24), { p: [D.onGozlerUst[0], D.onGozlerUst[1] - 0.07, side * 0.58] }));
    light.push(
      S.xf(S.disc({ outer: 0.095, inner: 0.036, thickness: 0.016, segments: 24 }), {
        r: [Math.PI / 2, 0, 0],
        p: [D.onGozlerUst[0], D.onGozlerUst[1] - 0.008, side * 0.58],
      }),
    );
    // Üst çamurluk taşıyıcı kolu (shotgun rail: A direği tabanından ön panele, kulenin dışından)
    light.push(
      S.tube(
        [
          [0.95, 0.87, side * 0.72],
          [1.32, 0.85, side * 0.66],
          [1.72, 0.78, side * 0.60],
          [1.96, 0.73, side * 0.50],
        ],
        0.028,
        { segments: 18, radial: 8 },
      ),
    );
    // Amortisör kulesi — şasi kolu ön ve arka destek dikmeleri
    light.push(beamBetween(S, [1.24, 0.82, side * 0.47], [1.16, 0.46, side * 0.455], 0.04, 0.04));
    light.push(beamBetween(S, [1.40, 0.82, side * 0.47], [1.50, 0.46, side * 0.455], 0.04, 0.04));

    // A direği alt menteşe dikmesi
    light.push(beamBetween(S, [0.92, 0.28, side * 0.78], [0.94, 0.89, side * 0.76], 0.055, 0.055));
    // A direği üst, tavan yan rayı ve C direği: boyalı yan sacın 5 cm içinde, aynı ray eğrisini izler
    const inner = (u, d = 0.05) => [u - (u > 0 ? 0.02 : -0.02), railY(u) - drop(u, d), side * (sideZ(u, railY(u)) - 0.05)];
    light.push(S.tube([0.86, 0.66, 0.44, 0.22, 0.05].map((u) => inner(u)), 0.024, { segments: 18, radial: 8 }));
    light.push(S.tube([0.05, -0.12, -0.35, -0.6, -0.85].map((u) => inner(u)), 0.024, { segments: 16, radial: 8 }));
    light.push(S.tube([-0.85, -1.05, -1.25, -1.45].map((u) => inner(u, 0.06)), 0.028, { segments: 16, radial: 8 }));
    // B direği (tabandan tavana kesintisiz yanal güvenlik sütunu)
    light.push(
      S.tube(
        [
          [-0.15, 0.28, side * 0.765],
          [-0.15, 0.94, side * 0.765],
          [-0.15, 1.18, side * (sideZ(-0.15, 1.18) - 0.052)],
          [-0.15, 1.37, side * (sideZ(-0.15, 1.37) - 0.052)],
        ],
        0.034,
        { segments: 16, radial: 8 },
      ),
    );

    // Arka şasi kolları (kick-up'tan arka darbe kirişi flanşına)
    light.push(S.xf(S.roundedBox(1.12, 0.078, 0.064, 0.008, 2), { p: [-1.48, 0.48, side * 0.48] }));
    // Arka tekerlek davlumbaz iç kemer yayı
    const rArchPts = [];
    for (let k = 0; k <= 10; k++) {
      const ang = (k / 10) * Math.PI;
      rArchPts.push([-1.32 - Math.cos(ang) * 0.36, 0.36 + Math.sin(ang) * 0.36, side * 0.59]);
    }
    light.push(S.tube(rArchPts, 0.026, { segments: 16, radial: 8 }));
    // Arka amortisör üst bağlantı takoz yuvası
    light.push(S.xf(S.cyl(0.055, 0.065, 0.14, 16), { p: [-1.32, 0.68, side * 0.56] }));
  }

  // Ön radyatör taşıyıcı çerçevesi (üst bağlama kirişi + yan dikmeler)
  light.push(S.xf(S.roundedBox(0.055, 0.045, 1.04, 0.008, 2), { p: [1.97, 0.74, 0] }));
  for (const side of [1, -1]) {
    light.push(beamBetween(S, [1.93, 0.44, side * 0.46], [1.97, 0.74, side * 0.48], 0.042, 0.042));
  }

  // Tavan enine traversleri (ön cam üstü, B direği, arka cam üstü): tavan sacının 3,5 cm altında
  for (const u of [0.02, -0.18, -0.83]) {
    const pts = [-0.9, -0.5, 0, 0.5, 0.9].map((w) => {
      const q = roof(u, w, new Vector3());
      return [q.x, q.y - 0.036, q.z];
    });
    light.push(S.tube(pts, 0.018, { segments: 16, radial: 8 }));
  }

  // Arka pandizot (arka koltuk üstü şapkalık) enine yapısal kirişi
  light.push(S.xf(S.box(0.07, 0.045, 1.42), { p: [-1.42, 0.96, 0] }));
  // Kabin içi torpido altı enine direksiyon/gösterge taşıyıcı borusu (CCB)
  light.push(S.xf(S.cyl(0.022, 0.022, 1.48, 12), { r: [Math.PI / 2, 0, 0], p: [0.82, 0.84, 0] }));

  return { darkGeo: S.merge(dark), lightGeo: S.merge(light) };
}

/** Alüminyum darbe kirişi + ezilme kutuları (ön/arka). */
function buildCrashBeam(S, { front }) {
  const s = front ? 1 : -1;
  // Kirişler tampon kabuğunun içinde kalsın (önceki değerlerde uçlar tamponu ~3 cm deliyordu).
  const beamX = front ? 2.13 : -2.17;
  const beamY = front ? 0.44 : 0.48;
  const zRail = front ? 0.46 : 0.48;
  const railX = front ? 1.94 : -2.01;

  // Hafif yaylı ekstrüde alüminyum kiriş
  const parts = [];
  const nSeg = 14;
  const halfZ = front ? 0.54 : 0.52;
  const curveDepth = front ? 0.075 : 0.06;
  const pts = [];
  for (let i = 0; i <= nSeg; i++) {
    const t = -1 + (2 * i) / nSeg;
    pts.push([beamX - s * curveDepth * t * t, beamY, t * halfZ]);
  }
  // Kutu profil kirişi kalın şeritlerden oluştur
  for (let i = 0; i < nSeg; i++) {
    parts.push(beamBetween(S, pts[i], pts[i + 1], 0.052, 0.092));
  }
  // İki yanda ezilme kutuları (crush cans) + montaj flanşları
  for (const side of [1, -1]) {
    const z = side * zRail;
    const xEnd = beamX - s * curveDepth * Math.pow(zRail / halfZ, 2) - s * 0.025;
    const len = Math.abs(xEnd - railX);
    const midX = (xEnd + railX) / 2;
    // Sekizgen ezilme kutusu + takviye boğumları
    parts.push(S.xf(S.cyl(0.042, 0.048, len, 8), { r: [0, 0, Math.PI / 2], p: [midX, beamY, z] }));
    parts.push(S.xf(S.box(0.014, 0.115, 0.105), { p: [railX + s * 0.008, beamY, z] }));
  }
  return S.merge(parts);
}

/** Yüzeyin sağ/sol eşleniği. */
const mirror = (surf, side) => (side > 0 ? surf : (a, b, out) => {
  surf(a, b, out);
  out.z = -out.z;
  return out;
});
const offShell = (off) => (l, y, out) => shell(l, y, out, off);
/** Yan cam yüzeyinin d kadar içi/dışı. */
const offSide = (d) => (x, y, out) => {
  sideSurf(x, y, out);
  out.z += d;
  return out;
};

// ── Far ve stop sınırları ──
const headTop = (l) => {
  shell(l, 0.7, tmpV);
  return beltY(tmpV.x) - 0.005;
};
const headK = (l) => clamp((l - HEAD_L0) / (HEAD_L1 - HEAD_L0), 0, 1);
const headBottom = (l) => headTop(l) - lerp(0.098, 0.03, headK(l) ** 1.15);
const tailTop = (l) => {
  shell(l, 0.7, tmpV);
  return beltY(tmpV.x) - 0.03;
};
const tailK = (l) => clamp((l - TAIL_L0) / (TAIL_L1 - TAIL_L0), 0, 1);
const tailBottom = (l) => tailTop(l) - lerp(0.075, 0.135, smooth(tailK(l) * 1.6));
const tmpV = new Vector3();

/** Lamba yuvası: dış yüzeyden içeri çukur (arka yüz + dört duvar). map(k, v) → [l, y]. */
function bucket(S, map, depth, { sgn = 1, off = 0 } = {}) {
  const ks = linspace(0, 1, 14);
  const wall = (fn, us) =>
    S.panel({ surf: mirror(fn, sgn), us, vs: [0, 0.5, 1], thickness: 0.003, hem: 0.0005, outward });
  const at = (k, v, d, out) => {
    const [l, y] = map(k, v);
    return shell(l, y, out, off - d * depth(k));
  };
  return S.merge([
    S.panel({ surf: mirror((k, v, o) => at(k, v, 1, o), sgn), us: ks, vs: [0, 0.5, 1], thickness: 0.003, hem: 0.0005, outward }),
    wall((k, d, o) => at(k, 0, d, o), ks),
    wall((k, d, o) => at(k, 1, d, o), ks),
    wall((v, d, o) => at(0, v, d, o), [0, 0.5, 1]),
    wall((v, d, o) => at(1, v, d, o), [0, 0.5, 1]),
  ]);
}

/** Yüzeyi izleyen çubuk/şerit: l0→l1 boyunca y(l) çizgisinde h yüksekliğinde. */
const strip = (S, l0, l1, y, h, off, thickness, sgn = 1, n = 16) =>
  S.panel({
    surf: mirror(offShell(off), sgn),
    map: (l, v) => [l, y(l) + v * h],
    us: linspace(l0, l1, n),
    vs: [-0.5, 0.5],
    thickness,
    hem: Math.min(0.0015, h / 4),
    outward,
  });

// Ön yüz satırları: alt kenar, alt hava girişi (alt/üst), ızgara (alt/üst), üst kenar
const INTAKE = [0.262, 0.379]; // üstünde darbe kirişinin önünü kapatan dolu bant kalır
const GRILLE = [0.51, 0.684];
const GRILLE_L = 0.42;
/** Izgara yanları yukarı doğru açılır. */
const grilleShift = (u, y) => {
  const a = Math.abs(u);
  const hat = clamp(1 - Math.abs(a - GRILLE_L) / 0.075, 0, 1);
  return Math.sign(u) * hat * lerp(-0.055, 0, clamp((y - GRILLE[0]) / (GRILLE[1] - GRILLE[0]), 0, 1)) * smooth((y - INTAKE[1]) / 0.08);
};

/** Ön tampon: boyalı kabuk (ızgara, alt giriş ve yan hava perdesi delikli) + siyah alt parçalar. */
function buildFrontBumper(S) {
  const L = lAtX(FENDER_X1 + GAP);
  const half = [0, 0.12, 0.24, 0.345, GRILLE_L, 0.5, 0.5 + J, 0.6, 0.62, 0.7, 0.78, 0.86, 0.94, L];
  const us = [...half.slice(1).reverse().map((v) => -v), ...half];
  const rowY = (l, k) => {
    const a = Math.abs(l);
    shell(a, 0.5, tmpV);
    const y0 = rockerY(tmpV.x);
    const ys = a <= 0.5 ? [y0, ...INTAKE, ...GRILLE, beltY(tmpV.x)] : [y0, ...INTAKE];
    if (a > 0.5) {
      const top = headBottom(Math.max(a, HEAD_L0)) - GAP;
      ys.push(lerp(INTAKE[1], top, 0.45), lerp(INTAKE[1], top, 0.88), top);
    }
    const i = Math.min(Math.floor(k), 4);
    return lerp(ys[i], ys[i + 1], k - i);
  };
  const paintGeo = S.panel({
    surf: shell,
    map: (u, k) => {
      const y = rowY(u, k);
      return [u + grilleShift(u, y), y];
    },
    us,
    vs: steps([0, 1, 2, 3, 4, 5], [2, 3, 3, 3, 2]),
    mask: (u, k) => {
      const a = Math.abs(u);
      if (k > 1 && k < 2) return !(a < 0.5 || (a > 0.62 && a < 0.78));
      if (k > 3 && k < 4) return a > GRILLE_L;
      return true;
    },
    thickness: 0.012,
    hem: 0.003,
    outward,
  });

  const trim = [];
  // Alt hava girişi: petek yerine yatay kanatlar + iki dikme + yüzeyi izleyen çerçeve
  for (const y of [0.284, 0.32, 0.356]) trim.push(strip(S, -0.505, 0.505, () => y, 0.011, -0.016, 0.03, 1, 20));
  for (const l of [-0.25, 0.25]) trim.push(strip(S, l - 0.006, l + 0.006, () => 0.32, 0.12, -0.02, 0.026, 1, 1));
  // Girişin arkası: koyu hava kanalı
  trim.push(strip(S, -0.52, 0.52, () => 0.318, 0.14, -0.065, 0.003, 1, 20));
  // Yan hava perdeleri: içeri çukur, tek dikey kanat
  for (const sgn of [1, -1]) {
    const map = (k, v) => [lerp(0.616, 0.784, k), lerp(INTAKE[0] - 0.004, INTAKE[1] + 0.004, v)];
    trim.push(bucket(S, map, () => 0.045, { sgn, off: -0.004 }));
    trim.push(strip(S, 0.66, 0.672, () => 0.32, 0.12, -0.008, 0.03, sgn, 1));
  }
  // Alt dudak (splitter): tampon altından 18 mm öne taşar
  trim.push(
    S.panel({
      surf: (l, t, out) => {
        shell(l, 0.24, out, lerp(-0.05, 0.016, t));
        out.y = 0.213 + 0.012 * smooth((Math.abs(l) - 0.55) / 0.4);
        return out;
      },
      us: linspace(-0.96, 0.96, 28),
      vs: [0, 0.5, 1],
      thickness: 0.012,
      hem: 0.003,
      outward: () => UP,
    }),
  );
  // Radyatör üst kapağı: kaput dudağının altındaki boşluğu kapatır
  trim.push(
    S.panel({
      surf: (l, t, out) => {
        shell(l, 0.7, tmpV);
        const y = beltY(tmpV.x) - 0.014;
        inset(l, lerp(0.002, 0.085, t), out);
        out.y = y;
        return out;
      },
      us: linspace(-0.98, 0.98, 30),
      vs: [0, 0.5, 1],
      thickness: 0.003,
      hem: 0.001,
      outward: () => UP,
    }),
  );
  for (const sgn of [1, -1]) trim.push(seal(S, lAtX(FENDER_X1 + GAP / 2), 0.235, 0.77, -0.018, sgn));
  return { paintGeo, trimGeo: S.merge(trim) };
}
const UP = new Vector3(0, 1, 0);

/** Arka tampon: boyalı kabuk + alt siyah difüzör ve kanatçıkları + reflektör yuvaları. */
function buildRearBumper(S) {
  const L = LEN - lAtX(REAR_BUMPER_X - GAP);
  const D0 = 0.64;
  const half = [0, 0.15, 0.3, 0.45, 0.55, D0, 0.72, 0.8, 0.9, 1.0, 1.1, L];
  const us = [...half.slice(1).reverse().map((v) => -v), ...half].map((v) => LEN + v);
  const yAt = (l, k) => {
    shell(l, 0.5, tmpV);
    const ys = [rockerY(tmpV.x), 0.375, BUMPER_TOP];
    const i = Math.min(Math.floor(k), 1);
    return lerp(ys[i], ys[i + 1], k - i);
  };
  const paintGeo = S.panel({
    surf: shell,
    map: (l, k) => [l, yAt(l, k)],
    us,
    vs: steps([0, 1, 2], [4, 9]),
    mask: (l, k) => k > 1 || Math.abs(l - LEN) > D0,
    thickness: 0.012,
    hem: 0.003,
    outward,
  });
  const diff = [
    S.panel({
      surf: offShell(-0.012),
      map: (l, k) => [l, lerp(0.262, 0.385, k)],
      us: linspace(LEN - D0 - 0.01, LEN + D0 + 0.01, 20),
      vs: linspace(0, 1, 5),
      thickness: 0.008,
      hem: 0.003,
      outward,
    }),
  ];
  for (const z of [-0.3, -0.1, 0.1, 0.3]) diff.push(strip(S, LEN - z - 0.004, LEN - z + 0.004, () => 0.312, 0.09, 0.014, 0.03, 1, 1));
  // Tampon üst derzi
  diff.push(strip(S, LEN - L + 0.01, LEN + L - 0.01, () => BUMPER_TOP + GAP / 2, 0.03, -0.018, 0.002, 1, 40));
  return { paintGeo, trimGeo: S.merge(diff) };
}

/** Radyatör ızgarası: yüzeyi izleyen yatay kanatlar + krom çerçeve (markasız). */
function buildGrille(S) {
  const slats = [];
  const n = 7;
  const edge = (y) => GRILLE_L + grilleShift(GRILLE_L, y);
  for (let i = 0; i < n; i++) {
    const y = lerp(GRILLE[0] + 0.014, GRILLE[1] - 0.014, i / (n - 1));
    slats.push(strip(S, -edge(y), edge(y), () => y, 0.0075, -0.012, 0.028, 1, 18));
  }
  for (const l of [-0.21, 0, 0.21]) slats.push(strip(S, l - 0.004, l + 0.004, () => (GRILLE[0] + GRILLE[1]) / 2, GRILLE[1] - GRILLE[0], -0.022, 0.018, 1, 1));
  const ring = [];
  const push = (l, y) => ring.push(shell(l, y, new Vector3(), 0.001));
  const yb = GRILLE[0] + 0.002;
  const yt = GRILLE[1] - 0.002;
  for (const l of linspace(-edge(yb) + 0.01, edge(yb) - 0.01, 10)) push(l, yb);
  for (const y of linspace(yb + 0.012, yt - 0.012, 4)) push(edge(y) - 0.002, y);
  for (const l of linspace(edge(yt) - 0.01, -edge(yt) + 0.01, 10)) push(l, yt);
  for (const y of linspace(yt - 0.012, yb + 0.012, 4)) push(-edge(y) + 0.002, y);
  return { slatsGeo: S.merge(slats), frameGeo: S.tube(ring, 0.0065, { segments: 120, radial: 8, closed: true, tension: 0.4 }) };
}

/** Çamurluk kemerinin içe dönen dudağı. */
function archReturn(S, axleX, side, a0, a1) {
  const c = new Vector3(axleX, 0.316, 0);
  const inw = new Vector3();
  return S.panel({
    surf: mirror((a, d, out) => {
      const x = axleX + Math.cos(a) * (ARCH_R - 0.001);
      const y = 0.316 + Math.sin(a) * (ARCH_R - 0.001);
      shell(lAtX(x), y, out);
      out.z -= d;
      return out;
    }, side),
    us: linspace(a0, a1, 28),
    vs: [0.001, 0.035],
    thickness: 0.002,
    hem: 0.0005,
    outward: (p) => inw.set(c.x - p.x, c.y - p.y, 0),
  });
}

/** Kemer kesitli panelde x düğümleri: kemer çevresinde yoğun, ağızlarda çift düğüm. */
function archXs(x0, x1, axleX) {
  const xs = linspace(x0, x1, 14);
  for (const e of [axleX - ARCH_R, axleX + ARCH_R]) xs.push(e - J, e + J);
  for (let i = 1; i < 26; i++) xs.push(axleX - Math.cos((i / 26) * Math.PI) * (ARCH_R - J));
  const s = xs.filter((x) => x >= x0 - 1e-9 && x <= x1 + 1e-9).sort((a, b) => a - b);
  const keep = [s[0]];
  for (const x of s) if (x - keep[keep.length - 1] > J * 1.5 || Math.abs(Math.abs(x - axleX) - ARCH_R) < J * 1.5) if (x > keep[keep.length - 1]) keep.push(x);
  return keep;
}
/** Yan panel satırları: 0 alt kenar, 1 karakter çizgisi, 2 bel çizgisi; çizgi çevresinde sık. */
const SIDE_ROWS = [0, 0.05, 0.14, 0.26, 0.4, 0.54, 0.67, 0.78, 0.86, 0.92, 0.96, 1, 1.07, 1.16, 1.28, 1.45, 1.65, 1.84, 2];
const sideRow = (x, lo, hi, v) => (v <= 1 ? lerp(lo, creaseY(x), v) : lerp(creaseY(x), hi, v - 1));
/** Derz fitili: iki panel arasındaki boşluğun arkasını kapatan siyah dikey bant. */
const seal = (S, l, y0, y1, off, sgn) =>
  S.panel({
    surf: mirror(offShell(off), sgn),
    map: (u, v) => [u, lerp(y0, y1, v)],
    us: [l - 0.016, l + 0.016],
    vs: linspace(0, 1, 14),
    thickness: 0.002,
    hem: 0.0005,
    outward,
  });
const lowerY = (x) => archY(x) ?? rockerY(x);

/** Omuz çizgisi ile kaput/bagaj kapağı arasındaki yatay şerit. */
function shoulderStrip(S, l0, l1, insetFn, topY, side) {
  const inner = new Vector3();
  return S.panel({
    surf: mirror((l, t, out) => {
      shell(l, 0.6, tmpV);
      const x = tmpV.x;
      inset(l, insetFn(x) - GAP, inner);
      inner.y = topY(inner.x, inner.z);
      shell(l, beltY(x), out);
      out.lerp(inner, t);
      out.y += Math.sin(clamp(t, 0, 1) * Math.PI) * 0.05 * insetFn(x);
      return out;
    }, side),
    us: linspace(l0, l1, 22),
    vs: linspace(0, 1, 5),
    thickness: 0.008,
    outward: () => UP,
  });
}

/** Ön çamurluk: kemer kesitli yan yüz + üst omuz + kemer dudağı. */
function buildFrontFender(S, D, side) {
  const x0 = FRONT_DOOR[1] + GAP;
  const skin = S.panel({
    surf: mirror((l, y, o) => shell(l, y, o), side),
    map: (x, v) => [lAtX(x), sideRow(x, lowerY(x), beltY(x), v)],
    us: archXs(x0, FENDER_X1, D.onAksX),
    vs: SIDE_ROWS,
    thickness: 0.008,
    outward,
  });
  const top = shoulderStrip(S, lAtX(FENDER_X1), lAtX(x0), hoodInset, hoodY, side);
  return S.merge([skin, top, archReturn(S, D.onAksX, side, 0.02, Math.PI - 0.02)]);
}

/** C direğinin tavan tarafındaki genişliği; arka cam bunun içinden başlar. */
const cWidth = (u) => 0.03 + 0.135 * smooth((-0.88 - u) / 0.66);

/** Arka yan panel: kemer kesitli yan yüz, stop yuvası, C direği ve bagaj omzu. */
function buildRearQuarter(S, D, side) {
  const x1 = REAR_DOOR[0] - GAP;
  const xs = archXs(REAR_BUMPER_X + J, x1, D.arkaAksX);
  const ls = [...xs.reverse().map(lAtX)];
  const lb = lAtX(REAR_BUMPER_X);
  ls.push(lb + J, ...steps([lb + 0.05, TAIL_L0 - GAP], 3), ...steps([TAIL_L0 - GAP, TAIL_L1], 16).slice(1));
  const skin = S.panel({
    surf: mirror((l, y, o) => shell(l, y, o), side),
    map: (l, k) => {
      shell(l, 0.6, tmpV);
      const x = tmpV.x;
      const yLo = l <= lb ? lowerY(x) : BUMPER_TOP + GAP;
      const ys = [yLo, tailBottom(l) - GAP, tailTop(l) + GAP, beltY(x)];
      const i = Math.min(Math.floor(k), 2);
      return [l, lerp(ys[i], ys[i + 1], k - i)];
    },
    us: ls,
    vs: [...SIDE_ROWS.filter((v) => v <= 1), 1.04, 1.12, 1.25, 1.45, 1.7, 2, 2.5, 3],
    mask: (l, k) => !(l > TAIL_L0 - GAP && k > 1 && k < 2),
    thickness: 0.008,
    outward,
  });
  const cPillar = S.panel({
    surf: mirror((u, b, o) => rail(u, b, o), side),
    map: (u, v) => {
      const a = -cWidth(u);
      const b = Math.max(railY(u) - beltY(u), 0.004) + 0.006;
      return [u, v < 0 ? -v * a : v * b];
    },
    us: linspace(-1.565, x1, 14),
    vs: [-1, -0.75, -0.5, -0.25, -0.1, 0, 0.05, 0.12, 0.25, 0.45, 0.7, 1],
    thickness: 0.01,
    outward,
  });
  const deck = shoulderStrip(S, lAtX(-1.5), TAIL_L1, deckInset, deckY, side);
  return S.merge([skin, cPillar, deck, archReturn(S, D.arkaAksX, side, 0.95, Math.PI - 0.02)]);
}

/** Yan rayın d içinden geçen çizgi bel çizgisine kadar hangi x'e uzanıyor (ön uç)? */
function frontLimit(d, margin = 0.004) {
  let a = 0.3;
  let b = 0.92;
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    if (railY(m) - drop(m, d) > beltY(m) + margin) a = m;
    else b = m;
  }
  return a;
}
const FRAME_IN = 0.046; // boyalı ray ile kapı çerçevesi arasındaki derz
const FRAME_OUT = 0.076; // çerçevenin cam tarafı
const glassTop = (x) => railY(x) - drop(x, FRAME_OUT - 0.006);
const SAIL_X = 0.655; // ayna üçgeni burada başlar

/** Kapı: sac + kol; pencere çerçevesi, bel fitili, ayna üçgeni ve iç döşeme ayrı malzeme. */
function buildDoor(S, D, { front, side }) {
  const [x0, x1] = front ? FRONT_DOOR : REAR_DOOR;
  const m = (f) => mirror(f, side);
  const lo = (x) => (front ? rockerY(x) + 0.058 : Math.max(rockerY(x) + 0.058, archY(x) ?? 0));
  const skin = S.panel({
    surf: m((l, y, o) => shell(l, y, o)),
    map: (x, v) => [lAtX(x), sideRow(x, lo(x), beltY(x) - 0.002, v)],
    us: front ? linspace(x0, x1, 14) : linspace(x0, x1, 30),
    vs: SIDE_ROWS,
    thickness: 0.018,
    outward,
  });
  // Kapı kolu: gövde renginde tutamak, arkasında çukur
  const hx = front ? 0.0 : -0.95;
  const hy = beltY(hx) - 0.1;
  const l0 = lAtX(hx + 0.085);
  const l1 = lAtX(hx - 0.085);
  const handle = S.panel({
    surf: m((l, y, o) => {
      const t = clamp((l - l0) / (l1 - l0), 0, 1);
      return shell(l, y, o, 0.004 + 0.02 * Math.sin(Math.PI * clamp(t * 1.15, 0, 1)) ** 0.5);
    }),
    map: (l, v) => [l, hy + v * 0.0125],
    us: linspace(l0, l1, 12),
    vs: [-1, -0.5, 0, 0.5, 1],
    thickness: 0.009,
    hem: 0.004,
    outward,
  });

  const trim = [];
  trim.push(strip(S, l0 + 0.012, l1 - 0.012, () => hy, 0.044, 0.0012, 0.002, side, 6));
  const uF = front ? frontLimit(FRAME_OUT) : x1;
  const uR = front ? x0 : x0 + 0.002;
  // Kapı fitilleri: ön kapı A ve B direği derzini, arka kapı arka kenarı kapatır
  for (const x of front ? [x1 + GAP / 2, x0 - GAP / 2] : [x0 - GAP / 2]) {
    trim.push(seal(S, lAtX(x), Math.max(rockerY(x) + 0.058, (archY(x - 0.016) ?? 0) + 0.03), beltY(x) - 0.012, -0.024, side));
  }
  // Üst çerçeve
  trim.push(
    S.panel({
      surf: m((u, b, o) => rail(u, b, o)),
      map: (u, v) => [u, drop(u, lerp(FRAME_IN, FRAME_OUT, v))],
      us: linspace(uR, uF, 18),
      vs: [0, 0.5, 1],
      thickness: 0.02,
      outward,
    }),
  );
  // Dikey çerçeveler (B direği tarafı; arka kapıda C direği tarafı da)
  const post = (a, b) =>
    trim.push(
      S.panel({
        surf: m(offSide(-0.001)),
        map: (x, v) => [x, lerp(beltY(x) - 0.004, glassTop(x), v)],
        us: [a, (a + b) / 2, b],
        vs: linspace(0, 1, 6),
        thickness: 0.02,
        outward,
      }),
    );
  if (front) post(x0, x0 + 0.044);
  else {
    post(x1 - 0.044, x1);
    post(x0 + 0.004, x0 + 0.04);
  }
  // Ayna üçgeni
  if (front) {
    trim.push(
      S.panel({
        surf: m(offSide(0.001)),
        map: (x, v) => [x, lerp(beltY(x) - 0.004, Math.max(glassTop(x), beltY(x)), v)],
        us: linspace(SAIL_X, frontLimit(FRAME_OUT - 0.006, 0.001), 8),
        vs: [0, 0.5, 1],
        thickness: 0.012,
        outward,
      }),
    );
  }
  // Bel fitili
  trim.push(
    S.panel({
      surf: m(offSide(0.0035)),
      map: (x, v) => [x, beltY(x) + lerp(-0.006, 0.013, v)],
      us: linspace(x0 + 0.004, front ? frontLimit(FRAME_OUT - 0.006) : x1 - 0.004, 14),
      vs: [0, 1],
      thickness: 0.012,
      outward,
    }),
  );
  // İç döşeme ve kolçak
  const card = (l, y, o) => shell(l, y, o, -0.05);
  trim.push(
    S.panel({
      surf: m(card),
      map: (x, v) => [lAtX(x), lerp(lo(x) + 0.04, beltY(x) - 0.012, v)],
      us: front ? linspace(x0 + 0.03, x1 - 0.05, 8) : linspace(x0 + 0.05, x1 - 0.03, 14),
      vs: linspace(0, 1, 5),
      thickness: 0.006,
      outward,
    }),
  );
  const ax = front ? 0.3 : -0.55;
  shell(lAtX(ax), 0.68, tmpV);
  trim.push(S.xf(S.roundedBox(front ? 0.42 : 0.34, 0.05, 0.05, 0.014, 2), { p: [ax, 0.68, side * (tmpV.z - 0.078)] }));
  return { paintGeo: S.merge([skin, handle]), trimGeo: S.merge(trim) };
}

/** Kaput. */
function buildHood(S) {
  const xr = (w) => 0.946 + 0.028 * (1 - w * w);
  return S.panel({
    surf: (u, w, out) => {
      const xs = lerp(xr(1), HOOD_C.x, u);
      const z = w * lerp(hoodZ(xs), HOOD_C.z, smooth((u - 0.985) / 0.015));
      const x = lerp(xr(w), hoodX(Math.abs(w) * HOOD_C.z), u);
      return out.set(x, lerp(hoodY(x, z), beltY(x + 0.056 * (1 - 0.4 * (z / 0.556) ** 2)) + 0.001, smooth((u - 0.86) / 0.14)), z);
    },
    us: [...linspace(0, 0.86, 18), 0.89, 0.92, 0.945, 0.965, 0.985, 1],
    vs: linspace(-1, 1, 44),
    thickness: 0.014,
    hem: 0.003,
    outward: () => UP,
  });
}

/** Bagaj kapağı: üst güverte, spoyler dudağı ve arka yüz tek yüzey; plaka yuvası + krom çıta ayrı. */
function buildTrunkLid(S) {
  const W = 0.556;
  const back = new Vector3(-1, 0.6, 0);
  const paintGeo = S.panel({
    surf: (t, w, out) => {
      if (t <= 1) {
        const xf = -1.556 - 0.07 * (1 - w * w);
        const xs = lerp(-1.556, DECK_C.x, t);
        const z = w * deckZ(xs);
        const x = lerp(xf, deckX(Math.abs(w) * DECK_C.z), t);
        return out.set(x, deckY(x, z), z);
      }
      const q = t - 1;
      const zE = w * DECK_C.z;
      const xE = deckX(Math.abs(zE));
      const yE = deckY(xE, zE);
      shell(LEN - w * W, lerp(yE, BUMPER_TOP + GAP, q), out);
      const k = smooth(q / 0.09); // güverte kenarından arka yüze yumuşak dönüş
      out.x = lerp(xE, out.x, k);
      out.z = lerp(zE, out.z, k);
      return out;
    },
    us: [...linspace(0, 0.88, 12), 0.93, 0.965, 0.985, 1.0, 1.015, 1.03, 1.05, 1.07, 1.09, 1.12, 1.2, 1.32, 1.45, 1.6, 1.8, 2],
    vs: linspace(-1, 1, 22),
    thickness: 0.012,
    hem: 0.003,
    outward: () => back,
  });
  const trimGeo = S.merge([
    strip(S, LEN - 0.3, LEN + 0.3, () => 0.795, 0.15, 0.001, 0.006, 1, 14),
    strip(S, LEN - 0.32, LEN + 0.32, () => 0.882, 0.018, 0.012, 0.014, 1, 14),
    ...[1, -1].map((sgn) => seal(S, TAIL_L1 + 0.003, BUMPER_TOP, 0.97, -0.018, sgn)),
  ]);
  return { paintGeo, trimGeo };
}

/** Boş plaka: yüzeyi izleyen düz levha (uv 0–1). */
function buildPlate(S, front) {
  const c = front ? 0 : LEN;
  const [x, y] = [shell(c, front ? 0.45 : 0.795, tmpV, front ? 0.012 : 0.01).x, front ? 0.45 : 0.795];
  const g = S.box(0.52, 0.112, 0.006);
  return S.xf(g, { r: [0, front ? Math.PI / 2 : -Math.PI / 2, 0], p: [x, y, 0] });
}

/** Yan cam (kapı camı). */
function buildSideGlass(S, front, side) {
  const [a, b] = front ? [FRONT_DOOR[0] + 0.036, SAIL_X + 0.008] : [REAR_DOOR[0] + 0.034, REAR_DOOR[1] - 0.036];
  return S.panel({
    surf: mirror(offSide(-0.008), side),
    map: (x, v) => [x, lerp(beltY(x) - 0.01, glassTop(x) + 0.004, v)],
    us: linspace(a, b, 14),
    vs: linspace(0, 1, 8),
    thickness: 0,
    outward,
  });
}

/** Ön/arka cam: tavan yüzeyinin devamı; kenarları siyah seramik bantla (doku) biter. */
function buildScreen(S, front) {
  const edge = front ? () => 0.041 : (u) => cWidth(u) + 0.001;
  return S.panel({
    surf: roof,
    map: (u, w) => [u, w * (1 - edge(u) / railZ(u))],
    us: front ? linspace(0.058, 0.892, 16) : linspace(-1.545, -0.862, 16),
    vs: linspace(-1, 1, 20),
    thickness: 0,
    outward: () => UP,
  });
}

/** Far: siyah yuva, krom çerçeveli iki mercek, gündüz farı şeridi, saydam dış cam. */
function buildHeadlight(S, side) {
  const map = (k, v) => {
    const l = lerp(HEAD_L0, HEAD_L1, k);
    return [l, lerp(headBottom(l), headTop(l), v)];
  };
  const housing = bucket(S, map, (k) => lerp(0.07, 0.022, k), { sgn: side, off: -0.002 });
  const chrome = [];
  for (const [k, r] of [[0.16, 0.034], [0.42, 0.029]]) {
    const [l, y] = map(k, 0.55);
    const p = shell(l, y, new Vector3(), -0.04);
    const yaw = -lerp(0.12, 0.45, k);
    const at = { r: [0, side * yaw, 0], p: [p.x, p.y, side * p.z] };
    chrome.push(S.xf(S.xf(S.lathe([[r * 0.8, -0.02], [r * 0.82, 0.012], [r, 0.02], [r * 1.06, 0.014], [r * 1.06, -0.02]], 28), { r: [0, 0, -Math.PI / 2] }), at));
    chrome.push(S.xf(S.xf(S.sphere(r * 0.78, 20, 14), { s: [0.5, 1, 1] }), at));
  }
  const led = [
    S.panel({
      surf: mirror(offShell(-0.012), side),
      map: (k, v) => {
        const l = lerp(HEAD_L0 + 0.012, HEAD_L1 - 0.03, k);
        return [l, headBottom(l) + 0.008 + v * 0.008];
      },
      us: linspace(0, 1, 18),
      vs: [0, 1],
      thickness: 0.004,
      hem: 0.001,
      outward,
    }),
  ];
  const lens = S.panel({ surf: mirror((l, y, o) => shell(l, y, o), side), map, us: linspace(0, 1, 18), vs: linspace(0, 1, 6), thickness: 0, outward });
  return { housingGeo: housing, chromeGeo: S.merge(chrome), ledGeo: S.merge(led), lensGeo: lens };
}

/** Stop lambası: koyu yuva, iki ışık çizgisi, kırmızı dış cam. */
function buildTaillight(S, side) {
  const map = (k, v) => {
    const l = lerp(TAIL_L0, TAIL_L1 - 0.003, k);
    return [l, lerp(tailBottom(l), tailTop(l), v)];
  };
  const housing = bucket(S, map, (k) => lerp(0.02, 0.045, k), { sgn: side, off: -0.002 });
  const line = (v0) =>
    S.panel({
      surf: mirror(offShell(-0.01), side),
      map: (k, v) => {
        const [l, y] = map(lerp(0.05, 0.96, k), v0);
        return [l, y + v * 0.011];
      },
      us: linspace(0, 1, 16),
      vs: [0, 1],
      thickness: 0.006,
      hem: 0.001,
      outward,
    });
  const lens = S.panel({ surf: mirror((l, y, o) => shell(l, y, o), side), map, us: linspace(0, 1, 18), vs: linspace(0, 1, 6), thickness: 0, outward });
  return { housingGeo: housing, ledGeo: S.merge([line(0.2), line(0.72)]), lensGeo: lens };
}

/** Yan ayna: yumuşak köşeli kapak, ayak ve ayna camı. */
function buildMirror(S, side) {
  const c = [0.7, 1.045, side * 0.9];
  const cap = S.sphere(1, 28, 20);
  const pos = cap.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const q = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.sign(v) * Math.abs(v) ** 0.72);
    pos.setXYZ(i, Math.max(q[0] * 0.062, -0.022), q[1] * 0.058 * (1 - 0.1 * q[2] * side), q[2] * 0.086);
  }
  cap.computeVertexNormals();
  S.xf(cap, { r: [0, side * -0.16, 0], p: c });
  const stalk = beamBetween(S, [0.735, 0.985, side * (sideZ(0.735, 0.985) - 0.01)], [0.705, 1.0, side * 0.87], 0.05, 0.022);
  const glass = S.xf(S.roundedBox(0.004, 0.088, 0.142, 0.0019, 1), { r: [0, side * -0.16, 0], p: [c[0] - 0.0235, c[1], c[2] - side * 0.004] });
  return { capGeo: cap, stalkGeo: stalk, glassGeo: glass };
}

/** Kapılar sökülünce de yerinde kalan boyalı yan sac: A direği, tavan yan rayı ve marşpiyel. */
function buildBodySide(S, side) {
  const railBand = S.panel({
    surf: mirror((u, b, o) => rail(u, b, o), side),
    map: (u, v) => {
      const a = u < -0.86 ? cWidth(u) : lerp(0.03, 0.037, smooth(u / 0.2));
      const b = Math.min(drop(u, FRAME_IN - GAP), railY(u) - beltY(u) + 0.012);
      return [u, v < 0 ? v * a : v * b];
    },
    us: linspace(REAR_DOOR[0], 0.925, 34),
    vs: [-1, -0.6, -0.25, 0, 0.2, 0.45, 0.72, 1],
    thickness: 0.012,
    outward,
  });
  const x = 1.32 - ARCH_R - 0.001;
  const sill = S.panel({
    surf: mirror((l, y, o) => shell(l, y, o), side),
    map: (px, v) => [lAtX(px), rockerY(px) + v * 0.054],
    us: linspace(-x, x, 24),
    vs: [0, 0.35, 0.7, 1],
    thickness: 0.012,
    outward,
  });
  return S.merge([railBand, sill]);
}

/** Plastik davlumbazlar ve ön cam altı ızgarası. */
function buildLiners(S, D) {
  const parts = [];
  for (const side of [1, -1]) {
    for (const ax of [D.onAksX, D.arkaAksX]) {
      const inw = new Vector3();
      parts.push(
        S.panel({
          surf: (a, z, out) => out.set(ax + Math.cos(a) * 0.392, 0.316 + Math.sin(a) * 0.392, side * z),
          us: linspace(-0.18, Math.PI + 0.18, 26),
          vs: [0.5, 0.66, 0.83],
          thickness: 0.003,
          hem: 0.0005,
          outward: (p) => inw.set(ax - p.x, 0.316 - p.y, 0),
        }),
        // iç duvar: tekerlek boşluğunu motor bölmesinden/bagajdan ayırır
        S.panel({
          surf: (a, r, out) => out.set(ax + Math.cos(a) * r, 0.316 + Math.sin(a) * r, side * 0.5),
          us: linspace(0.02, Math.PI - 0.02, 26),
          vs: [0.2, 0.3, 0.392],
          thickness: 0.003,
          hem: 0.0005,
          outward: () => inw.set(0, 0, side),
        }),
      );
    }
  }
  const a = new Vector3();
  parts.push(
    S.panel({
      surf: (w, t, out) => {
        roof(0.886, w, a);
        const xh = 0.968 + 0.028 * (1 - w * w);
        return out.set(lerp(a.x - 0.012, xh, t), lerp(a.y - 0.006, hoodY(xh, a.z) - 0.028, t), a.z * 0.985);
      },
      us: linspace(-0.93, 0.93, 22),
      vs: [0, 0.35, 0.7, 1],
      thickness: 0.006,
      outward: () => UP,
    }),
  );
  return S.merge(parts);
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;
  /** Gövde parçası: meshes = [[geometri, malzeme], …] araç koordinatlarında verilir. */
  const add = (id, info, at, meshes, detach, explode) =>
    part({ id, info, system: 'govde', variants: V.ALL, at, meshes: meshes.map(([g, m]) => mesh(toLocal(g, at), m)), detach, explode });
  const SIDES = [[1, 'sol'], [-1, 'sag']];

  // 1. Monokok gövde: güvenlik kafesi, taban, boyalı yan sac (direkler + marşpiyel), davlumbazlar
  const { darkGeo, lightGeo } = buildSkeleton(S, D);
  add(
    'govde-iskeleti', 'govde-iskeleti', [0, 0.65, 0],
    [
      [lightGeo, M.celik],
      [darkGeo, M.celikKoyu],
      [S.merge([buildBodySide(S, 1), buildBodySide(S, -1)]), M.boya],
      [buildLiners(S, D), M.plastik],
    ],
    [0, 0.95, 0], [0, 0.3, 0],
  );

  // 2. Tavan (+ köpekbalığı yüzgeci anten)
  const roofShell = S.panel({
    surf: roof,
    map: (u, w) => [u, w * (1 - 0.034 / railZ(u))],
    us: linspace(-0.856, 0.052, 18),
    vs: linspace(-1, 1, 20),
    thickness: 0.012,
    outward: () => UP,
  });
  const sharkFin = S.extrudeProfile([[-0.075, 0], [0.075, 0], [0.03, 0.022], [-0.035, 0.05], [-0.062, 0.05]], 0.03, { bevel: 0.01 });
  S.xf(sharkFin, { r: [0, 0, 0.05], p: [-0.7, roof(-0.7, 0, new Vector3()).y - 0.004, 0] });
  add('tavan', 'tavan', [-0.4, 1.44, 0], [[S.merge([roofShell, sharkFin]), M.boya]], [0, 0.78, 0], [0, 0.88, 0]);

  // 3–4. Kaput ve bagaj kapağı
  add('kaput', 'kaput', [1.58, 0.86, 0], [[buildHood(S), M.boya]], [0.15, 0.75, 0], [0.38, 0.82, 0]);
  const lid = buildTrunkLid(S);
  add(
    'bagaj-kapagi', 'bagaj-kapagi', [-1.96, 0.92, 0],
    [[lid.paintGeo, M.boya], [lid.trimGeo, M.siyahParlak], [buildPlate(S, false), M.plaka]],
    [-0.25, 0.65, 0], [-0.55, 0.72, 0],
  );

  for (const [side, tag] of SIDES) {
    // 5–8. Kapılar
    const f = buildDoor(S, D, { front: true, side });
    add(`on-kapi-${tag}`, 'on-kapi', [0.38, 0.65, side * 0.85], [[f.paintGeo, M.boya], [f.trimGeo, M.siyahParlak]], [0, 0, side * 0.72], [0.06, 0.1, side * 0.88]);
    const r = buildDoor(S, D, { front: false, side });
    add(`arka-kapi-${tag}`, 'arka-kapi', [-0.62, 0.68, side * 0.85], [[r.paintGeo, M.boya], [r.trimGeo, M.siyahParlak]], [0, 0, side * 0.72], [-0.18, 0.1, side * 0.88]);

    // 9–12. Çamurluklar
    add(`on-camurluk-${tag}`, 'on-camurluk', [1.44, 0.68, side * 0.84], [[buildFrontFender(S, D, side), M.boya]], [0.12, 0.18, side * 0.68], [0.42, 0.25, side * 0.78]);
    add(`arka-camurluk-${tag}`, 'arka-camurluk', [-1.62, 0.78, side * 0.83], [[buildRearQuarter(S, D, side), M.boya]], [-0.15, 0.18, side * 0.68], [-0.45, 0.25, side * 0.78]);
  }

  // 13–14. Tamponlar
  const fb = buildFrontBumper(S);
  add('on-tampon', 'on-tampon', [2.06, 0.44, 0], [[fb.paintGeo, M.boya], [fb.trimGeo, M.plastik], [buildPlate(S, true), M.plaka]], [0.78, 0, 0], [0.92, 0, 0]);
  const rb = buildRearBumper(S);
  add('arka-tampon', 'arka-tampon', [-2.12, 0.48, 0], [[rb.paintGeo, M.boya], [rb.trimGeo, M.plastik]], [-0.78, 0, 0], [-0.92, 0, 0]);

  // 15–16. Darbe kirişleri
  add('on-darbe-kirisi', 'on-darbe-kirisi', [2.08, 0.44, 0], [[buildCrashBeam(S, { front: true }), M.aluminyum]], [0.58, 0, 0], [0.68, 0, 0]);
  add('arka-darbe-kirisi', 'arka-darbe-kirisi', [-2.12, 0.48, 0], [[buildCrashBeam(S, { front: false }), M.aluminyum]], [-0.58, 0, 0], [-0.68, 0, 0]);

  // 17. Radyatör ızgarası
  const gr = buildGrille(S);
  add('radyator-izgarasi', 'radyator-izgarasi', [2.21, 0.61, 0], [[gr.slatsGeo, M.siyahParlak], [gr.frameGeo, M.krom]], [0.88, 0.06, 0], [1.06, 0.08, 0]);

  // 18–19. Ön ve arka cam
  add('on-cam', 'on-cam', [0.51, 1.18, 0], [[buildScreen(S, true), M.camOn]], [0.38, 0.55, 0], [0.48, 0.78, 0]);
  add('arka-cam', 'arka-cam', [-1.2, 1.22, 0], [[buildScreen(S, false), M.camArka]], [-0.38, 0.55, 0], [-0.48, 0.78, 0]);

  for (const [side, tag] of SIDES) {
    // 20–23. Kapı camları
    add(`yan-cam-on-${tag}`, 'yan-cam', [0.22, 1.18, side * 0.72], [[buildSideGlass(S, true, side), M.cam]], [0, 0.18, side * 0.85], [0.06, 0.28, side * 1.04]);
    add(`yan-cam-arka-${tag}`, 'yan-cam', [-0.64, 1.2, side * 0.72], [[buildSideGlass(S, false, side), M.cam]], [0, 0.18, side * 0.85], [-0.18, 0.28, side * 1.04]);

    // 24–25. Yan aynalar
    const mir = buildMirror(S, side);
    add(`yan-ayna-${tag}`, 'yan-ayna', [0.71, 1.02, side * 0.88], [[mir.capGeo, M.boya], [mir.stalkGeo, M.siyahParlak], [mir.glassGeo, M.ayna]], [0.05, 0.12, side * 0.88], [0.16, 0.22, side * 1.1]);

    // 26–29. Farlar ve stoplar
    const hl = buildHeadlight(S, side);
    add(`far-${tag}`, 'far', [2.04, 0.71, side * 0.62], [[hl.housingGeo, M.plastik], [hl.chromeGeo, M.krom], [hl.ledGeo, M.led], [hl.lensGeo, M.far]], [0.68, 0.12, side * 0.22], [0.85, 0.22, side * 0.36]);
    const tl = buildTaillight(S, side);
    add(`stop-${tag}`, 'stop-lambasi', [-2.16, 0.85, side * 0.64], [[tl.housingGeo, M.plastik], [tl.ledGeo, M.ledKirmizi], [tl.lensGeo, M.stop]], [-0.68, 0.12, side * 0.22], [-0.85, 0.22, side * 0.36]);
  }

  // 30. Yakıt / şarj dolum kapağı (D.dolumKapagi, sağ arka çamurluk)
  const [fx, fy] = D.dolumKapagi;
  const flap = S.panel({
    surf: mirror(offShell(0.0022), -1),
    map: (u, v) => {
      // köşeleri yuvarlatılmış kare
      const k = 1 - 0.13 * (u * v) ** 2;
      return [lAtX(fx + u * k * 0.078), fy + v * k * 0.072];
    },
    us: linspace(-1, 1, 10),
    vs: linspace(-1, 1, 10),
    thickness: 0.006,
    hem: 0.003,
    outward,
  });
  add('yakit-kapagi', 'yakit-kapagi', [...D.dolumKapagi], [[flap, M.boya]], [0, 0.05, -0.78], [-0.45, 0.28, -0.92]);
}
