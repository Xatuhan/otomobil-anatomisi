/**
 * Dış kabuk: panel kesicinin ve ortak yüzeyin, gözle fark edilmesi zor hatalarını yakalar
 * (ters normal, delik kenarında açık ağ, kabuktan taşan iç parça).
 */
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { panel } from '../../src/core/shapes.js';
import { LEN, beltY, deckY, hoodY, lAtX, outward, roof, shell } from '../../src/models/body-surface.js';
import { createRegistry } from '../../src/core/registry.js';
import { buildVehicleAsync } from '../../src/models/index.js';
import { rayGrid } from '../helpers/ray-grid.js';

const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Konuma göre birleştirilmiş ağda yalnızca bir üçgene ait kenar sayısı (0 = kapalı katı). */
function openEdges(g) {
  const pos = g.getAttribute('position');
  const idx = g.getIndex();
  const id = new Map();
  const key = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e6)).join(',');
  const v = (i) => {
    const k = key(i);
    if (!id.has(k)) id.set(k, id.size);
    return id.get(k);
  };
  const edges = new Map();
  const n = idx ? idx.count : pos.count;
  for (let t = 0; t < n; t += 3) {
    const f = [0, 1, 2].map((k) => v(idx ? idx.getX(t + k) : t + k));
    for (let k = 0; k < 3; k++) {
      const e = [f[k], f[(k + 1) % 3]].sort((a, b) => a - b).join('-');
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((c) => c % 2 === 1).length;
}

describe('panel kesici', () => {
  const flat = (u, w, out) => out.set(u, 0, w);
  const up = () => new Vector3(0, 1, 0);

  it('delikli kalın panel kapalı bir katıdır ve üst yüzü dışa bakar', () => {
    const g = panel({
      surf: flat, us: span(0, 1, 6), vs: span(0, 1, 6), thickness: 0.02, outward: up,
      mask: (u, v) => Math.abs(u - 0.5) > 0.2 || Math.abs(v - 0.5) > 0.2,
    });
    expect(openEdges(g)).toBe(0);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > -1e-6 && nor.getY(i) !== 0) expect(nor.getY(i)).toBeGreaterThan(0.5);
  });

  it('yüzey yönü ters verilse de normal dışa döner', () => {
    const g = panel({ surf: (u, w, o) => o.set(-u, 0, w), us: [0, 1], vs: [0, 1], thickness: 0, outward: up });
    expect(g.getAttribute('normal').getY(0)).toBeCloseTo(1, 5);
  });
});

describe('ortak dış yüzey', () => {
  it('sol ve sağ yarı birebir eştir', () => {
    const a = new Vector3();
    const b = new Vector3();
    for (const l of span(0.1, LEN - 0.1, 25)) {
      shell(l, 0.6, a);
      shell(-l, 0.6, b);
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z + b.z)).toBeLessThan(1e-9);
    }
  });

  it('komşu yüzeyler sınırda buluşur: tavan simetrik, kaput ve bagaj bel çizgisine yakın', () => {
    const p = new Vector3();
    for (const x of [1.0, 1.4, 1.8]) expect(Math.abs(hoodY(x, 0.75) - beltY(x))).toBeLessThan(0.03);
    for (const x of [-1.7, -2.1]) expect(Math.abs(deckY(x, 0.7) - beltY(x))).toBeLessThan(0.03);
    expect(roof(-0.3, 0.5, p).z).toBeCloseTo(-roof(-0.3, -0.5, new Vector3()).z, 9);
    for (const x of [1.5, 0, -1.5]) expect(shell(lAtX(x), 0.6, p).x).toBeCloseTo(x, 1);
    expect(outward(new Vector3(0, 0.6, 0.9)).z).toBeGreaterThan(0);
  });
});

describe('iç parçalar kabuğun içinde', async () => {
  const registry = createRegistry();
  const root = await buildVehicleAsync(registry);
  root.updateMatrixWorld(true);

  it('iç mekân ve çelik iskelet tavanı, camları delmez', () => {
    const lid = rayGrid(['tavan', 'on-cam', 'arka-cam', 'govde-iskeleti'].map((id) => registry.get(id).object), 'y');
    const bad = new Set();
    const v = new Vector3();
    for (const p of registry.all()) {
      if (p.system !== 'ic') continue;
      p.object.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          if (v.y < 1 || v.x > 0.85 || v.x < -1.5 || Math.abs(v.z) > 0.62) continue;
          // ±8 mm: ışın tavan ile cam arasındaki 4 mm'lik derzden geçerse parça taşmış sayılmaz
          const covered = [0, -0.008, 0.008].some((dx) => lid({ x: v.x + dx, y: v.y, z: v.z }));
          if (!covered) bad.add(`${p.id} (${v.toArray().map((q) => q.toFixed(2)).join(', ')})`);
        }
      });
    }
    expect([...bad].slice(0, 12)).toEqual([]);
  });
});
