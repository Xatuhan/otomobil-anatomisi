import { describe, it, expect } from 'vitest';
import { Box3 } from 'three';
import * as S from '../src/core/shapes.js';
import { M, ghostOf, tintOf } from '../src/core/materials.js';

const bbox = (g) => {
  g.computeBoundingBox();
  return g.boundingBox;
};
const nonEmpty = (g) => g.getAttribute('position').count > 0;

describe('şekil kitaplığı', () => {
  it('her yardımcı boş olmayan geometri üretir', () => {
    const geos = [
      S.lathe([[0, 0], [0.1, 0], [0.1, 0.2], [0, 0.2]]),
      S.extrudeProfile([[0, 0], [0.2, 0], [0.2, 0.1], [0, 0.1]], 0.05),
      S.roundedBox(0.3, 0.2, 0.1, 0.02),
      S.tube([[0, 0, 0], [0.1, 0.1, 0], [0.2, 0, 0.1]], 0.01),
      S.disc({ outer: 0.14, inner: 0.03, thickness: 0.022, holes: { count: 5, r: 0.007, radius: 0.05 }, vents: true }),
      S.gear({ teeth: 20, module: 0.003, width: 0.02, bore: 0.01 }),
      S.coilSpring({ radius: 0.06, wire: 0.012, turns: 6, length: 0.3 }),
      S.ribbedCylinder({ r: 0.06, h: 0.12, ribs: 8 }),
      S.patch((u, v, p) => p.set(u, v, u * v), [0, 1], [0, 1], 4, 4),
    ];
    for (const g of geos) expect(nonEmpty(g)).toBe(true);
  });

  it('yay boyu verilen uzunluğa uyar', () => {
    const b = bbox(S.coilSpring({ radius: 0.06, wire: 0.012, turns: 6, length: 0.3 }));
    expect(b.max.y - b.min.y).toBeGreaterThan(0.27);
    expect(b.max.y - b.min.y).toBeLessThan(0.33);
    expect(b.max.x).toBeCloseTo(0.066, 2);
  });

  it('dişli tepe yarıçapı m(z+2)/2', () => {
    const b = bbox(S.gear({ teeth: 20, module: 0.003, width: 0.02 }));
    const ra = (0.003 * 22) / 2;
    expect(Math.max(b.max.x, b.max.y)).toBeGreaterThan(ra * 0.98);
    expect(Math.max(b.max.x, b.max.y)).toBeLessThan(ra * 1.05);
  });

  it('disk Z ekseninde kalınlığa ortalanır', () => {
    const b = bbox(S.disc({ outer: 0.14, thickness: 0.022 }));
    expect(b.min.z).toBeCloseTo(-0.011, 4);
    expect(b.max.z).toBeCloseTo(0.011, 4);
  });

  it('xf ve merge', () => {
    const a = S.xf(S.box(1, 1, 1), { p: [2, 0, 0] });
    const m = S.merge([a, S.cyl(0.5, 0.5, 1), S.roundedBox(1, 1, 1, 0.1)]);
    const b = new Box3().setFromBufferAttribute(m.getAttribute('position'));
    expect(b.max.x).toBeCloseTo(2.5, 5);
    expect(m.getAttribute('uv')).toBeTruthy();
  });
});

describe('malzemeler', () => {
  it('hayalet ve ton kopyaları önbelleklidir', () => {
    expect(ghostOf(M.celik)).toBe(ghostOf(M.celik));
    expect(ghostOf(M.celik).opacity).toBeLessThanOrEqual(0.1);
    expect(tintOf(M.celik, 'ariza')).toBe(tintOf(M.celik, 'ariza'));
    expect(tintOf(M.celik, 'ariza')).not.toBe(tintOf(M.celik, 'vurgu'));
    expect(() => tintOf(M.celik, 'mor')).toThrow();
  });
});
