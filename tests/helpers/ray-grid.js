/**
 * Eksene paralel ışınlar için hızlı çarpışma dizini. Raycaster ile aynı sonucu verir (tek yüzlü
 * malzemede arka yüz sayılmaz) ama üçgenleri ışına dik düzlemde 2 cm'lik gözlere ayırdığı için
 * her köşe örneklenmeden denetlenebilir.
 */
import { FrontSide, Vector3 } from 'three';

const CELL = 0.02;

/** axis: 'y' (yukarı) ya da 'x'; sign: ışının yönü. */
export function rayGrid(objects, axis, sign = 1) {
  const [U, V] = axis === 'y' ? ['x', 'z'] : ['y', 'z'];
  const cells = new Map();
  const key = (i, j) => i * 100003 + j;
  const p = [new Vector3(), new Vector3(), new Vector3()];
  const e1 = new Vector3();
  const e2 = new Vector3();
  for (const obj of objects) {
    obj.updateWorldMatrix(true, true);
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.getAttribute('position');
      const index = o.geometry.getIndex();
      const n = index ? index.count : pos.count;
      for (let t = 0; t < n; t += 3) {
        for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(pos, index ? index.getX(t + k) : t + k).applyMatrix4(o.matrixWorld);
        const facing = e1.subVectors(p[1], p[0]).cross(e2.subVectors(p[2], p[0]))[axis] * sign;
        if (facing === 0 || (facing > 0 && o.material.side === FrontSide)) continue;
        const tri = p.map((q) => [q[U], q[V], q[axis] * sign]);
        const us = tri.map((q) => q[0]);
        const vs = tri.map((q) => q[1]);
        for (let i = Math.floor(Math.min(...us) / CELL); i <= Math.floor(Math.max(...us) / CELL); i++) {
          for (let j = Math.floor(Math.min(...vs) / CELL); j <= Math.floor(Math.max(...vs) / CELL); j++) {
            const id = key(i, j);
            if (!cells.has(id)) cells.set(id, []);
            cells.get(id).push(tri);
          }
        }
      }
    });
  }
  /** q noktasından çıkan ışın far uzaklığı içinde bir yüzeye çarpıyor mu? */
  return (q, far = Infinity) => {
    const [u, v, h] = [q[U], q[V], q[axis] * sign];
    for (const [a, b, c] of cells.get(key(Math.floor(u / CELL), Math.floor(v / CELL))) ?? []) {
      const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      const wa = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / det;
      const wb = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / det;
      const wc = 1 - wa - wb;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const d = wa * a[2] + wb * b[2] + wc * c[2] - h;
      if (d >= 0 && d <= far) return true;
    }
    return false;
  };
}
