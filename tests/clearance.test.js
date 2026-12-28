/**
 * Kaporta delinmesi denetimi: motor bölmesindeki ve taban altındaki parçalar kaputun ya da
 * taban sacının dışına taşmamalı. Parça mesh köşelerinden yukarı/aşağı ışın atılır; ışın
 * kaputa/tavana çarpmadan dışarı çıkıyorsa ve nokta gövde çizgisinin üstündeyse parça taşıyordur.
 */
import { describe, it, expect } from 'vitest';
import { Raycaster, Vector3, Box3 } from 'three';
import { rayGrid } from './helpers/ray-grid.js';
import { createRegistry } from '../src/core/registry.js';
import { buildVehicleAsync } from '../src/models/index.js';

const registry = createRegistry();
const root = await buildVehicleAsync(registry);
root.updateMatrixWorld(true);

const hood = registry.get('kaput').object;
// Kaputun ön köşelerinde üst örtü far, çamurluk omzu ve tampondur; motor bölmesi bunların da altında kalmalıdır.
const cover = ['kaput', 'far-sol', 'far-sag', 'on-camurluk-sol', 'on-camurluk-sag', 'on-tampon'].map((id) => registry.get(id).object);
/** Motor bölmesindeki bir noktanın üstünde kaput var mı ve nokta onun altında mı? */
const underHood = rayGrid(cover, 'y');

describe('kaporta delinmesi', () => {
  it('hızlı ışın dizini Raycaster ile aynı sonucu verir', () => {
    const ray = new Raycaster();
    const up = new Vector3(0, 1, 0);
    const q = new Vector3();
    for (let i = 0; i < 60; i++) {
      q.set(0.85 + ((i * 7) % 60) * 0.0241, 0.55 + (i % 9) * 0.045, -0.93 + ((i * 13) % 60) * 0.0317);
      ray.set(q, up);
      expect(underHood(q), q.toArray().join(', ')).toBe(ray.intersectObjects(cover, true).length > 0);
    }
  });

  it('motor bölmesi parçaları kaputun altında kalır', () => {
    const OUTER = new Set(['govde', 'ic', 'tekerlek', 'direksiyon', 'sasi', 'fren']);
    const hb = new Box3().setFromObject(hood);
    const bad = new Set();
    const v = new Vector3();
    for (const p of registry.all()) {
      if (OUTER.has(p.system)) continue;
      p.object.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          // yalnızca kaputun plan alanı içindeki ve kaput tabanının üstündeki noktalar
          if (v.x < hb.min.x + 0.03 || v.x > hb.max.x - 0.03 || Math.abs(v.z) > hb.max.z - 0.05) continue;
          if (v.y < hb.min.y - 0.02) continue;
          if (!underHood(v)) {
            bad.add(`${p.id} (${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`);
            return;
          }
        }
      });
    }
    expect([...bad]).toEqual([]);
  });

  it('taban altı parçaları yolcu bölümüne taşmaz', () => {
    // Yolcu bölümü plan alanında (yangın duvarı ile arka koltuk arkası arası) taban altındaki
    // parçalardan yukarı atılan ışın gövde iskeletine (taban sacına) çarpmalıdır.
    const underFloor = rayGrid([registry.get('govde-iskeleti').object], 'y');
    const UNDER = new Set(['egzoz', 'yakit', 'lpg', 'ev', 'dizel']);
    const bad = new Set();
    const v = new Vector3();
    for (const p of registry.all()) {
      if (!UNDER.has(p.system)) continue;
      p.object.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          // Yolcu bölümü: yangın duvarı (0.9) ile arka koltuk arkası (-1.0) arası; daha arkası bagaj ve
          // aks bölgesidir (dolum boynu tekerlek davlumbazından geçer).
          if (v.x < -1.0 || v.x > 0.9 || Math.abs(v.z) > 0.62 || v.y < 0.12 || v.y > 0.6) continue;
          // 6 mm tolerans: sacın alt yüzüne değen parça taşmış sayılmaz.
          v.y -= 0.006;
          if (!underFloor(v, 1.2)) {
            bad.add(`${p.id} (${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`);
            return;
          }
        }
      });
    }
    expect([...bad]).toEqual([]);
  });

  it('darbe kirişleri tampon kabuğunun içinde kalır', () => {
    const v = new Vector3();
    const bad = [];
    for (const [beamId, bumperId, dir] of [['on-darbe-kirisi', 'on-tampon', 1], ['arka-darbe-kirisi', 'arka-tampon', -1]]) {
      const beam = registry.get(beamId).object;
      const behindBumper = rayGrid([registry.get(bumperId).object], 'x', dir);
      beam.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          if (!behindBumper(v, 1)) {
            bad.push(`${beamId} (${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`);
            return;
          }
        }
      });
    }
    expect(bad).toEqual([]);
  });
});
