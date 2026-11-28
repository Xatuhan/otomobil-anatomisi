import { describe, it, expect } from 'vitest';
import { Group, Mesh, BoxGeometry, MeshBasicMaterial } from 'three';
import { createRegistry } from '../src/core/registry.js';

function obj() {
  const g = new Group();
  g.add(new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshBasicMaterial()));
  g.position.set(1, 0.5, 0);
  return g;
}
const def = (over = {}) => ({
  id: 'buji', system: 'yakit', variants: ['benzin', 'lpg'], object: obj(),
  detach: [0, 0.3, 0], explode: [0, 0.2, 0], ...over,
});

describe('kayıt defteri', () => {
  it('parçayı ekler ve mesh userData.partId yazar', () => {
    const r = createRegistry();
    r.add(def());
    const p = r.get('buji');
    expect(p.system).toBe('yakit');
    let tagged = 0;
    p.object.traverse((o) => { if (o.isMesh && o.userData.partId === 'buji') tagged++; });
    expect(tagged).toBe(1);
    expect(p.home.position.toArray()).toEqual([1, 0.5, 0]);
  });
  it('yinelenen kimliği reddeder', () => {
    const r = createRegistry();
    r.add(def());
    expect(() => r.add(def())).toThrow(/yinelenen/);
  });
  it('bilinmeyen sistemi, geçersiz türü ve biçimsiz kimliği reddeder', () => {
    const r = createRegistry();
    expect(() => r.add(def({ system: 'uzay' }))).toThrow(/sistem/);
    expect(() => r.add(def({ id: 'a', variants: ['hidrojen'] }))).toThrow(/tür/);
    expect(() => r.add(def({ id: 'Buji Ucu' }))).toThrow(/kimli/);
    expect(() => r.add(def({ id: 'b', variants: [] }))).toThrow(/tür/);
  });
  it('forVariant yalnızca o türdeki parçaları döndürür', () => {
    const r = createRegistry();
    r.add(def());
    r.add(def({ id: 'batarya-paketi', system: 'ev', variants: ['ev'] }));
    expect(r.forVariant('ev').map((p) => p.id)).toEqual(['batarya-paketi']);
    expect(r.forVariant('lpg').map((p) => p.id)).toEqual(['buji']);
    expect(r.ids().has('buji')).toBe(true);
  });
});
