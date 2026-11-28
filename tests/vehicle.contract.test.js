import { describe, it, expect } from 'vitest';
import { Box3 } from 'three';
import { createRegistry } from '../src/core/registry.js';
import { buildVehicle } from '../src/models/index.js';
import { CONTENT, FIELDS } from '../src/data/content.js';
import { VARIANTS } from '../src/core/variants.js';

const registry = createRegistry();
const root = buildVehicle(registry);
root.updateMatrixWorld(true);

describe('araç sözleşmesi', () => {
  it('her parçanın metni var', () => {
    const missing = [...registry.infoKeys()].filter((k) => !CONTENT.has(k));
    expect(missing).toEqual([]);
  });

  it('her metnin bir parçası var', () => {
    const keys = registry.infoKeys();
    const orphan = [...CONTENT.keys()].filter((k) => !keys.has(k));
    expect(orphan).toEqual([]);
  });

  it('metin kaydının sistemi parçanın sistemiyle aynı', () => {
    const bad = registry.all().filter((p) => CONTENT.get(p.info)?.system !== p.system).map((p) => p.id);
    expect(bad).toEqual([]);
  });

  it('zorunlu alanlar dolu', () => {
    const bad = [];
    for (const [id, c] of CONTENT) {
      for (const f of FIELDS) {
        const v = c[f];
        const ok = f === 'belirtiler' ? Array.isArray(v) && v.length >= 2 && v.every((s) => s.trim().length > 5) : typeof v === 'string' && v.trim().length > (f === 'ad' ? 1 : 15);
        if (!ok) bad.push(`${id}.${f}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('bakım metinleri üretici uyarısını içerir', () => {
    const bad = [...CONTENT.values()].filter((c) => !/üretici/i.test(c.bakim)).map((c) => c.id);
    expect(bad).toEqual([]);
  });

  it('parçalar araç zarfı içinde', () => {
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
      if (!(okX && okY && okZ)) out.push(`${p.id}: ${box.min.toArray().map((v) => v.toFixed(2))} → ${box.max.toArray().map((v) => v.toFixed(2))}`);
    }
    expect(out).toEqual([]);
  });

  it('her türde mesh sayısı bütçe içinde (< 300)', () => {
    for (const v of VARIANTS) {
      let n = 0;
      for (const p of registry.forVariant(v)) p.object.traverse((o) => o.isMesh && n++);
      expect(n, v).toBeLessThan(300);
    }
  });

  it('geometrilerde NaN yok', () => {
    const bad = [];
    for (const p of registry.all()) {
      p.object.traverse((o) => {
        if (!o.isMesh) return;
        const a = o.geometry.getAttribute('position').array;
        for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return bad.push(p.id);
      });
    }
    expect(bad).toEqual([]);
  });
});
