import { describe, it, expect } from 'vitest';
import { Box3 } from 'three';
import { createRegistry } from '../src/core/registry.js';
import { buildVehicle, loadModelModules } from '../src/models/index.js';
import { CONTENT, FIELDS, loadContent } from '../src/data/content.js';
import { VARIANTS } from '../src/core/variants.js';
import { FAULTS, PARTS as FAULT_PARTS, partsFor } from '../src/faults/catalog.js';
import { HASARLAR } from '../src/faults/state.js';

await Promise.all([loadModelModules(), loadContent()]);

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

  it('her türde mesh sayısı (< 300) ve kenar çizgileriyle çizim çağrısı (< 600) bütçe içinde', () => {
    for (const v of VARIANTS) {
      let meshes = 0;
      let edgeEligible = 0;
      for (const p of registry.forVariant(v)) {
        p.object.traverse((o) => {
          if (!o.isMesh) return;
          meshes++;
          if (!o.userData.noEdges) edgeEligible++;
        });
      }
      expect(meshes, `${v} mesh`).toBeLessThan(300);
      expect(meshes + edgeEligible, `${v} mesh+kenar`).toBeLessThan(600);
    }
  });

  it('türlere özgü ayırt edici parçalar doğru dağılıyor', () => {
    const infos = (v) => new Set(registry.forVariant(v).map((p) => p.info));
    const benzin = infos('benzin');
    const dizel = infos('dizel');
    const lpg = infos('lpg');
    const ev = infos('ev');

    expect(benzin.has('buji')).toBe(true);
    expect(dizel.has('buji')).toBe(false);
    for (const id of ['kizdirma-bujisi', 'dpf', 'adblue-deposu']) expect(dizel.has(id), id).toBe(true);
    for (const id of ['lpg-tanki', 'lpg-reduktoru', 'buji']) expect(lpg.has(id), id).toBe(true);
    for (const id of ['yakit-deposu', 'egzoz-hatti', 'motor-blogu']) expect(ev.has(id), id).toBe(false);
    for (const id of ['batarya-paketi', 'elektrik-motoru', 'invertor', 'sarj-soketi']) expect(ev.has(id), id).toBe(true);
  });

  it('arıza kataloğu ve hasar kayıtlarındaki tüm parça kimlikleri kayıt defterinde mevcut', () => {
    const allInfos = registry.infoKeys();
    const missingCatalog = FAULT_PARTS.filter((id) => !allInfos.has(id));
    expect(missingCatalog).toEqual([]);

    const missingFaultParts = [];
    for (const f of FAULTS) {
      for (const partInfo of f.parts) {
        if (!allInfos.has(partInfo)) missingFaultParts.push(`${f.id}:${partInfo}`);
      }
    }
    expect(missingFaultParts).toEqual([]);

    const missingDamageParts = [];
    for (const [dId, d] of Object.entries(HASARLAR)) {
      for (const partInfo of d.parts) {
        if (!allInfos.has(partInfo)) missingDamageParts.push(`${dId}:${partInfo}`);
      }
    }
    expect(missingDamageParts).toEqual([]);

    for (const v of VARIANTS) {
      const vInfos = new Set(registry.forVariant(v).map((p) => p.info));
      const bad = [...partsFor(v)].filter((id) => !vInfos.has(id));
      expect(bad, `partsFor(${v})`).toEqual([]);
    }

    const missingPerVariant = [];
    for (const f of FAULTS) {
      for (const v of f.variants) {
        const regInfos = new Set(registry.forVariant(v).map((p) => p.info));
        const vParts = partsFor(v);
        for (const partInfo of f.parts) {
          if (!regInfos.has(partInfo)) missingPerVariant.push(`${f.id}@${v}:reg:${partInfo}`);
          if (!vParts.has(partInfo)) missingPerVariant.push(`${f.id}@${v}:partsFor:${partInfo}`);
        }
      }
    }
    expect(missingPerVariant).toEqual([]);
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
