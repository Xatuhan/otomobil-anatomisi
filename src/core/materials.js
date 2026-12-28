/**
 * Paylaşılan malzemeler. Aynı malzemeyi kullanan her parça tek bir GPU programını paylaşır.
 * Ton ve vurgu kopyaları önbelleklidir; önbellek boyutu taban malzeme sayısıyla sınırlıdır.
 */
import { MeshPhysicalMaterial, MeshStandardMaterial, LineBasicMaterial, DoubleSide, Color } from 'three';
import { plateTexture, screenTexture, tireBump } from './textures.js';

/** Kenar çizgileri (teknik resim görünümü). Renkler tema değişince viewer tarafından güncellenir. */
export const EDGE = new LineBasicMaterial({ color: 0x1d1f22, transparent: true, opacity: 0.55 });
export const EDGE_GHOST = new LineBasicMaterial({ color: 0x1d1f22, transparent: true, opacity: 0.2, depthWrite: false });
/** Çizgiler açık mı? Hayalet parçaların çizgisi bundan bağımsız hep görünür (yüzeyleri çizilmez). */
export const edgeState = { on: false };

const std = (color, roughness, metalness, extra = {}) =>
  new MeshStandardMaterial({ color, roughness, metalness, ...extra });

/** Saydam yüzeyde yansıma, saydamlıkla birlikte sönmesin: parlayan nokta opaklaşır (cam böyle görünür). */
function glassy(m) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      'diffuseColor.a = min(1.0, diffuseColor.a + max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)));\n#include <opaque_fragment>',
    );
  };
  m.customProgramCacheKey = () => 'cam';
  return m;
}

/** Döküm/dokulu yüzey: parça uzayında ince gürültü pürüzlülüğü ve tonu değiştirir (doku dosyası yok). */
function grainy(m, scale, rough, tone) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vGr;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvGr = position * ${scale.toFixed(1)};`);
    sh.fragmentShader =
      `varying vec3 vGr;
      float grH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float grN(vec3 p) {
        vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(grH(i), grH(i + vec3(1, 0, 0)), f.x), mix(grH(i + vec3(0, 1, 0)), grH(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(grH(i + vec3(0, 0, 1)), grH(i + vec3(1, 0, 1)), f.x), mix(grH(i + vec3(0, 1, 1)), grH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }\n` +
      sh.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float gr = grN(vGr) - 0.5;
        roughnessFactor = clamp(roughnessFactor + gr * ${rough.toFixed(2)}, 0.05, 1.0);
        diffuseColor.rgb *= 1.0 + gr * ${tone.toFixed(2)};`,
      );
  };
  m.customProgramCacheKey = () => `doku-${scale}-${rough}-${tone}`;
  return m;
}

const screen = (heater) => {
  const map = screenTexture({ heater });
  return glassy(std(map ? 0xffffff : 0x9fb6c2, 0.04, 0, { map, transparent: true, opacity: map ? 1 : 0.25, depthWrite: false, side: DoubleSide }));
};

/** Araç camı: saydamdır ama gölge düşürür (kabin içi gerçekte de dışarıdan koyudur). */
const carGlass = (m) => {
  m.userData.castShadow = true;
  return m;
};

export const M = {
  // Metalik boya + vernik katı: alttaki pul parlaması ile üstteki keskin yansıma ayrı katmanlardır
  boya: new MeshPhysicalMaterial({ color: 0x24527c, roughness: 0.42, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.04 }),
  celik: std(0x9aa0a6, 0.38, 0.9),
  celikKoyu: std(0x4a4f55, 0.5, 0.75),
  dokum: grainy(std(0x66686a, 0.72, 0.6), 520, 0.28, 0.16),
  jant: std(0xc6cace, 0.26, 0.9),
  aluminyum: grainy(std(0xc3c7cb, 0.34, 0.95), 420, 0.14, 0.06),
  kaucuk: std(0x1b1c1e, 0.88, 0.0),
  lastik: std(0x1a1b1c, 0.86, 0.0, { bumpMap: tireBump(), bumpScale: 2.2 }),
  plastik: std(0x222427, 0.62, 0.0),
  plastikAcik: std(0x8d9196, 0.55, 0.0),
  siyahParlak: std(0x0b0c0d, 0.16, 0.0),
  cam: carGlass(glassy(std(0x5d7078, 0.04, 0, { transparent: true, opacity: 0.24, depthWrite: false, side: DoubleSide }))),
  camOn: carGlass(screen(false)),
  camArka: carGlass(screen(true)),
  ayna: std(0xdfe5e8, 0.02, 1.0),
  krom: std(0xe2e5e8, 0.08, 1.0),
  bakir: std(0xb8733d, 0.35, 0.9),
  pirinc: std(0xb59a4d, 0.35, 0.85),
  yuksekGerilim: std(0xf26b1d, 0.5, 0.05), // RAL 2003 benzeri turuncu
  kumas: grainy(std(0x3a3d42, 0.95, 0.0), 900, 0, 0.4),
  deri: std(0x2a2724, 0.6, 0.0),
  far: glassy(std(0xe8eef1, 0.03, 0, { transparent: true, opacity: 0.08, depthWrite: false })),
  led: std(0xf4f7fa, 0.3, 0, { emissive: 0xeaf3ff, emissiveIntensity: 0.9 }),
  stop: glassy(std(0xa3131a, 0.06, 0, { transparent: true, opacity: 0.72, depthWrite: false })),
  ledKirmizi: std(0xff4038, 0.35, 0, { emissive: 0xff1c14, emissiveIntensity: 0.9 }),
  plaka: std(0xffffff, 0.5, 0, { map: plateTexture() }),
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
    t.map = null; // desenli yüzey (cam bandı, plaka) düz tonla boyanır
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
