import { describe, it, expect } from 'vitest';
import { Box3, Vector3 } from 'three';
import { createRegistry } from '../../src/core/registry.js';
import { buildVehicle, loadModelModules } from '../../src/models/index.js';
import { CONTENT, loadContent } from '../../src/data/content.js';
import { D } from '../../src/models/dims.js';

await Promise.all([loadModelModules(['ev']), loadContent()]);

const registry = createRegistry();
const root = buildVehicle(registry, { only: ['ev'] });
root.updateMatrixWorld(true);

const INFO_IDS = [
  'batarya-paketi', 'batarya-kapagi', 'batarya-modulleri', 'bms', 'batarya-sogutma-plakasi',
  'servis-ayirici', 'elektrik-motoru', 'invertor', 'reduktor', 'arac-kontrol-unitesi',
  'arac-ustu-sarj-cihazi', 'dc-dc-donusturucu', 'sarj-soketi', 'yuksek-gerilim-kablolari',
  'elektrikli-klima-kompresoru', 'isi-pompasi', 'batarya-sogutucusu', 'elektrikli-su-pompasi',
  'sogutma-hatlari-ev',
];
const SYSTEM_OF = {
  reduktor: 'aktarma',
  'arac-kontrol-unitesi': 'elektrik',
  'elektrikli-klima-kompresoru': 'klima',
  'isi-pompasi': 'klima',
  'batarya-sogutucusu': 'sogutma',
  'elektrikli-su-pompasi': 'sogutma',
  'sogutma-hatlari-ev': 'sogutma',
};

describe('ev modülü', () => {
  it('tüm bilgi kimlikleri var ve metinleri tanımlı', () => {
    const keys = registry.infoKeys();
    for (const id of INFO_IDS) {
      expect(keys.has(id), id).toBe(true);
      expect(CONTENT.has(id), `metin ${id}`).toBe(true);
    }
  });

  it('parçalar yalnızca ev türünde; sistemler görevdeki gibi', () => {
    for (const p of registry.all()) {
      expect([...p.variants], p.id).toEqual(['ev']);
      expect(p.system, p.id).toBe(SYSTEM_OF[p.info] ?? 'ev');
    }
  });

  it('mesh sayısı bütçe içinde (<= 45)', () => {
    let n = 0;
    root.traverse((o) => o.isMesh && n++);
    expect(n).toBeLessThanOrEqual(45);
  });

  it('batarya paketi dims sınırında (±1 cm) ve üstü y=0.26 altında', () => {
    const b = D.bataryaPaketi;
    const box = new Box3().setFromObject(registry.get('batarya-paketi').object);
    expect(box.min.x).toBeCloseTo(b.xMin, 1);
    expect(Math.abs(box.min.x - b.xMin)).toBeLessThan(0.01);
    expect(Math.abs(box.max.x - b.xMax)).toBeLessThan(0.01);
    expect(Math.abs(box.min.y - b.yMin)).toBeLessThan(0.01);
    expect(Math.abs(box.max.z - b.zYari)).toBeLessThan(0.01);
    expect(Math.abs(box.min.z + b.zYari)).toBeLessThan(0.01);
    expect(box.max.y).toBeLessThan(0.26);
  });

  it('motor merkezi dims.elektrikMotoru noktasına 3 cm içinde', () => {
    const c = new Box3().setFromObject(registry.get('elektrik-motoru').object);
    // gövde ekseni = parça kökü (kaide ve klemens bölgesi kutuyu kaydırır; eksen esas alınır)
    const axis = new Vector3().setFromMatrixPosition(registry.get('elektrik-motoru').object.matrixWorld);
    expect(axis.distanceTo(new Vector3(...D.elektrikMotoru))).toBeLessThan(0.03);
    expect(c.isEmpty()).toBe(false);
  });

  it('şarj soketi dims.sarjSoketi yakınında (≤ 10 cm)', () => {
    const p = new Vector3().setFromMatrixPosition(registry.get('sarj-soketi').object.matrixWorld);
    expect(p.distanceTo(new Vector3(...D.sarjSoketi))).toBeLessThan(0.1);
  });
});
