/**
 * Kaporta ve gövde: monokok gövde iskeleti, dış sac paneller, tamponlar, darbe kirişleri,
 * radyatör ızgarası, camlar, yan aynalar, farlar, stoplar ve yakıt/şarj kapağı.
 * Tüm dış paneller aynı analitik gövde yüzeyinden ~4 mm panel boşluklarıyla kesilir.
 */
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

// --- Yerel gövde ölçü sabitleri (D ile uyumlu) ---
const ARCH_R = 0.375; // çamurluk kemeri kesit yarıçapı (teker 0.316 + 59 mm boşluk)
const FRONT_DOOR_X0 = -0.146;
const FRONT_DOOR_X1 = 0.898;
const REAR_DOOR_X0 = -1.10;
const REAR_DOOR_X1 = -0.15;
const PANEL_GAP = 0.004;

/** X boyunca bel çizgisi yarı genişliği (burun/kuyruk plan daralması + çamurluk kabartması). */
function halfWidthBelt(x) {
  let w = 0.878;
  // Ön ve arka çamurluk omuz kabartması
  const fHaunch = Math.exp(-Math.pow((x - 1.32) / 0.42, 2));
  const rHaunch = Math.exp(-Math.pow((x + 1.32) / 0.48, 2));
  w += 0.014 * fHaunch + 0.015 * rHaunch;
  // Burun daralması (x > 1.55)
  if (x > 1.55) {
    const t = clamp((x - 1.55) / (2.24 - 1.55), 0, 1);
    w *= 1 - 0.34 * Math.pow(t, 2.25);
  }
  // Kuyruk daralması (x < -1.55)
  if (x < -1.55) {
    const t = clamp((-1.55 - x) / (2.31 - 1.55), 0, 1);
    w *= 1 - 0.27 * Math.pow(t, 2.15);
  }
  return w;
}

/** X boyunca bel çizgisi / omuz yüksekliği (önden arkaya hafif dinamik yükseliş). */
function beltY(x) {
  if (x >= 0.98) {
    const t = clamp((x - 0.98) / (2.22 - 0.98), 0, 1);
    return 0.945 - 0.225 * Math.pow(t, 1.55);
  }
  if (x >= -1.55) {
    const t = (0.98 - x) / (0.98 + 1.55);
    return lerp(0.945, 1.015, smooth(t));
  }
  const t = clamp((-1.55 - x) / (2.30 - 1.55), 0, 1);
  return 1.015 - 0.032 * Math.pow(t, 1.8);
}

/** Alt marşpiyel / tampon alt kenar yüksekliği. */
function rockerY(x) {
  if (x > 1.68) {
    const t = clamp((x - 1.68) / (2.24 - 1.68), 0, 1);
    return lerp(0.215, 0.232, smooth(t));
  }
  if (x < -1.68) {
    const t = clamp((-1.68 - x) / (2.31 - 1.68), 0, 1);
    return lerp(0.225, 0.275, smooth(t));
  }
  return 0.22;
}

/** Tekerlek kemeri alt sınırı (çamurluk ve arka kapı kesiti için). */
function archCutY(x, axleX, r = ARCH_R, baseY = 0.316) {
  const dx = x - axleX;
  const d2 = r * r - dx * dx;
  if (d2 <= 0) return -1;
  return baseY + Math.sqrt(d2);
}

/** Bel çizgisi altındaki yan gövde profili: altta içe çekik, ortada dolgun, üstte omuz kırımı. */
function flankHalfZ(x, y) {
  const y0 = rockerY(x);
  const y1 = beltY(x);
  const s = clamp((y - y0) / Math.max(y1 - y0, 0.05), 0, 1);
  const wb = halfWidthBelt(x);
  // Altta -55 mm içe çekik, s=0.45'te tam genişlik, s=0.78'de keskin omuz çizgisi, üstte -24 mm içe dönüş
  const belly = Math.sin(s * Math.PI) * 0.022;
  const lowerTuck = -0.058 * Math.pow(1 - s, 2.2);
  const shoulderRoll = -0.028 * Math.pow(s, 3.2);
  const crease = 0.009 * Math.exp(-Math.pow((s - 0.78) / 0.08, 2));
  return wb + belly + lowerTuck + shoulderRoll + crease;
}

/** Tavan / sera orta çizgi yüksekliği (x ∈ [-1.55, 0.98]). */
function greenhouseCenterY(x) {
  if (x > 0.05) {
    // Ön cam: x = 0.98 (y = 0.92) → x = 0.05 (y = 1.425)
    const t = clamp((0.98 - x) / (0.98 - 0.05), 0, 1);
    return 0.92 + 0.505 * Math.pow(t, 0.88);
  }
  if (x >= -0.85) {
    // Tavan yayı: x = 0.05 (1.425) → tepe x = -0.35 (1.46) → x = -0.85 (1.415)
    const u = (x - -0.35) / 0.45;
    return 1.46 - 0.036 * u * u - 0.004 * u;
  }
  // Arka cam: x = -0.85 (1.415) → x = -1.55 (1.02)
  const t = clamp((-0.85 - x) / (-0.85 - -1.55), 0, 1);
  return 1.415 - 0.395 * Math.pow(t, 1.15);
}

/** Tavan kenar (ray) yüksekliği — orta çizgiden enine bombeli ~32 mm daha alçak. */
function roofRailY(x) {
  return greenhouseCenterY(x) - 0.032;
}

/** Sera üst yarı genişliği (tumblehome: bel çizgisinden tavana içe eğim). */
function roofHalfW(x) {
  const base = 0.612;
  if (x > 0.05) {
    const t = clamp((x - 0.05) / (0.98 - 0.05), 0, 1);
    return lerp(0.595, 0.72, Math.pow(t, 1.15));
  }
  if (x < -0.85) {
    const t = clamp((-0.85 - x) / (-0.85 - -1.55), 0, 1);
    return lerp(0.585, 0.70, Math.pow(t, 1.1));
  }
  const u = (x + 0.32) / 0.52;
  return base - 0.022 * u * u;
}

/** Kaput yarı genişliği (çamurluk iç kenarıyla ~4 mm boşlukla buluşur). */
function hoodHalfW(x) {
  return halfWidthBelt(x) * 0.79;
}

/** Kaput üst yüzeyi (x ∈ [0.98, 2.20], v ∈ [-1, 1]). */
function hoodPoint(x, v, out) {
  const hw = hoodHalfW(x);
  const z = v * hw;
  const t = clamp((x - 0.98) / (2.2 - 0.98), 0, 1);
  const baseY = 0.92 - 0.195 * Math.pow(t, 1.65);
  // Merkezde hafif bombe + iki yanda ince güç çizgisi
  const crown = 0.026 * (1 - v * v) * (1 - 0.35 * t);
  const dome = 0.006 * Math.exp(-Math.pow((Math.abs(v) - 0.55) / 0.14, 2)) * (1 - 0.4 * t);
  // Ön burun ucunda hafif plan kavisi (merkez kenardan 45 mm daha önde)
  const noseCurve = t * t * 0.042 * (1 - v * v);
  out.set(x + noseCurve, baseY + crown + dome, z);
}

/** Tavan yüzeyi (x ∈ [-0.85, 0.05], v ∈ [-1, 1]). */
function roofPoint(x, v, out) {
  const hw = roofHalfW(x);
  const cy = greenhouseCenterY(x);
  const crown = 0.032 * (1 - v * v);
  out.set(x, cy - 0.032 + crown, v * hw);
}

/** Ön cam yüzeyi (x ∈ [0.05, 0.98], v ∈ [-1, 1]). */
function windshieldPoint(x, v, out) {
  const t = clamp((0.98 - x) / (0.98 - 0.05), 0, 1);
  const hw = lerp(0.755, 0.59, Math.pow(t, 0.92));
  const cy = greenhouseCenterY(x);
  // Ön cam enine yaylı: kenarlar hafif arkada ve aşağıda
  const xBow = -0.055 * v * v * (1 - 0.35 * t);
  const yDrop = -0.028 * v * v;
  out.set(x + xBow, cy + yDrop, v * hw);
}

/** Arka cam yüzeyi (x ∈ [-1.55, -0.85], v ∈ [-1, 1]). */
function rearGlassPoint(x, v, out) {
  const t = clamp((-0.85 - x) / (-0.85 - -1.55), 0, 1);
  const hw = lerp(0.585, 0.715, Math.pow(t, 0.95));
  const cy = greenhouseCenterY(x);
  const xBow = 0.048 * v * v * (1 - 0.3 * t);
  const yDrop = -0.028 * v * v;
  out.set(x + xBow, cy + yDrop, v * hw);
}

/** Yan cam / sera yan yüzeyi: bel çizgisinden tavan rayına içe eğimli (tumblehome). */
function sideGreenhousePoint(x, s, side, out) {
  const yBot = beltY(x);
  const yTop = roofRailY(x);
  const zBot = flankHalfZ(x, yBot);
  const zTop = roofHalfW(x);
  // Cam yüzeyi dışa hafif dışbükey
  const y = lerp(yBot, yTop, s);
  const bulge = Math.sin(s * Math.PI) * 0.022;
  const z = lerp(zBot, zTop, Math.pow(s, 0.94)) + bulge;
  out.set(x, y, side * z);
}

/** Kalınlaştırılmış (iki yüz + kenar duvarları) parametrik sac panel oluşturur (tek mesh). */
function thickPatch(fn, uVals, vVals, thickness, { flip = false } = {}) {
  const nu = uVals.length - 1;
  const nv = vVals.length - 1;
  const cols = nu + 1;
  const rows = nv + 1;
  const Vcount = cols * rows;

  const P = new Array(Vcount);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const p = new Vector3();
      fn(uVals[i], vVals[j], p);
      P[j * cols + i] = p;
    }
  }

  // Sonlu farklarla pürüzsüz dış normal
  const N = new Array(Vcount);
  const du = new Vector3();
  const dv = new Vector3();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(nu, i + 1);
      const j0 = Math.max(0, j - 1);
      const j1 = Math.min(nv, j + 1);
      du.subVectors(P[j * cols + i1], P[j * cols + i0]);
      dv.subVectors(P[j1 * cols + i], P[j0 * cols + i]);
      const n = new Vector3().crossVectors(du, dv);
      if (flip) n.negate();
      if (n.lengthSq() < 1e-12) n.set(0, 1, 0);
      else n.normalize();
      N[j * cols + i] = n;
    }
  }

  const pos = [];
  const uv = [];
  // Dış yüz köşeleri [0 .. Vcount-1]
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const p = P[j * cols + i];
      pos.push(p.x, p.y, p.z);
      uv.push(i / nu, j / nv);
    }
  }
  // İç yüz köşeleri [Vcount .. 2*Vcount-1]
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      const p = P[k];
      const n = N[k];
      pos.push(p.x - n.x * thickness, p.y - n.y * thickness, p.z - n.z * thickness);
      uv.push(i / nu, j / nv);
    }
  }

  const idx = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i;
      const c = a + 1;
      const b = a + cols;
      const d = b + 1;
      if (!flip) {
        idx.push(a, c, b, c, d, b);
        idx.push(a + Vcount, b + Vcount, c + Vcount, c + Vcount, b + Vcount, d + Vcount);
      } else {
        idx.push(a, b, c, c, b, d);
        idx.push(a + Vcount, c + Vcount, b + Vcount, c + Vcount, d + Vcount, b + Vcount);
      }
    }
  }

  const addRim = (p0, p1, rev) => {
    const q0 = p0 + Vcount;
    const q1 = p1 + Vcount;
    if (!rev) idx.push(p0, q0, p1, q0, q1, p1);
    else idx.push(p0, p1, q0, q0, p1, q1);
  };
  // Alt kenar (j = 0)
  for (let i = 0; i < nu; i++) addRim(i, i + 1, flip);
  // Üst kenar (j = nv)
  for (let i = 0; i < nu; i++) addRim(nv * cols + i, nv * cols + i + 1, !flip);
  // Sol kenar (i = 0)
  for (let j = 0; j < nv; j++) addRim(j * cols, (j + 1) * cols, !flip);
  // Sağ kenar (i = nu)
  for (let j = 0; j < nv; j++) addRim(j * cols + nu, (j + 1) * cols + nu, flip);

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Tek katmanlı parametrik yüzey (çift taraflı cam malzemesi için). */
function singlePatch(fn, uVals, vVals, { flip = false } = {}) {
  const nu = uVals.length - 1;
  const nv = vVals.length - 1;
  const cols = nu + 1;
  const pos = [];
  const uv = [];
  const p = new Vector3();
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      fn(uVals[i], vVals[j], p);
      pos.push(p.x, p.y, p.z);
      uv.push(i / nu, j / nv);
    }
  }
  const idx = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i;
      const c = a + 1;
      const b = a + cols;
      const d = b + 1;
      if (!flip) idx.push(a, c, b, c, d, b);
      else idx.push(a, b, c, c, b, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function linspace(a, b, n) {
  const out = [];
  for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
  return out;
}

/** Sıralı, benzersiz düğüm listesi (kemer kenarlarında yoğun örnekleme için). */
function sortedUnique(arr, eps = 1e-4) {
  const s = [...arr].sort((a, b) => a - b);
  const out = [s[0]];
  for (let i = 1; i < s.length; i++) {
    if (s[i] - out[out.length - 1] > eps) out.push(s[i]);
  }
  return out;
}

/** Kemer etrafında açısal olarak yoğun X düğümleri üretir. */
function archXSamples(xMin, xMax, axleX, r = ARCH_R) {
  const pts = [...linspace(xMin, xMax, 14)];
  const a0 = axleX - r;
  const a1 = axleX + r;
  if (a0 >= xMin && a0 <= xMax) pts.push(a0);
  if (a1 >= xMin && a1 <= xMax) pts.push(a1);
  const nArc = 20;
  for (let i = 0; i <= nArc; i++) {
    const ang = (i / nArc) * Math.PI;
    const x = axleX - Math.cos(ang) * r;
    if (x >= xMin && x <= xMax) pts.push(x);
  }
  return sortedUnique(pts);
}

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
    light.push(S.xf(S.cyl(0.088, 0.105, 0.24, 24), { p: [D.onGozlerUst[0], D.onGozlerUst[1] - 0.12, side * 0.58] }));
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
    light.push(beamBetween(S, [1.24, 0.82, side * 0.56], [1.16, 0.46, side * 0.47], 0.04, 0.04));
    light.push(beamBetween(S, [1.40, 0.82, side * 0.56], [1.50, 0.46, side * 0.47], 0.04, 0.04));

    // A direği alt menteşe dikmesi
    light.push(beamBetween(S, [0.92, 0.28, side * 0.78], [0.94, 0.89, side * 0.76], 0.055, 0.055));
    // A direği üst (ön cam yanından tavana)
    light.push(
      S.tube(
        [
          [0.94, 0.89, side * 0.75],
          [0.52, 1.18, side * 0.67],
          [0.05, 1.39, side * 0.575],
        ],
        0.028,
        { segments: 14, radial: 8 },
      ),
    );
    // B direği (tabandan tavana kesintisiz yanal güvenlik sütunu)
    light.push(
      S.tube(
        [
          [-0.15, 0.28, side * 0.785],
          [-0.15, 0.94, side * 0.77],
          [-0.16, 1.40, side * 0.59],
        ],
        0.036,
        { segments: 12, radial: 8 },
      ),
    );
    // C direği (arka omuzdan arka tavan kirişine)
    light.push(
      S.tube(
        [
          [-1.50, 0.97, side * 0.74],
          [-1.18, 1.21, side * 0.66],
          [-0.85, 1.38, side * 0.565],
        ],
        0.032,
        { segments: 14, radial: 8 },
      ),
    );
    // Tavan yan rayı (cant rail)
    light.push(
      S.tube(
        [
          [0.05, 1.39, side * 0.575],
          [-0.35, 1.425, side * 0.595],
          [-0.85, 1.38, side * 0.565],
        ],
        0.026,
        { segments: 14, radial: 8 },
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

  // Tavan enine traversleri (ön cam üstü, B direği, arka cam üstü)
  for (const [bx, by, bw] of [
    [0.05, 1.40, 0.575],
    [-0.18, 1.43, 0.59],
    [-0.85, 1.39, 0.565],
  ]) {
    light.push(
      S.tube(
        [
          [bx, by - 0.012, -bw],
          [bx, by + 0.018, 0],
          [bx, by - 0.012, bw],
        ],
        0.022,
        { segments: 12, radial: 8 },
      ),
    );
  }

  // Arka pandizot (arka koltuk üstü şapkalık) enine yapısal kirişi
  light.push(S.xf(S.box(0.07, 0.045, 1.42), { p: [-1.42, 0.96, 0] }));
  // Kabin içi torpido altı enine direksiyon/gösterge taşıyıcı borusu (CCB)
  light.push(S.xf(S.cyl(0.022, 0.022, 1.48, 12), { r: [Math.PI / 2, 0, 0], p: [0.82, 0.84, 0] }));

  return { darkGeo: S.merge(dark), lightGeo: S.merge(light) };
}

/** Ön tampon: boyalı dış kabuk + alt siyah hava girişi/splitter. */
function buildFrontBumper(S) {
  // u: açısal sarım (-1 sağ köşe → 0 burun orta → +1 sol köşe), v: 0 alt → 1 üst
  const bumperFn = (u, v, out) => {
    const a = u * Math.PI * 0.5;
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    // Köşeler x = 1.71'e kadar geri sarar (ön çamurluk kemeri önünde biter)
    const xBase = 1.72 + 0.515 * Math.pow(cosA, 0.62);
    // Alt kenar hafif öne uzanan splitter çizgisi, üst kenar ızgara altına yaslanır
    const yBot = lerp(0.22, 0.235, cosA);
    const yTop = lerp(0.68, 0.51, Math.pow(cosA, 2.4));
    const y = lerp(yBot, yTop, v);
    const profileBulge = Math.sin(v * Math.PI) * 0.032 * cosA;
    const x = xBase + profileBulge;
    const wMax = halfWidthBelt(Math.min(x, 2.05)) - 0.018 * (1 - v);
    const z = sinA * wMax * (1 - 0.03 * (1 - v));
    out.set(x, y, z);
  };

  // Tampon yan üst köprüleri (far altından çamurluk önüne)
  const fasciaMain = thickPatch(bumperFn, linspace(-1, 1, 28), linspace(0, 1, 10), 0.012, { flip: true });
  // Üst burun köprüsü (ızgaranın iki yanında far altına uzanan boyalı şeritler)
  const noseUpper = (side) =>
    thickPatch(
      (u, v, out) => {
        const z = side * lerp(0.42, 0.80, u);
        const t = u;
        const x = lerp(2.19, 1.94, Math.pow(t, 1.35)) + Math.sin(v * Math.PI) * 0.01;
        const y = lerp(0.51, 0.66, v) + 0.03 * t * v;
        out.set(x, y, z);
      },
      linspace(0, 1, 10),
      linspace(0, 1, 5),
      0.01,
      { flip: side > 0 },
    );

  const paintGeo = S.merge([fasciaMain, noseUpper(1), noseUpper(-1)]);

  // Alt siyah hava ızgarası + alt splitter dudağı + yan hava perdesi çerçeveleri
  const trimParts = [];
  // Alt splitter
  trimParts.push(
    thickPatch(
      (u, v, out) => {
        const a = u * Math.PI * 0.48;
        const x = 1.78 + 0.45 * Math.pow(Math.cos(a), 0.64) + v * 0.025;
        const y = 0.215 + v * 0.025;
        const z = Math.sin(a) * 0.82;
        out.set(x, y, z);
      },
      linspace(-1, 1, 20),
      linspace(0, 1, 3),
      0.014,
      { flip: true },
    ),
  );
  // Alt trapez hava girişi yatay çıtaları
  for (let i = 0; i < 3; i++) {
    const y = 0.275 + i * 0.048;
    const w = 0.86 + i * 0.06;
    trimParts.push(S.xf(S.box(0.024, 0.012, w), { p: [2.215 - i * 0.004, y, 0] }));
  }
  // Yan hava perdesi girintileri (sağ/sol)
  for (const side of [1, -1]) {
    trimParts.push(
      S.xf(S.roundedBox(0.05, 0.14, 0.16, 0.01, 2), {
        r: [0, side * -0.45, 0],
        p: [2.09, 0.37, side * 0.61],
      }),
    );
  }
  return { paintGeo, trimGeo: S.merge(trimParts) };
}

/** Arka tampon: boyalı dış kabuk + alt siyah difüzör. */
function buildRearBumper(S) {
  const bumperFn = (u, v, out) => {
    const a = u * Math.PI * 0.5;
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    const xBase = -1.72 - 0.58 * Math.pow(cosA, 0.58);
    const yBot = lerp(0.24, 0.30, cosA);
    const yTop = lerp(0.75, 0.64, Math.pow(cosA, 1.5));
    const y = lerp(yBot, yTop, v);
    const bulge = Math.sin(v * Math.PI) * 0.028 * cosA;
    const x = xBase - bulge;
    const wMax = halfWidthBelt(Math.max(x, -2.12)) - 0.015 * (1 - v);
    const z = sinA * wMax * (1 - 0.025 * (1 - v));
    out.set(x, y, z);
  };
  const paintGeo = thickPatch(bumperFn, linspace(-1, 1, 28), linspace(0, 1, 10), 0.012, { flip: false });

  // Alt difüzör + dikey kanatçıklar (egzoz ucu [-2.28, 0.27, -0.52] açık kalır)
  const diffParts = [
    thickPatch(
      (u, v, out) => {
        const a = u * Math.PI * 0.36;
        const x = -2.285 + (1 - Math.cos(a)) * 0.22 + (1 - v) * 0.035;
        const y = lerp(0.245, 0.34, v);
        const z = Math.sin(a) * 0.74;
        out.set(x, y, z);
      },
      linspace(-1, 1, 18),
      linspace(0, 1, 4),
      0.014,
      { flip: false },
    ),
  ];
  for (const fz of [-0.26, -0.08, 0.1, 0.28]) {
    diffParts.push(S.xf(S.box(0.055, 0.085, 0.012), { p: [-2.265, 0.29, fz] }));
  }
  return { paintGeo, trimGeo: S.merge(diffParts) };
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

/** Radyatör ızgarası (yatay kanatçıklar + ince krom çerçeve, markasız). */
function buildGrille(S) {
  const slats = [];
  // 5 yatay kanatçık + arka dikey destekler
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const y = lerp(0.525, 0.695, t);
    const halfW = lerp(0.36, 0.43, t);
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const u = -1 + (2 * k) / 8;
      pts.push([2.225 - 0.032 * u * u - t * 0.012, y, u * halfW]);
    }
    for (let k = 0; k < 8; k++) {
      slats.push(beamBetween(S, pts[k], pts[k + 1], 0.022, 0.011));
    }
  }
  for (const dz of [-0.26, -0.09, 0.09, 0.26]) {
    slats.push(S.xf(S.box(0.024, 0.175, 0.012), { p: [2.205, 0.61, dz] }));
  }

  // Altıgen / trapez dış çerçeve (krom)
  const framePts = [
    [2.212, 0.708, -0.435],
    [2.222, 0.712, 0],
    [2.212, 0.708, 0.435],
    [2.208, 0.59, 0.425],
    [2.218, 0.515, 0.355],
    [2.23, 0.512, 0],
    [2.218, 0.515, -0.355],
    [2.208, 0.59, -0.425],
  ];
  const frame = S.tube(framePts, 0.012, { segments: 32, radial: 8, closed: true, tension: 0.15 });
  return { slatsGeo: S.merge(slats), frameGeo: frame };
}

/** Ön çamurluk (tekerlek kemeri kesitli + üst omuz dönüşlü + kemer dudağı). */
function buildFrontFender(S, D, side) {
  const x0 = FRONT_DOOR_X1 + PANEL_GAP; // 0.902
  const x1 = 1.98;
  const xs = archXSamples(x0, x1, D.onAksX, ARCH_R);

  // Dış yan gövde yaması (kemer boşluğu kesilmiş)
  const sideFn = (x, v, out) => {
    const yArch = archCutY(x, D.onAksX, ARCH_R, D.tekerYaricap);
    const yLo = Math.max(rockerY(x), yArch);
    // Far yuvası için x > 1.88 üst kesiti hafif alçalır
    let yHi = beltY(x);
    if (x > 1.86) {
      const ft = smooth((x - 1.86) / (x1 - 1.86));
      yHi -= 0.095 * ft;
    }
    const y = lerp(yLo, yHi, v);
    let z = flankHalfZ(x, y);
    // Tekerlek kemeri etrafında hafif dışa kabaran çamurluk dudağı
    if (yArch > 0) {
      const dist = y - yArch;
      z += 0.014 * Math.exp(-Math.pow(dist / 0.045, 2));
    }
    out.set(x, y, side * z);
  };
  const sidePatch = thickPatch(sideFn, xs, linspace(0, 1, 10), 0.008, { flip: side < 0 });

  // Üst omuz şeridi (çamurluk sırtından kaput kenar boşluğuna kadar içe dönüş)
  const topXs = linspace(x0, 1.90, 16);
  const topFn = (x, v, out) => {
    const yOuter = beltY(x);
    const zOuter = flankHalfZ(x, yOuter);
    const hp = new Vector3();
    hoodPoint(x, side, hp);
    const zInner = Math.abs(hp.z) + PANEL_GAP;
    const yInner = hp.y;
    const z = lerp(zOuter, zInner, v);
    const y = lerp(yOuter, yInner, v) + Math.sin(v * Math.PI) * 0.012;
    out.set(x, y, side * z);
  };
  const topPatch = thickPatch(topFn, topXs, linspace(0, 1, 5), 0.008, { flip: side < 0 });

  // Kemer iç dönüş dudağı (davlumbaz ağzı kalınlığı)
  const lipPts = [];
  for (let i = 0; i <= 18; i++) {
    const ang = (i / 18) * Math.PI;
    const x = D.onAksX - Math.cos(ang) * ARCH_R;
    const y = D.tekerYaricap + Math.sin(ang) * ARCH_R;
    if (y >= rockerY(x) - 0.005) {
      lipPts.push([x, y, side * (flankHalfZ(x, y) - 0.006)]);
    }
  }
  const archLip = S.tube(lipPts, 0.012, { segments: 20, radial: 6 });

  return S.merge([sidePatch, topPatch, archLip]);
}

/** Arka çamurluk / yan panel (tekerlek kemeri + C direği yelkeni + bagaj üst yan rayı). */
function buildRearQuarter(S, D, side) {
  const x0 = -2.26;
  const x1 = REAR_DOOR_X0 - PANEL_GAP; // -1.104
  const xs = archXSamples(x0, x1, D.arkaAksX, ARCH_R);

  // Alt/orta yan gövde (arka teker kemeri kesilmiş + arka stop yuvası girintisi)
  const sideFn = (x, v, out) => {
    const yArch = archCutY(x, D.arkaAksX, ARCH_R, D.tekerYaricap);
    const yLo = Math.max(rockerY(x), yArch);
    const yHi = beltY(x);
    const y = lerp(yLo, yHi, v);
    let z = flankHalfZ(x, y);
    if (yArch > 0) {
      const dist = y - yArch;
      z += 0.015 * Math.exp(-Math.pow(dist / 0.048, 2));
    }
    out.set(x, y, side * z);
  };
  const sidePatch = thickPatch(sideFn, xs, linspace(0, 1, 10), 0.008, { flip: side < 0 });

  // C direği dış yelken paneli (arka cam ile arka yan cam arasındaki boyalı sütun)
  const cPillarFn = (u, v, out) => {
    // v: 0 bel çizgisi → 1 tavan kenarı; u: 0 arka cam kenarı → 1 arka kapı camı arkası
    const xRear = lerp(-1.55, -0.85, v);
    const xFront = lerp(-1.26, -0.85, v) - 0.12 * (1 - v);
    const x = lerp(xRear, xFront, u);
    const s = v;
    sideGreenhousePoint(x, s, side, out);
  };
  const cPillar = thickPatch(cPillarFn, linspace(0, 1, 6), linspace(0, 1, 10), 0.01, { flip: side < 0 });

  // Bagaj kapağı yan üst omuz şeridi (x ∈ [-2.25, -1.55])
  const deckXs = linspace(-2.25, -1.55, 12);
  const deckSideFn = (x, v, out) => {
    const yOuter = beltY(x);
    const zOuter = flankHalfZ(x, yOuter);
    const t = clamp((-1.55 - x) / (2.25 - 1.55), 0, 1);
    const zInner = lerp(0.68, 0.59, t) + PANEL_GAP;
    const yInner = lerp(1.02, 0.99, t);
    const z = lerp(zOuter, zInner, v);
    const y = lerp(yOuter, yInner, v) + Math.sin(v * Math.PI) * 0.008;
    out.set(x, y, side * z);
  };
  const deckSide = thickPatch(deckSideFn, deckXs, linspace(0, 1, 4), 0.008, { flip: side < 0 });

  // Arka kemer iç dudağı
  const lipPts = [];
  for (let i = 0; i <= 18; i++) {
    const ang = (i / 18) * Math.PI;
    const x = D.arkaAksX - Math.cos(ang) * ARCH_R;
    const y = D.tekerYaricap + Math.sin(ang) * ARCH_R;
    if (x <= x1 + 0.01 && y >= rockerY(x) - 0.005) {
      lipPts.push([x, y, side * (flankHalfZ(x, y) - 0.006)]);
    }
  }
  const archLip = S.tube(lipPts, 0.012, { segments: 18, radial: 6 });

  return S.merge([sidePatch, cPillar, deckSide, archLip]);
}

/** Kapı (ön veya arka): boyalı alt kapı sacı + kapı kolu (M.boya), pencere çerçevesi + fitil (M.plastik). */
function buildDoor(S, D, { front, side }) {
  const x0 = front ? FRONT_DOOR_X0 : REAR_DOOR_X0;
  const x1 = front ? FRONT_DOOR_X1 : REAR_DOOR_X1;
  const xs = front ? linspace(x0, x1, 14) : archXSamples(x0, x1, D.arkaAksX, ARCH_R);

  const skinFn = (x, v, out) => {
    const yArch = front ? -1 : archCutY(x, D.arkaAksX, ARCH_R, D.tekerYaricap);
    const yLo = Math.max(rockerY(x) + 0.055, yArch);
    const yHi = beltY(x);
    const y = lerp(yLo, yHi, v);
    const z = flankHalfZ(x, y);
    out.set(x, y, side * z);
  };
  const panel = thickPatch(skinFn, xs, linspace(0, 1, 10), 0.018, { flip: side < 0 });

  // Kapı kolu (gövde rengi dış tutamak)
  const hx = front ? 0.03 : -0.92;
  const hy = beltY(hx) - 0.105;
  const hz = side * (flankHalfZ(hx, hy) + 0.014);
  const handle = S.xf(S.roundedBox(0.145, 0.032, 0.024, 0.008, 2), { p: [hx, hy, hz] });

  // Cam çerçevesi ve bel çizgisi fitili (M.plastik)
  const trim = [];
  const p = new Vector3();
  // Bel çizgisi yatay çıtası
  const beltPts = [];
  for (let i = 0; i <= 8; i++) {
    const x = lerp(x0 + 0.008, x1 - 0.008, i / 8);
    sideGreenhousePoint(x, 0.01, side, p);
    beltPts.push([p.x, p.y, p.z + side * 0.004]);
  }
  trim.push(S.tube(beltPts, 0.01, { segments: 12, radial: 6 }));

  // Üst cam çerçevesi (kapı üst yayı + direk çıtası)
  const topPts = [];
  const xTop0 = front ? -0.15 : -1.04;
  const xTop1 = front ? 0.87 : -0.16;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = lerp(xTop0, xTop1, t);
    const s = front ? (x > 0.05 ? clamp(1 - (x - 0.05) / 0.9, 0.02, 0.99) : 0.99) : x < -0.84 ? clamp(1 - (-0.84 - x) / 0.42, 0.15, 0.99) : 0.99;
    sideGreenhousePoint(x, s, side, p);
    topPts.push([p.x, p.y, p.z + side * 0.004]);
  }
  trim.push(S.tube(topPts, 0.013, { segments: 16, radial: 6 }));

  // B direği tarafı dikey cam çerçevesi
  const bX = front ? x0 + 0.01 : x1 - 0.01;
  const bPts = [];
  for (let i = 0; i <= 6; i++) {
    sideGreenhousePoint(bX, i / 6, side, p);
    bPts.push([p.x, p.y, p.z + side * 0.004]);
  }
  trim.push(S.tube(bPts, 0.013, { segments: 8, radial: 6 }));

  return { paintGeo: S.merge([panel, handle]), trimGeo: S.merge(trim) };
}

/** Bagaj kapağı: üst yatay güverte + hafif spoyler dudağı + arka dikey panel. */
function buildTrunkLid(S) {
  // Tek sürekli u∈[0,1] (arka cam altından arka tampon üstüne), v∈[-1,1]
  const trunkFn = (u, v, out) => {
    if (u <= 0.58) {
      // Üst güverte: x = -1.554 → -2.265
      const t = u / 0.58;
      const x = lerp(-1.554, -2.265, t) + 0.025 * v * v * (1 - 0.2 * t);
      const hw = lerp(0.675, 0.585, t);
      // Hafif kavisli arka spoyler dudağı u ≈ 0.58
      const lip = 0.016 * Math.exp(-Math.pow((t - 0.96) / 0.1, 2));
      const y = lerp(1.02, 0.985, t) + 0.018 * (1 - v * v) + lip;
      out.set(x, y, v * hw);
    } else {
      // Arka dikey yüz: y = 0.985 → 0.655
      const t = (u - 0.58) / 0.42;
      const hw = lerp(0.585, 0.55, t);
      const y = lerp(0.985, 0.655, t);
      // Plaka yuvası için ortada hafif içe girinti
      const pocket = t > 0.28 && t < 0.78 && Math.abs(v) < 0.42 ? 0.014 : 0;
      const x = lerp(-2.265, -2.295, t) + 0.025 * v * v + pocket;
      out.set(x, y, v * hw);
    }
  };
  const uVals = sortedUnique([...linspace(0, 0.58, 12), ...linspace(0.58, 1, 10)]);
  return thickPatch(trunkFn, uVals, linspace(-1, 1, 16), 0.012, { flip: false });
}

/** Yan cam yaması (ön veya arka kapı camı, M.cam). */
function buildSideGlass(front, side) {
  const fn = (u, v, out) => {
    if (front) {
      // Alt kenar: x ∈ [-0.14, 0.86]; üst kenar A direği boyunca daralır
      const xBot = lerp(-0.14, 0.86, u);
      const xTop = lerp(-0.14, 0.06, u);
      const x = lerp(xBot, xTop, v);
      sideGreenhousePoint(x, lerp(0.02, 0.97, v), side, out);
    } else {
      // Arka yan cam: alt kenar [-1.32, -0.16], üst kenar C direği boyunca [-0.86, -0.16]
      const xBot = lerp(-1.32, -0.16, u);
      const xTop = lerp(-0.86, -0.16, u);
      const x = lerp(xBot, xTop, v);
      sideGreenhousePoint(x, lerp(0.02, 0.97, v), side, out);
    }
  };
  return singlePatch(fn, linspace(0, 1, 12), linspace(0, 1, 8), { flip: side < 0 });
}

/** Far (iç projektör/reflektör gövdesi M.krom + şeffaf dış cam M.far). */
function buildHeadlight(S, side) {
  // Köşeyi saran kama biçimli modern far
  const lensFn = (u, v, out) => {
    const zAbs = lerp(0.445, 0.805, u);
    const x = lerp(2.195, 1.88, Math.pow(u, 1.2)) + Math.sin(v * Math.PI) * 0.012;
    const yBot = lerp(0.635, 0.695, u);
    const yTop = lerp(0.715, 0.79, u);
    const y = lerp(yBot, yTop, v);
    out.set(x, y, side * zAbs);
  };
  const lensGeo = singlePatch(lensFn, linspace(0, 1, 12), linspace(0, 1, 6), { flip: side > 0 });

  // İç reflektör yuvası + çift projektör merceği
  const housing = [
    S.xf(S.roundedBox(0.14, 0.075, 0.31, 0.015, 2), {
      r: [0, side * -0.58, 0.14],
      p: [2.00, 0.705, side * 0.61],
    }),
    S.xf(S.cyl(0.028, 0.032, 0.045, 16), { r: [0, 0, Math.PI / 2], p: [2.11, 0.69, side * 0.54] }),
    S.xf(S.cyl(0.025, 0.028, 0.045, 16), { r: [0, 0, Math.PI / 2], p: [2.04, 0.71, side * 0.66] }),
  ];
  return { housingGeo: S.merge(housing), lensGeo };
}

/** Arka stop lambası (köşeyi saran yatay LED şeritli blok, M.stop). */
function buildTaillight(side) {
  const stopFn = (u, v, out) => {
    const zAbs = lerp(0.46, 0.815, u);
    const x = lerp(-2.275, -1.98, Math.pow(u, 1.55)) - Math.sin(v * Math.PI) * 0.01;
    const yBot = lerp(0.785, 0.805, u);
    const yTop = lerp(0.905, 0.925, u);
    const y = lerp(yBot, yTop, v);
    out.set(x, y, side * zAbs);
  };
  return thickPatch(stopFn, linspace(0, 1, 12), linspace(0, 1, 6), 0.04, { flip: side < 0 });
}

/** Yan ayna: boyalı dış kapak (M.boya) + üçgen ayak ve çerçeve (M.plastik). */
function buildMirror(S, side) {
  // Z genişliği |z| ≤ 0.975 (araç zarfı ±1.0 içinde)
  const cap = S.xf(S.roundedBox(0.095, 0.095, 0.145, 0.032, 3), {
    r: [0, side * -0.18, 0],
    p: [0.695, 1.035, side * 0.90],
  });
  const stalk = S.merge([
    S.xf(S.roundedBox(0.11, 0.07, 0.032, 0.008, 2), { p: [0.75, 0.995, side * 0.825] }),
    beamBetween(S, [0.74, 0.995, side * 0.825], [0.70, 1.02, side * 0.875], 0.028, 0.024),
    S.xf(S.box(0.012, 0.075, 0.125), {
      r: [0, side * -0.18, 0],
      p: [0.652, 1.035, side * 0.90],
    }),
  ]);
  return { capGeo: cap, stalkGeo: stalk };
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;

  // 1. Monokok gövde iskeleti (2 mesh: M.celik + M.celikKoyu)
  const { darkGeo, lightGeo } = buildSkeleton(S, D);
  part({
    id: 'govde-iskeleti',
    info: 'govde-iskeleti',
    system: 'govde',
    variants: V.ALL,
    at: [0, 0.65, 0],
    meshes: [mesh(toLocal(lightGeo, [0, 0.65, 0]), M.celik), mesh(toLocal(darkGeo, [0, 0.65, 0]), M.celikKoyu)],
    detach: [0, 0.95, 0],
    explode: [0, 0.3, 0],
  });

  // 2. Tavan (+ köpekbalığı yüzgeci anten) — 1 mesh
  const roofAt = [-0.4, 1.44, 0];
  const roofShell = thickPatch(roofPoint, linspace(-0.85, 0.05, 16), linspace(-1, 1, 14), 0.014, { flip: true });
  const sharkFin = S.xf(
    S.extrudeProfile(
      [
        [-0.065, 0],
        [0.065, 0],
        [-0.038, 0.052],
        [-0.062, 0.048],
      ],
      0.022,
      { bevel: 0.004 },
    ),
    { p: [-0.66, 1.438, 0] },
  );
  part({
    id: 'tavan',
    info: 'tavan',
    system: 'govde',
    variants: V.ALL,
    at: roofAt,
    meshes: [mesh(toLocal(S.merge([roofShell, sharkFin]), roofAt), M.boya)],
    detach: [0, 0.78, 0],
    explode: [0, 0.88, 0],
  });

  // 3. Kaput — 1 mesh
  const hoodAt = [1.58, 0.86, 0];
  const hoodGeo = thickPatch(hoodPoint, linspace(0.984, 2.18, 18), linspace(-1, 1, 16), 0.014, { flip: true });
  part({
    id: 'kaput',
    info: 'kaput',
    system: 'govde',
    variants: V.ALL,
    at: hoodAt,
    meshes: [mesh(toLocal(hoodGeo, hoodAt), M.boya)],
    detach: [0.15, 0.75, 0],
    explode: [0.38, 0.82, 0],
  });

  // 4. Bagaj kapağı — 1 mesh
  const trunkAt = [-1.96, 0.92, 0];
  const trunkGeo = buildTrunkLid(S);
  part({
    id: 'bagaj-kapagi',
    info: 'bagaj-kapagi',
    system: 'govde',
    variants: V.ALL,
    at: trunkAt,
    meshes: [mesh(toLocal(trunkGeo, trunkAt), M.boya)],
    detach: [-0.25, 0.65, 0],
    explode: [-0.55, 0.72, 0],
  });

  // 5–8. Ön ve arka kapılar (sol/sağ, 2 mesh her biri)
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'sol' : 'sag';
    const fAt = [0.38, 0.65, side * 0.85];
    const fDoor = buildDoor(S, D, { front: true, side });
    part({
      id: `on-kapi-${tag}`,
      info: 'on-kapi',
      system: 'govde',
      variants: V.ALL,
      at: fAt,
      meshes: [mesh(toLocal(fDoor.paintGeo, fAt), M.boya), mesh(toLocal(fDoor.trimGeo, fAt), M.plastik)],
      detach: [0, 0, side * 0.72],
      explode: [0.06, 0.1, side * 0.88],
    });

    const rAt = [-0.62, 0.68, side * 0.85];
    const rDoor = buildDoor(S, D, { front: false, side });
    part({
      id: `arka-kapi-${tag}`,
      info: 'arka-kapi',
      system: 'govde',
      variants: V.ALL,
      at: rAt,
      meshes: [mesh(toLocal(rDoor.paintGeo, rAt), M.boya), mesh(toLocal(rDoor.trimGeo, rAt), M.plastik)],
      detach: [0, 0, side * 0.72],
      explode: [-0.18, 0.1, side * 0.88],
    });
  }

  // 9–12. Ön ve arka çamurluklar (sol/sağ, 1 mesh her biri)
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'sol' : 'sag';
    const ffAt = [1.44, 0.68, side * 0.84];
    part({
      id: `on-camurluk-${tag}`,
      info: 'on-camurluk',
      system: 'govde',
      variants: V.ALL,
      at: ffAt,
      meshes: [mesh(toLocal(buildFrontFender(S, D, side), ffAt), M.boya)],
      detach: [0.12, 0.18, side * 0.68],
      explode: [0.42, 0.25, side * 0.78],
    });

    const rqAt = [-1.62, 0.78, side * 0.83];
    part({
      id: `arka-camurluk-${tag}`,
      info: 'arka-camurluk',
      system: 'govde',
      variants: V.ALL,
      at: rqAt,
      meshes: [mesh(toLocal(buildRearQuarter(S, D, side), rqAt), M.boya)],
      detach: [-0.15, 0.18, side * 0.68],
      explode: [-0.45, 0.25, side * 0.78],
    });
  }

  // 13–14. Ön ve arka tamponlar (2 mesh her biri)
  const fbAt = [2.06, 0.44, 0];
  const fb = buildFrontBumper(S);
  part({
    id: 'on-tampon',
    info: 'on-tampon',
    system: 'govde',
    variants: V.ALL,
    at: fbAt,
    meshes: [mesh(toLocal(fb.paintGeo, fbAt), M.boya), mesh(toLocal(fb.trimGeo, fbAt), M.plastik)],
    detach: [0.78, 0, 0],
    explode: [0.92, 0, 0],
  });

  const rbAt = [-2.12, 0.48, 0];
  const rb = buildRearBumper(S);
  part({
    id: 'arka-tampon',
    info: 'arka-tampon',
    system: 'govde',
    variants: V.ALL,
    at: rbAt,
    meshes: [mesh(toLocal(rb.paintGeo, rbAt), M.boya), mesh(toLocal(rb.trimGeo, rbAt), M.plastik)],
    detach: [-0.78, 0, 0],
    explode: [-0.92, 0, 0],
  });

  // 15–16. Ön ve arka darbe kirişleri (1 mesh her biri)
  const fcbAt = [2.08, 0.44, 0];
  part({
    id: 'on-darbe-kirisi',
    info: 'on-darbe-kirisi',
    system: 'govde',
    variants: V.ALL,
    at: fcbAt,
    meshes: [mesh(toLocal(buildCrashBeam(S, { front: true }), fcbAt), M.aluminyum)],
    detach: [0.58, 0, 0],
    explode: [0.68, 0, 0],
  });

  const rcbAt = [-2.12, 0.48, 0];
  part({
    id: 'arka-darbe-kirisi',
    info: 'arka-darbe-kirisi',
    system: 'govde',
    variants: V.ALL,
    at: rcbAt,
    meshes: [mesh(toLocal(buildCrashBeam(S, { front: false }), rcbAt), M.aluminyum)],
    detach: [-0.58, 0, 0],
    explode: [-0.68, 0, 0],
  });

  // 17. Radyatör ızgarası (2 mesh: M.plastik + M.krom)
  const grAt = [2.21, 0.61, 0];
  const gr = buildGrille(S);
  part({
    id: 'radyator-izgarasi',
    info: 'radyator-izgarasi',
    system: 'govde',
    variants: V.ALL,
    at: grAt,
    meshes: [mesh(toLocal(gr.slatsGeo, grAt), M.plastik), mesh(toLocal(gr.frameGeo, grAt), M.krom)],
    detach: [0.88, 0.06, 0],
    explode: [1.06, 0.08, 0],
  });

  // 18–19. Ön ve arka camlar (1 mesh her biri, M.cam)
  const wsAt = [0.51, 1.18, 0];
  const wsGeo = singlePatch(windshieldPoint, linspace(0.055, 0.975, 14), linspace(-1, 1, 14), { flip: true });
  part({
    id: 'on-cam',
    info: 'on-cam',
    system: 'govde',
    variants: V.ALL,
    at: wsAt,
    meshes: [mesh(toLocal(wsGeo, wsAt), M.cam)],
    detach: [0.38, 0.55, 0],
    explode: [0.48, 0.78, 0],
  });

  const rgAt = [-1.20, 1.22, 0];
  const rgGeo = singlePatch(rearGlassPoint, linspace(-1.545, -0.855, 14), linspace(-1, 1, 14), { flip: true });
  part({
    id: 'arka-cam',
    info: 'arka-cam',
    system: 'govde',
    variants: V.ALL,
    at: rgAt,
    meshes: [mesh(toLocal(rgGeo, rgAt), M.cam)],
    detach: [-0.38, 0.55, 0],
    explode: [-0.48, 0.78, 0],
  });

  // 20–23. Yan camlar (ön/arka × sol/sağ, 1 mesh her biri, M.cam)
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'sol' : 'sag';
    const fgAt = [0.22, 1.18, side * 0.72];
    part({
      id: `yan-cam-on-${tag}`,
      info: 'yan-cam',
      system: 'govde',
      variants: V.ALL,
      at: fgAt,
      meshes: [mesh(toLocal(buildSideGlass(true, side), fgAt), M.cam)],
      detach: [0, 0.18, side * 0.85],
      explode: [0.06, 0.28, side * 1.04],
    });

    const bgAt = [-0.64, 1.20, side * 0.72];
    part({
      id: `yan-cam-arka-${tag}`,
      info: 'yan-cam',
      system: 'govde',
      variants: V.ALL,
      at: bgAt,
      meshes: [mesh(toLocal(buildSideGlass(false, side), bgAt), M.cam)],
      detach: [0, 0.18, side * 0.85],
      explode: [-0.18, 0.28, side * 1.04],
    });
  }

  // 24–25. Yan aynalar (sol/sağ, 2 mesh her biri)
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'sol' : 'sag';
    const mAt = [0.71, 1.02, side * 0.88];
    const mir = buildMirror(S, side);
    part({
      id: `yan-ayna-${tag}`,
      info: 'yan-ayna',
      system: 'govde',
      variants: V.ALL,
      at: mAt,
      meshes: [mesh(toLocal(mir.capGeo, mAt), M.boya), mesh(toLocal(mir.stalkGeo, mAt), M.plastik)],
      detach: [0.05, 0.12, side * 0.88],
      explode: [0.16, 0.22, side * 1.1],
    });
  }

  // 26–27. Farlar (sol/sağ, 2 mesh her biri: M.krom + M.far)
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'sol' : 'sag';
    const hlAt = [2.04, 0.71, side * 0.62];
    const hl = buildHeadlight(S, side);
    part({
      id: `far-${tag}`,
      info: 'far',
      system: 'govde',
      variants: V.ALL,
      at: hlAt,
      meshes: [mesh(toLocal(hl.housingGeo, hlAt), M.krom), mesh(toLocal(hl.lensGeo, hlAt), M.far)],
      detach: [0.68, 0.12, side * 0.22],
      explode: [0.85, 0.22, side * 0.36],
    });
  }

  // 28–29. Stop lambaları (sol/sağ, 1 mesh her biri: M.stop)
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'sol' : 'sag';
    const tlAt = [-2.16, 0.85, side * 0.64];
    part({
      id: `stop-${tag}`,
      info: 'stop-lambasi',
      system: 'govde',
      variants: V.ALL,
      at: tlAt,
      meshes: [mesh(toLocal(buildTaillight(side), tlAt), M.stop)],
      detach: [-0.68, 0.12, side * 0.22],
      explode: [-0.85, 0.22, side * 0.36],
    });
  }

  // 30. Yakıt / şarj dolum kapağı (D.dolumKapagi = [-1.52, 0.86, -0.87]) — 1 mesh
  const flapAt = [...D.dolumKapagi];
  const flapFn = (u, v, out) => {
    const x = flapAt[0] + u * 0.082;
    const y = flapAt[1] + v * 0.068;
    const z = -(flankHalfZ(x, y) + 0.0025);
    out.set(x, y, z);
  };
  const flapGeo = thickPatch(flapFn, linspace(-1, 1, 6), linspace(-1, 1, 6), 0.005, { flip: true });
  part({
    id: 'yakit-kapagi',
    info: 'yakit-kapagi',
    system: 'govde',
    variants: V.ALL,
    at: flapAt,
    meshes: [mesh(toLocal(flapGeo, flapAt), M.boya)],
    detach: [0, 0.05, -0.78],
    explode: [-0.45, 0.28, -0.92],
  });
}
