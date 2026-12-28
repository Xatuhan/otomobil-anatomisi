/**
 * Fotoğraf stüdyosu ortamı: yansımaların kaynağı. Tavanda uzun yumuşak ışık kutusu, yanlarda dikey
 * şeritler, altta koyu zemin; kaporta hatları bu geçişlerle okunur. Bir kez PMREM'e pişirilir,
 * çizim sırasında ek maliyeti yoktur.
 */
import { BackSide, BoxGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, Scene, SphereGeometry } from 'three';

export function createStudio() {
  const scene = new Scene();
  const owned = [];
  const dome = new SphereGeometry(20, 32, 24);
  const pos = dome.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  // yükseklik → parlaklık: koyu zemin, ufukta keskin geçiş, yukarı doğru koyulaşan duvar
  const ramp = [[-1, 0.16], [-0.12, 0.24], [-0.015, 0.34], [0.03, 1.05], [0.22, 0.8], [0.55, 0.42], [1, 0.32]];
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 20;
    let k = 0;
    while (k < ramp.length - 2 && h > ramp[k + 1][0]) k++;
    const t = Math.min(1, Math.max(0, (h - ramp[k][0]) / (ramp[k + 1][0] - ramp[k][0])));
    const v = ramp[k][1] + (ramp[k + 1][1] - ramp[k][1]) * t;
    c.setRGB(v, v * (h < 0 ? 0.97 : 1), v * (h < 0 ? 0.92 : 1.03));
    c.toArray(col, i * 3);
  }
  dome.setAttribute('color', new Float32BufferAttribute(col, 3));
  const wall = new MeshBasicMaterial({ vertexColors: true, side: BackSide });
  scene.add(new Mesh(dome, wall));
  owned.push(dome, wall);

  const panel = (w, h, d, p, power, tint = 0xffffff) => {
    const g = new BoxGeometry(w, h, d);
    const m = new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power) });
    const o = new Mesh(g, m);
    o.position.set(...p);
    scene.add(o);
    owned.push(g, m);
  };
  panel(15, 0.1, 3.6, [0, 11, 0.5], 9); // tavan ışık kutusu
  panel(11, 0.1, 0.8, [0, 9, 6.5], 5, 0xfff4e6);
  panel(11, 0.1, 0.8, [0, 9, -6.5], 5, 0xe8f1ff);
  panel(0.1, 5, 1.2, [13, 5, 6], 5); // ön ve arka yan şeritler
  panel(0.1, 5, 1.2, [13, 5, -6], 3.5);
  panel(0.1, 4, 5, [-14, 5, 0], 3, 0xe8f1ff);

  return {
    scene,
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
