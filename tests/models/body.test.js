import { describe, it, expect } from 'vitest';
import { Box3, Vector3 } from 'three';
import { createRegistry } from '../../src/core/registry.js';
import { buildVehicle } from '../../src/models/index.js';
import { CONTENT, FIELDS, loadContent } from '../../src/data/content.js';
import { VARIANTS, ICE } from '../../src/core/variants.js';
import { D } from '../../src/models/dims.js';

await loadContent();

const registry = createRegistry();
const root = buildVehicle(registry, { only: ['body', 'interior'] });
root.updateMatrixWorld(true);

const EXPECTED_BODY_IDS = [
  'govde-iskeleti',
  'tavan',
  'kaput',
  'bagaj-kapagi',
  'on-kapi-sol',
  'on-kapi-sag',
  'arka-kapi-sol',
  'arka-kapi-sag',
  'on-camurluk-sol',
  'on-camurluk-sag',
  'arka-camurluk-sol',
  'arka-camurluk-sag',
  'on-tampon',
  'arka-tampon',
  'on-darbe-kirisi',
  'arka-darbe-kirisi',
  'radyator-izgarasi',
  'on-cam',
  'arka-cam',
  'yan-cam-on-sol',
  'yan-cam-on-sag',
  'yan-cam-arka-sol',
  'yan-cam-arka-sag',
  'yan-ayna-sol',
  'yan-ayna-sag',
  'far-sol',
  'far-sag',
  'stop-sol',
  'stop-sag',
  'yakit-kapagi',
];

const EXPECTED_INTERIOR_IDS = [
  'on-koltuk-sol',
  'on-koltuk-sag',
  'arka-koltuk',
  'emniyet-kemeri-sol',
  'emniyet-kemeri-sag',
  'hava-yastigi-surucu',
  'hava-yastigi-yolcu',
  'hava-yastigi-perde',
  'gosterge-paneli',
  'gosterge-tablosu',
  'orta-konsol',
  'gaz-pedali',
  'fren-pedali',
  'debriyaj-pedali',
  'vites-kolu',
  'vites-secici',
  'el-freni',
];

describe('kaporta ve iç mekân (body + interior)', () => {
  it('beklenen tüm gövde ve iç mekân parça kimlikleri mevcut', () => {
    const ids = new Set(registry.all().map((p) => p.id));
    for (const id of [...EXPECTED_BODY_IDS, ...EXPECTED_INTERIOR_IDS]) {
      expect(ids.has(id), `eksik parça: ${id}`).toBe(true);
    }
    expect(ids.has('direksiyon-simidi')).toBe(false);
  });

  it('her parçanın metni ve eşleşen sistemi var, zorunlu alanlar dolu', () => {
    for (const p of registry.all()) {
      const c = CONTENT.get(p.info);
      expect(c, `metin eksik: ${p.info}`).toBeDefined();
      expect(c.system, `sistem uyuşmazlığı: ${p.id}`).toBe(p.system);
      for (const f of FIELDS) {
        const v = c[f];
        if (f === 'belirtiler') {
          expect(Array.isArray(v) && v.length >= 2 && v.every((s) => s.trim().length > 5), `${p.info}.${f}`).toBe(true);
        } else {
          expect(typeof v === 'string' && v.trim().length > (f === 'ad' ? 1 : 15), `${p.info}.${f}`).toBe(true);
        }
      }
      expect(c.bakim).toContain('Üreticinin bakım kitapçığı esastır.');
    }
  });

  it('tür kısıtları doğru: debriyaj-pedali ve vites-kolu yalnızca ICE, vites-secici yalnızca ev', () => {
    const evIds = new Set(registry.forVariant('ev').map((p) => p.id));
    expect(evIds.has('debriyaj-pedali')).toBe(false);
    expect(evIds.has('vites-kolu')).toBe(false);
    expect(evIds.has('vites-secici')).toBe(true);

    for (const v of ICE) {
      const ids = new Set(registry.forVariant(v).map((p) => p.id));
      expect(ids.has('debriyaj-pedali'), v).toBe(true);
      expect(ids.has('vites-kolu'), v).toBe(true);
      expect(ids.has('vites-secici'), v).toBe(false);
    }
  });

  it('toplam mesh sayısı bütçe içinde (≤ 78; araç geneli sınırı < 300 sözleşme testinde)', () => {
    let totalAll = 0;
    for (const p of registry.all()) p.object.traverse((o) => o.isMesh && totalAll++);
    expect(totalAll).toBeLessThanOrEqual(78);

    for (const v of VARIANTS) {
      let n = 0;
      for (const p of registry.forVariant(v)) p.object.traverse((o) => o.isMesh && n++);
      expect(n, v).toBeLessThanOrEqual(78);
    }
  });

  it('geometrilerde NaN veya sonsuz değer yok', () => {
    const bad = [];
    for (const p of registry.all()) {
      p.object.traverse((o) => {
        if (!o.isMesh) return;
        const a = o.geometry.getAttribute('position').array;
        for (let i = 0; i < a.length; i++) {
          if (!Number.isFinite(a[i])) {
            bad.push(p.id);
            return;
          }
        }
      });
    }
    expect(bad).toEqual([]);
  });

  it('tüm parçalar araç zarfı içinde', () => {
    const box = new Box3();
    const out = [];
    for (const p of registry.all()) {
      box.setFromObject(p.object);
      if (box.isEmpty()) {
        out.push(`${p.id}: boş`);
        continue;
      }
      const okX = box.min.x >= -2.6 && box.max.x <= 2.6;
      const okY = box.min.y >= -0.05 && box.max.y <= 1.6;
      const okZ = box.min.z >= -1.0 && box.max.z <= 1.0;
      if (!(okX && okY && okZ)) {
        out.push(`${p.id}: ${box.min.toArray().map((x) => x.toFixed(2))} → ${box.max.toArray().map((x) => x.toFixed(2))}`);
      }
    }
    expect(out).toEqual([]);
  });

  it('sistemler arası bağlantı noktaları dims.js ile uyumlu', () => {
    const flap = registry.get('yakit-kapagi');
    expect(flap.object.position.distanceTo(new Vector3(...D.dolumKapagi))).toBeLessThan(0.02);

    const driverAb = registry.get('hava-yastigi-surucu');
    expect(driverAb.object.position.distanceTo(new Vector3(...D.direksiyonMerkez))).toBeLessThan(0.02);

    const shifter = registry.get('vites-kolu');
    expect(shifter.object.position.distanceTo(new Vector3(0.36, 0.38, 0.0))).toBeLessThan(0.02);
  });
});
