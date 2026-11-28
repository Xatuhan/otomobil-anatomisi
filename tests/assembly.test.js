import { describe, it, expect } from 'vitest';
import { Group, Mesh, BoxGeometry, Vector3 } from 'three';
import { createRegistry } from '../src/core/registry.js';
import { createAssembly } from '../src/core/assembly.js';
import { M, ghostOf, tintOf } from '../src/core/materials.js';

function setup() {
  const r = createRegistry();
  const mk = (id, system, variants, pos, group) => {
    const g = new Group();
    g.add(new Mesh(new BoxGeometry(0.1, 0.1, 0.1), M.celik));
    g.position.set(...pos);
    r.add({ id, system, variants, object: g, detach: [0, 0.5, 0], explode: [0.2, 0, 0], group });
  };
  mk('buji', 'yakit', ['benzin', 'lpg'], [1, 0.8, 0], 'motor-takimi');
  mk('krank-mili', 'motor', ['benzin', 'dizel', 'lpg'], [1, 0.4, 0], 'motor-takimi');
  mk('batarya-paketi', 'ev', ['ev'], [0, 0.2, 0]);
  const a = createAssembly(r);
  a.setVariant('benzin');
  return { r, a };
}
const settle = (a, secs = 3) => {
  for (let t = 0; t < secs; t += 1 / 60) a.update(1 / 60);
};

describe('montaj durumu', () => {
  it('double toggle returns to home', () => {
    const { r, a } = setup();
    expect(a.toggle('buji')).toBe(true);
    a.update(1 / 60);
    expect(a.toggle('buji')).toBe(false);
    settle(a);
    expect(r.get('buji').object.position.toArray().map((v) => +v.toFixed(3))).toEqual([1, 0.8, 0]);
    expect(a.update(1 / 60)).toBe(false);
  });

  it('sökülen parça detach kadar yer değiştirir', () => {
    const { r, a } = setup();
    a.toggle('buji');
    expect(a.update(1 / 60)).toBe(true);
    settle(a);
    expect(r.get('buji').object.position.y).toBeCloseTo(1.3, 3);
    expect(a.isDetached('buji')).toBe(true);
  });

  it('setExplode(1) sonrası konum = home + explode', () => {
    const { r, a } = setup();
    a.setExplode(1);
    settle(a);
    expect(r.get('krank-mili').object.position.x).toBeCloseTo(1.2, 3);
  });

  it('setVariant clears detached parts not in variant', () => {
    const { r, a } = setup();
    a.toggle('buji');
    a.setVariant('ev');
    expect(a.isDetached('buji')).toBe(false);
    expect(r.get('buji').object.visible).toBe(false);
    expect(r.get('batarya-paketi').object.visible).toBe(true);
  });

  it('toggleGroup takımdaki tüm parçaları söker ve takar', () => {
    const { a } = setup();
    a.toggleGroup('motor-takimi');
    expect(a.isDetached('buji') && a.isDetached('krank-mili')).toBe(true);
    a.toggleGroup('motor-takimi');
    expect(a.isDetached('buji') || a.isDetached('krank-mili')).toBe(false);
  });

  it('ghost ve tint malzemeyi değiştirir, temizlenince geri döner', () => {
    const { r, a } = setup();
    const mesh = r.get('buji').object.children[0];
    a.setGhost(new Set(['buji']));
    expect(mesh.material).toBe(ghostOf(M.celik));
    a.setTint(new Map([['buji', 'ariza']]));
    expect(mesh.material).toBe(tintOf(M.celik, 'ariza')); // ton hayaletin önüne geçer
    a.setTint(new Map());
    a.setGhost(new Set());
    expect(mesh.material).toBe(M.celik);
  });

  it('setInfoDetached açıkça söker ve takar (geçiş değil)', () => {
    const { a } = setup();
    a.setInfoDetached('buji', true);
    a.setInfoDetached('buji', true);
    expect(a.isInfoDetached('buji')).toBe(true);
    a.setInfoDetached('buji', false);
    expect(a.isInfoDetached('buji')).toBe(false);
  });

  it('geçici öteleme anında uygulanır, temizlenince parça yerine döner', () => {
    const { r, a } = setup();
    a.setOffset('krank-mili', new Vector3(0, 0.01, 0));
    a.update(1 / 60);
    expect(r.get('krank-mili').object.position.y).toBeCloseTo(0.41, 6);
    a.clearOffsets();
    settle(a);
    expect(r.get('krank-mili').object.position.y).toBeCloseTo(0.4, 3);
  });

  it('bilinmeyen kimlik sessizce yok sayılır', () => {
    const { a } = setup();
    expect(a.toggle('yok')).toBe(false);
  });
});
