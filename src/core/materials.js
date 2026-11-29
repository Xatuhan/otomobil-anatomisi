/**
 * Paylaşılan malzemeler. Aynı malzemeyi kullanan her parça tek bir GPU programını paylaşır.
 * Ton ve vurgu kopyaları önbelleklidir; önbellek boyutu taban malzeme sayısıyla sınırlıdır.
 */
import { MeshStandardMaterial, LineBasicMaterial, DoubleSide, Color } from 'three';

/** Kenar çizgileri (teknik resim görünümü). Renkler tema değişince viewer tarafından güncellenir. */
export const EDGE = new LineBasicMaterial({ color: 0x1d1f22, transparent: true, opacity: 0.55 });
export const EDGE_GHOST = new LineBasicMaterial({ color: 0x1d1f22, transparent: true, opacity: 0.2, depthWrite: false });

const std = (color, roughness, metalness, extra = {}) =>
  new MeshStandardMaterial({ color, roughness, metalness, ...extra });

export const M = {
  boya: std(0x6f7f8c, 0.32, 0.35),
  boyaIc: std(0x56636d, 0.6, 0.2, { side: DoubleSide }),
  celik: std(0x9aa0a6, 0.35, 0.85),
  celikKoyu: std(0x4a4f55, 0.45, 0.8),
  dokum: std(0x5d5f61, 0.75, 0.55),
  aluminyum: std(0xc3c7cb, 0.3, 0.9),
  kaucuk: std(0x1e1f21, 0.9, 0.0),
  plastik: std(0x2b2d30, 0.65, 0.05),
  plastikAcik: std(0x8d9196, 0.55, 0.05),
  cam: std(0x9fb6c2, 0.05, 0.1, { transparent: true, opacity: 0.32, depthWrite: false, side: DoubleSide }),
  krom: std(0xe2e5e8, 0.12, 1.0),
  bakir: std(0xb8733d, 0.35, 0.9),
  pirinc: std(0xb59a4d, 0.35, 0.85),
  yuksekGerilim: std(0xf26b1d, 0.5, 0.05), // RAL 2003 benzeri turuncu
  kumas: std(0x3a3d42, 0.95, 0.0),
  deri: std(0x2a2724, 0.7, 0.0),
  far: std(0xdfe6ea, 0.05, 0.2, { transparent: true, opacity: 0.55, depthWrite: false }),
  stop: std(0xa3262a, 0.25, 0.1, { transparent: true, opacity: 0.85 }),
  sinyal: std(0xd9831f, 0.3, 0.1),
  sivi: std(0x3f8f86, 0.3, 0.0, { transparent: true, opacity: 0.7 }), // soğutma sıvısı rengi
  yag: std(0x7a5a1d, 0.25, 0.0, { transparent: true, opacity: 0.8 }),
  mavi: std(0x2f5f9e, 0.5, 0.1), // AdBlue kapağı, LPG etiketi
  yesil: std(0x3f7d4f, 0.55, 0.1),
  sari: std(0xd4b02a, 0.5, 0.1),
  kirmizi: std(0xa8302f, 0.5, 0.1),
};
for (const [k, m] of Object.entries(M)) m.name = k;

export const TINTS = {
  vurgu: new Color(0xe0561b),
  ariza: new Color(0xd02a24),
  etkilenen: new Color(0xe3a21a),
};

const ghostCache = new Map();
/**
 * Hayalet kopya: yüzey hiç çizilmez (visible=false), yalnızca parçanın kenar çizgileri soluk kalır
 * (teknik resimdeki gizli çizgi). Yarı saydam yüzeylerin üst üste karışması tümleşik GPU'larda
 * kare süresini ~5 kat artırıyordu (Intel UHD, 1250×976: 4,9 → 23,9 ms).
 */
export function ghostOf(mat) {
  let g = ghostCache.get(mat);
  if (!g) {
    g = mat.clone();
    g.visible = false;
    g.transparent = true;
    g.opacity = 0;
    g.depthWrite = false;
    g.name = mat.name + ':hayalet';
    ghostCache.set(mat, g);
  }
  return g;
}

const tintCache = new Map();
/** Vurgu / arıza / etkilenen tonlu kopya. */
export function tintOf(mat, kind) {
  const key = kind;
  let byMat = tintCache.get(mat);
  if (!byMat) tintCache.set(mat, (byMat = new Map()));
  let t = byMat.get(key);
  if (!t) {
    const c = TINTS[kind];
    if (!c) throw new Error(`Bilinmeyen ton: ${kind}`);
    t = mat.clone();
    t.color = mat.color.clone().lerp(c, 0.78);
    t.emissive = c.clone().multiplyScalar(0.28);
    t.transparent = false;
    t.opacity = 1;
    t.depthWrite = true;
    t.name = `${mat.name}:${kind}`;
    byMat.set(key, t);
  }
  return t;
}
