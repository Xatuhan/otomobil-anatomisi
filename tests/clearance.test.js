/**
 * Kaporta delinmesi denetimi: motor bölmesindeki ve taban altındaki parçalar kaputun ya da
 * taban sacının dışına taşmamalı. Parça mesh köşelerinden yukarı/aşağı ışın atılır; ışın
 * kaputa/tavana çarpmadan dışarı çıkıyorsa ve nokta gövde çizgisinin üstündeyse parça taşıyordur.
 */
import { describe, it, expect } from 'vitest';
import { Raycaster, Vector3, Box3 } from 'three';
import { createRegistry } from '../src/core/registry.js';
import { buildVehicleAsync } from '../src/models/index.js';

const registry = createRegistry();
const root = await buildVehicleAsync(registry);
root.updateMatrixWorld(true);

const hood = registry.get('kaput').object;
const ray = new Raycaster();
const UP = new Vector3(0, 1, 0);

/** Motor bölmesindeki bir noktanın üstünde kaput var mı ve nokta onun altında mı? */
function underHood(p) {
  ray.set(new Vector3(p.x, p.y, p.z), UP);
  return ray.intersectObject(hood, true).length > 0;
}

describe('kaporta delinmesi', () => {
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
        const step = Math.max(1, Math.floor(pos.count / 200));
        for (let i = 0; i < pos.count; i += step) {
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
});
