/**
 * Dış kabuğun tek sürekli yüzeyi. Kaporta panelleri, camlar, farlar ve stoplar bu yüzeylerden kesilir;
 * komşu parçalar aynı fonksiyonu paylaştığı için derzler hizalı, yansımalar kesintisizdir.
 *
 *   shell(l, y)   yan gövde + ön/arka uç. l: ön ortadan başlayıp sol yandan arka ortaya giden plan
 *                 eğrisindeki konum (m); negatif l sağ taraftır. LEN = arka orta.
 *   roof(u, w)    ön cam + tavan + arka cam (w = ±1: sol/sağ yan ray).
 *   side(x, y)    yan camların yüzeyi (bel çizgisinden yan raya).
 *   rail(u, b)    yan ray çevresi: b < 0 tavan/cam tarafı, b > 0 yan cam tarafı.
 */
import { Vector3 } from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Kübik eğri (C2). d0/d1 verilirse uç eğimleri sabitlenir, verilmezse uçlar doğaldır. x artan olmalı. */
function spline(xs, ys, d0 = null, d1 = null) {
  const n = xs.length;
  const h = [];
  for (let i = 0; i < n - 1; i++) h.push(xs[i + 1] - xs[i]);
  const a = new Array(n).fill(0);
  const b = new Array(n).fill(1);
  const c = new Array(n).fill(0);
  const r = new Array(n).fill(0);
  const s = (i) => (ys[i + 1] - ys[i]) / h[i];
  for (let i = 1; i < n - 1; i++) {
    a[i] = h[i - 1];
    b[i] = 2 * (h[i - 1] + h[i]);
    c[i] = h[i];
    r[i] = 6 * (s(i) - s(i - 1));
  }
  if (d0 !== null) {
    b[0] = 2 * h[0];
    c[0] = h[0];
    r[0] = 6 * (s(0) - d0);
  }
  if (d1 !== null) {
    a[n - 1] = h[n - 2];
    b[n - 1] = 2 * h[n - 2];
    r[n - 1] = 6 * (d1 - s(n - 2));
  }
  for (let i = 1; i < n; i++) {
    const m = a[i] / b[i - 1];
    b[i] -= m * c[i - 1];
    r[i] -= m * r[i - 1];
  }
  const M = new Array(n);
  M[n - 1] = r[n - 1] / b[n - 1];
  for (let i = n - 2; i >= 0; i--) M[i] = (r[i] - c[i] * M[i + 1]) / b[i];
  const seg = (x) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    return i;
  };
  const f = (x) => {
    const i = seg(x);
    const A = (xs[i + 1] - x) / h[i];
    const B = (x - xs[i]) / h[i];
    return A * ys[i] + B * ys[i + 1] + (((A * A * A - A) * M[i] + (B * B * B - B) * M[i + 1]) * h[i] * h[i]) / 6;
  };
  f.d = (x) => {
    const i = seg(x);
    const A = (xs[i + 1] - x) / h[i];
    const B = (x - xs[i]) / h[i];
    return s(i) + ((-(3 * A * A - 1) * M[i] + (3 * B * B - 1) * M[i + 1]) * h[i]) / 6;
  };
  return f;
}
/** [[x, y], …] noktalarından eğri; x azalan da verilebilir. */
const through = (pts) => {
  const p = pts[0][0] > pts[1][0] ? [...pts].reverse() : pts;
  return spline(p.map((q) => q[0]), p.map((q) => q[1]));
};

// ── Plan eğrisi (üstten görünüş, sol yarı): ön orta → sol yan → arka orta ──
const PLAN = [
  [2.225, 0], [2.212, 0.22], [2.175, 0.43], [2.108, 0.60], [2.0, 0.735], [1.85, 0.822], [1.64, 0.866],
  [1.32, 0.882], [0.9, 0.876], [0.4, 0.872], [-0.15, 0.872], [-0.7, 0.874], [-1.32, 0.884], [-1.68, 0.876],
  [-1.9, 0.85], [-2.06, 0.792], [-2.175, 0.685], [-2.243, 0.53], [-2.281, 0.28], [-2.293, 0],
];
const knots = [0];
for (let i = 1; i < PLAN.length; i++) knots.push(knots[i - 1] + Math.hypot(PLAN[i][0] - PLAN[i - 1][0], PLAN[i][1] - PLAN[i - 1][1]));
export const LEN = knots[knots.length - 1];
const planX = spline(knots, PLAN.map((p) => p[0]), 0, 0);
const planZ = spline(knots, PLAN.map((p) => p[1]), 1, -1);

/** Sol yanda verilen x'e karşılık gelen plan konumu (x, l boyunca hep azalır). */
export function lAtX(x) {
  let a = 0;
  let b = LEN;
  for (let k = 0; k < 48; k++) {
    const m = (a + b) / 2;
    if (planX(m) > x) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** Bel çizgisi (omuz) yüksekliği. */
export const beltY = through([
  [2.225, 0.722], [2.1, 0.764], [1.9, 0.81], [1.6, 0.862], [1.3, 0.904], [0.98, 0.938], [0.5, 0.962], [0, 0.98],
  [-0.6, 0.999], [-1.1, 1.013], [-1.55, 1.018], [-1.9, 1.008], [-2.2, 0.986], [-2.3, 0.976],
]);
/** Marşpiyel / tampon alt kenarı. */
export const rockerY = (x) => 0.22 + 0.012 * smooth((x - 1.7) / 0.5) + 0.045 * smooth((-1.72 - x) / 0.5);

// Dikey kesit profilleri: s = 0 alt kenar, 1 bel çizgisi; değer = dışa (+) ya da içe (−) kaçıklık (m).
const P_SIDE = through([[0, -0.06], [0.1, -0.03], [0.24, -0.012], [0.42, -0.004], [0.6, 0.0], [0.72, 0.005], [0.79, 0.006], [0.87, -0.006], [1, -0.042]]);
const P_FRONT = through([[0, -0.05], [0.1, -0.016], [0.25, 0.0], [0.45, 0.004], [0.62, 0.0], [0.8, -0.008], [0.92, -0.022], [1, -0.05]]);
const P_REAR = through([[0, -0.05], [0.1, -0.014], [0.25, 0.004], [0.42, 0.008], [0.52, 0.0], [0.6, -0.012], [0.75, -0.014], [0.9, -0.016], [1, -0.034]]);

/** Yan yüzdeki karakter çizgisinin yüksekliği. */
export const creaseY = (x) => beltY(x) - 0.109;

export const ARCH_R = 0.375; // çamurluk kemeri (teker 0,316 + 59 mm)
const AXLES = [1.32, -1.32];
const AXLE_Y = 0.316;
/** Tekerlek kemerinin alt sınırı; kemer dışında null. */
export function archY(x) {
  for (const ax of AXLES) {
    const d2 = ARCH_R * ARCH_R - (x - ax) * (x - ax);
    if (d2 > 0) return AXLE_Y + Math.sqrt(d2);
  }
  return null;
}

/** Yan gövde ve uçlar. off: yüzeyden dışa (+) / içe (−) kaydırma. */
export function shell(l, y, out, off = 0) {
  const sgn = l < 0 || l > LEN ? -1 : 1;
  const q = l < 0 ? -l : l > LEN ? 2 * LEN - l : l;
  const x = planX(q);
  const z = planZ(q);
  const dx = planX.d(q);
  const dz = planZ.d(q);
  const inv = 1 / Math.hypot(dx, dz);
  const y0 = rockerY(x);
  const s = clamp((y - y0) / (beltY(x) - y0), -0.05, 1.05);
  const wf = smooth((x - 1.55) / 0.5);
  const wr = smooth((-1.7 - x) / 0.42);
  let h = P_SIDE(s) * (1 - wf - wr) + P_FRONT(s) * wf + P_REAR(s) * wr + off;
  for (const ax of AXLES) {
    const r = Math.hypot(x - ax, y - AXLE_Y) - ARCH_R;
    if (r < 0.2) h += 0.013 * Math.exp(-(Math.max(r, 0) ** 2) / 0.0022) * smooth((y - 0.2) / 0.15); // çamurluk dudağı
  }
  // Karakter çizgisi: kapı kolu hizasında, üstü keskin altı yumuşak omuz; uçlara doğru söner
  const c = y - creaseY(x);
  h += 0.0075 * Math.exp(-((c / (c > 0 ? 0.022 : 0.075)) ** 2)) * smooth((1.72 - x) / 0.5) * smooth((x + 1.92) / 0.4);
  return out.set(x + dz * inv * h, y, sgn * (z - dx * inv * h));
}
const tmp = new Vector3();
/** Bel çizgisindeki yarı genişlik. */
const beltZ = (x) => {
  shell(lAtX(x), beltY(x), tmp);
  return tmp.z;
};
const beltZs = through(Array.from({ length: 30 }, (_, i) => {
  const x = lerp(1.1, -1.75, i / 29);
  return [x, beltZ(x)];
}));

// ── Üst yapı ──
/** Yan ray (A direği → tavan kenarı → C direği) yüksekliği. */
export const railY = through([
  [0.94, 0.925], [0.75, 1.045], [0.5, 1.186], [0.25, 1.306], [0.05, 1.378], [-0.12, 1.41], [-0.35, 1.424],
  [-0.6, 1.414], [-0.85, 1.372], [-1.1, 1.276], [-1.35, 1.14], [-1.57, 1.024],
]);
/** Yan cam yüzeyinin z'si: bel çizgisinden yukarı içe eğimli ve hafif bombeli. */
export function sideZ(x, y) {
  const h = y - beltY(x);
  return beltZs(x) - 0.008 - 0.37 * h - 0.2 * h * Math.abs(h);
}
export const railZ = (u) => sideZ(u, railY(u));
export const side = (x, y, out, sgn = 1) => out.set(x, y, sgn * sideZ(x, y));

const bow = (u) => 0.05 * smooth(u / 0.92) - 0.075 * smooth((-0.75 - u) / 0.8);
const crown = (u) => 0.036 - 0.01 * smooth(u / 0.9) - 0.012 * smooth((-0.85 - u) / 0.7);
export function roof(u, w, out) {
  const k = 1 - w * w;
  return out.set(u + bow(u) * k, railY(u) + crown(u) * k, w * railZ(u));
}
const r1 = new Vector3();
function railRaw(u, b, out) {
  if (b >= 0) return side(u, railY(u) - b, out);
  return roof(u, 1 + b / railZ(u), out);
}
/** Yan ray çevresi; köşe ±12 mm'de yuvarlatılır. */
export function rail(u, b, out, sgn = 1) {
  const e = 0.012 * clamp(1.6 - Math.abs(b) / 0.02, 0, 1);
  railRaw(u, b - e, out);
  railRaw(u, b + e, r1);
  out.add(r1).multiplyScalar(0.5);
  out.z *= sgn;
  return out;
}
/** Yan rayın d kadar içinden (dik uzaklık) geçen eğrinin düşey payı: eğimli direkte de eşit kalınlık verir. */
export const drop = (u, d) => d * Math.hypot(1, railY.d(u));

// ── Kaput ve bagaj kapağı sınırları: omuz eğrisinin içe kaydırılmışı ──
export const hoodInset = through([[2.3, 0.006], [2.1, 0.006], [1.9, 0.007], [1.76, 0.02], [1.5, 0.07], [1.2, 0.105], [0.9, 0.115]]);
export const deckInset = through([[-1.4, 0.15], [-1.6, 0.14], [-1.85, 0.105], [-2.05, 0.06], [-2.2, 0.024], [-2.3, 0.013]]);
export function inset(l, d, out) {
  const x = planX(l);
  shell(l, beltY(x), out);
  const dx = planX.d(l);
  const dz = planZ.d(l);
  const inv = 1 / Math.hypot(dx, dz);
  out.x -= dz * inv * d;
  out.z += dx * inv * d;
  return out;
}
/** Sınır eğrisini x → z ve z → x tablolarına çevirir. */
function outline(l0, l1, insetFn) {
  const xz = [];
  const zx = [];
  for (let i = 0; i <= 60; i++) {
    const p = inset(lerp(l0, l1, i / 60), insetFn(planX(lerp(l0, l1, i / 60))), new Vector3());
    xz.push([p.x, p.z]);
    zx.push([p.z, p.x]);
  }
  return { xz, zx };
}
const FC = 0.6; // kaput ön köşesi (plan eğrisinde ortadan uzaklık)
const RC = LEN - 0.56; // bagaj kapağı arka köşesi
const hoodSide = outline(FC, lAtX(0.88), hoodInset);
const hoodNose = outline(0, FC, hoodInset);
const deckSide = outline(lAtX(-1.4), RC, deckInset);
const deckTail = outline(RC, LEN, deckInset);
export const hoodZ = through(hoodSide.xz);
export const hoodX = through(hoodNose.zx);
export const deckZ = through(deckSide.xz);
export const deckX = through(deckTail.zx);
export const HOOD_C = inset(FC, hoodInset(planX(FC)), new Vector3());
export const DECK_C = inset(RC, deckInset(planX(RC)), new Vector3());
export { FC, RC };

const hoodBase = through([[0.9, 0.93], [0.985, 0.924], [1.3, 0.896], [1.6, 0.856], [1.9, 0.803], [2.1, 0.757], [2.225, 0.714]]);
/** Kaput üst yüzeyi (yükseklik alanı): bombe + öne doğru yaklaşan iki güç çizgisi. */
export function hoodY(x, z) {
  const w = Math.abs(z) / 0.8;
  const ridge = lerp(0.5, 0.34, clamp((x - 0.95) / 1.25, 0, 1));
  const k = (Math.abs(z) - ridge) / 0.06;
  return hoodBase(x) + 0.03 * (1 - w * w) * (1 - 0.35 * smooth((x - 1.2) / 1)) + 0.0045 * Math.exp(-k * k) * smooth((2.02 - x) / 0.4);
}
const deckBase = through([[-1.45, 1.03], [-1.6, 1.024], [-1.9, 1.014], [-2.15, 1.0], [-2.25, 0.99]]);
export function deckY(x, z) {
  const w = z / 0.75;
  return deckBase(x) + 0.018 * (1 - w * w) + 0.02 * smooth((-2.08 - x) / 0.14) * (1 - 0.6 * w * w);
}

/** Kaporta dışını gösteren yaklaşık yön (panel normallerini dışa çevirmek için). */
const dirOut = new Vector3();
export const outward = (p) => dirOut.set(p.x - clamp(p.x, -1.5, 1.5) * 0.92, p.y - 0.62, p.z);
