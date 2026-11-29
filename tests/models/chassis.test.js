import { describe, it, expect } from 'vitest';
import { Box3, Vector3 } from 'three';
import { createRegistry } from '../../src/core/registry.js';
import { buildVehicle } from '../../src/models/index.js';
import { CONTENT, FIELDS, loadContent } from '../../src/data/content.js';
import { VARIANTS, ICE } from '../../src/core/variants.js';

await loadContent();

const registry = createRegistry();
const root = buildVehicle(registry, { only: ['wheels', 'chassis', 'steering', 'brakes'] });
root.updateMatrixWorld(true);

const B_SYSTEMS = new Set(['sasi', 'direksiyon', 'fren']);
const bParts = registry.all().filter((p) => B_SYSTEMS.has(p.system));

const EXPECTED_IDS = [
  // Şasi
  'on-alt-sasi',
  'on-amortisor-sol',
  'on-amortisor-sag',
  'on-salincak-sol',
  'on-salincak-sag',
  'rotil-sol',
  'rotil-sag',
  'aks-tasiyici-sol',
  'aks-tasiyici-sag',
  'viraj-demiri',
  'arka-torsiyon-kirisi',
  'arka-amortisor-sol',
  'arka-amortisor-sag',
  'arka-yay-sol',
  'arka-yay-sag',
  // Direksiyon
  'direksiyon-simidi',
  'direksiyon-mili',
  'eps-motoru',
  'kremayer',
  'rot-mili-sol',
  'rot-mili-sag',
  // Fren
  'on-fren-diski-sol',
  'on-fren-diski-sag',
  'on-kaliper-sol',
  'on-kaliper-sag',
  'fren-balatasi-sol',
  'fren-balatasi-sag',
  'arka-kampana-sol',
  'arka-kampana-sag',
  'arka-fren-pabucu-sol',
  'arka-fren-pabucu-sag',
  'fren-ana-merkezi',
  'fren-servosu',
  'elektrikli-fren-servosu',
  'abs-unitesi',
  'fren-hatlari',
  'abs-sensoru-on-sol',
  'abs-sensoru-on-sag',
  'abs-sensoru-arka-sol',
  'abs-sensoru-arka-sag',
  'el-freni-teli',
];

function centerOf(part) {
  const box = new Box3().setFromObject(part.object);
  return box.getCenter(new Vector3());
}

describe('şasi, direksiyon ve fren modelleri', () => {
  it('beklenen tüm parça kimlikleri mevcut', () => {
    for (const id of EXPECTED_IDS) {
      expect(registry.has(id), id).toBe(true);
    }
  });

  it('her parçanın eşleşen sistemde geçerli metni var', () => {
    for (const p of bParts) {
      const c = CONTENT.get(p.info);
      expect(c, `${p.id} → ${p.info}`).toBeDefined();
      expect(c.system, p.id).toBe(p.system);
      for (const f of FIELDS) {
        const v = c[f];
        if (f === 'belirtiler') {
          expect(Array.isArray(v) && v.length >= 2 && v.every((s) => s.trim().length > 5), `${p.info}.${f}`).toBe(true);
        } else {
          expect(typeof v === 'string' && v.trim().length > (f === 'ad' ? 1 : 15), `${p.info}.${f}`).toBe(true);
        }
      }
      expect(c.bakim, p.info).toContain('Üreticinin bakım kitapçığı esastır.');
    }
  });

  it('fren-servosu ev türünde yok, içten yanmalılarda var', () => {
    for (const v of ICE) {
      const ids = new Set(registry.forVariant(v).map((p) => p.id));
      expect(ids.has('fren-servosu'), v).toBe(true);
      expect(ids.has('elektrikli-fren-servosu'), v).toBe(false);
    }
    const evIds = new Set(registry.forVariant('ev').map((p) => p.id));
    expect(evIds.has('fren-servosu')).toBe(false);
    expect(evIds.has('elektrikli-fren-servosu')).toBe(true);
  });

  it('bu üç modülde toplam mesh sayısı bütçe içinde (≤ 52 ve ≤ 70)', () => {
    let totalAll = 0;
    for (const p of bParts) p.object.traverse((o) => o.isMesh && totalAll++);
    expect(totalAll).toBeLessThanOrEqual(52);
    expect(totalAll).toBeLessThanOrEqual(70);

    for (const v of VARIANTS) {
      let n = 0;
      for (const p of registry.forVariant(v)) {
        if (!B_SYSTEMS.has(p.system)) continue;
        p.object.traverse((o) => o.isMesh && n++);
      }
      expect(n, v).toBeLessThanOrEqual(52);
    }
  });

  it('her ön fren diski merkezi tekerlek merkezine x/y de 0.12 m içinde ve z de içeride', () => {
    for (const side of ['sol', 'sag']) {
      const wheel = registry.get(`lastik-on-${side}`);
      const disc = registry.get(`on-fren-diski-${side}`);
      expect(wheel).toBeDefined();
      expect(disc).toBeDefined();

      const wc = centerOf(wheel);
      const dc = centerOf(disc);
      expect(Math.abs(dc.x - wc.x), `${side} dx`).toBeLessThanOrEqual(0.12);
      expect(Math.abs(dc.y - wc.y), `${side} dy`).toBeLessThanOrEqual(0.12);
      expect(Math.abs(dc.z), `${side} |z| içeride`).toBeLessThan(Math.abs(wc.z));
      expect(Math.sign(dc.z), `${side} z işareti`).toBe(Math.sign(wc.z));
    }
  });

  it('parçalar araç zarfı içinde ve NaN içermez', () => {
    const box = new Box3();
    for (const p of bParts) {
      box.setFromObject(p.object);
      expect(box.isEmpty(), p.id).toBe(false);
      expect(box.min.x, `${p.id} min.x`).toBeGreaterThanOrEqual(-2.6);
      expect(box.max.x, `${p.id} max.x`).toBeLessThanOrEqual(2.6);
      expect(box.min.y, `${p.id} min.y`).toBeGreaterThanOrEqual(-0.05);
      expect(box.max.y, `${p.id} max.y`).toBeLessThanOrEqual(1.6);
      expect(box.min.z, `${p.id} min.z`).toBeGreaterThanOrEqual(-1.0);
      expect(box.max.z, `${p.id} max.z`).toBeLessThanOrEqual(1.0);

      p.object.traverse((o) => {
        if (!o.isMesh) return;
        const a = o.geometry.getAttribute('position').array;
        for (let i = 0; i < a.length; i++) {
          expect(Number.isFinite(a[i]), `${p.id} NaN`).toBe(true);
        }
      });
    }
  });
});
