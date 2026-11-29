import { describe, it, expect } from 'vitest';
import { Box3, Vector3 } from 'three';
import { createRegistry } from '../../src/core/registry.js';
import { buildVehicle } from '../../src/models/index.js';
import { KATALIZOR_YERI } from '../../src/models/exhaust.js';
import { CONTENT, loadContent } from '../../src/data/content.js';
import { D } from '../../src/models/dims.js';

await loadContent();

const registry = createRegistry();
const root = buildVehicle(registry, { only: ['cooling', 'electrical', 'exhaust', 'climate'] });
root.updateMatrixWorld(true);

const ids = [
  'radyator', 'radyator-fani', 'su-pompasi', 'termostat', 'genlesme-kabi', 'radyator-hortumlari',
  'aku', 'sigorta-kutusu', 'motor-kontrol-unitesi', 'kablo-demeti', 'korna',
  'katalitik-konvertor', 'lambda-sondasi-on', 'lambda-sondasi-arka', 'egzoz-hatti', 'orta-susturucu', 'arka-susturucu', 'isi-kalkani',
  'klima-kompresoru', 'kondenser', 'hvac-kutusu', 'polen-filtresi', 'klima-borulari',
];
const has = (id, v) => registry.forVariant(v).some((p) => p.id === id);

describe('soğutma, elektrik, egzoz, klima', () => {
  it('tüm parçalar kayıtlı (bütün kimlikler var)', () => {
    for (const id of ids) expect(registry.has(id), id).toBe(true);
  });

  it('tür kısıtları', () => {
    for (const id of ['su-pompasi', 'termostat', 'egzoz-hatti', 'klima-kompresoru']) expect(has(id, 'ev'), id).toBe(false);
    for (const id of ['su-pompasi', 'termostat', 'egzoz-hatti', 'klima-kompresoru']) for (const v of ['benzin', 'dizel', 'lpg']) expect(has(id, v), `${id}/${v}`).toBe(true);
    expect(registry.forVariant('benzin').some((p) => p.id === 'katalitik-konvertor')).toBe(true);
    expect(has('katalitik-konvertor', 'lpg')).toBe(true);
    expect(has('katalitik-konvertor', 'dizel')).toBe(false);
    expect(has('katalitik-konvertor', 'ev')).toBe(false);
    for (const id of ['radyator', 'aku', 'kondenser']) for (const v of ['benzin', 'dizel', 'lpg', 'ev']) expect(has(id, v), `${id}/${v}`).toBe(true);
  });

  it('her bilgi kaydının metni var, tersi de geçerli (bu modüller için)', () => {
    const keys = registry.infoKeys();
    for (const k of keys) expect(CONTENT.has(k), k).toBe(true);
    const mine = new Set(['sogutma', 'elektrik', 'egzoz', 'klima']);
    for (const [k, c] of CONTENT) {
      if (!mine.has(c.system)) continue;
      if (/cooling|electrical|exhaust|climate/.test(c.file)) expect(keys.has(k), k).toBe(true);
    }
  });

  it('mesh sayısı ≤ 60 (tüm parçalar toplamı)', () => {
    let n = 0;
    for (const p of registry.all()) p.object.traverse((o) => o.isMesh && n++);
    expect(n).toBeLessThanOrEqual(60);
  });

  it('egzoz ucu dims.egzozUcu noktasına 3 cm içinde', () => {
    const tip = registry.get('arka-susturucu').object.getObjectByName('egzoz-ucu');
    const c = new Box3().setFromObject(tip).getCenter(new Vector3());
    expect(c.distanceTo(new Vector3(...D.egzozUcu))).toBeLessThan(0.03);
  });

  it('katalizör sabit konumda ve manifold çıkışının hemen arkasında', () => {
    const k = registry.get('katalitik-konvertor').object.position;
    expect(k.toArray()).toEqual(KATALIZOR_YERI);
    expect(D.egzozManifoldCikisi[0] - k.x).toBeGreaterThan(0.05);
    expect(D.egzozManifoldCikisi[0] - k.x).toBeLessThan(0.25);
  });

  it('radyatör D.radyator konumunda, kondenser onun önünde', () => {
    expect(registry.get('radyator').object.position.toArray()).toEqual(D.radyator);
    expect(registry.get('kondenser').object.position.x).toBeGreaterThan(D.radyator[0]);
  });
});
