/**
 * Modelleyicilere verilen bağlam. Her modelleyici `build(ctx)` içinde yalnızca bunu kullanır.
 *
 *   ctx.mesh(geometry, material, { p:[x,y,z], r:[x,y,z], s }) → Mesh (parçanın yerel uzayında)
 *   ctx.part({ id, system, variants, at:[x,y,z], rot?:[x,y,z], meshes:[Mesh], detach, explode, group?, info? })
 *     info: tekrar eden parçalarda ortak metin kimliği (lastik-on-sol, lastik-arka-sag → "lastik").
 *     at: parçanın araç uzayındaki konumu (grup kökü). meshes bu köke göre yerleştirilir.
 *     detach: söküldüğünde gideceği öteleme (m). explode: patlatılmış görünümde öteleme (m).
 *   ctx.M  paylaşılan malzemeler   ctx.S  şekil kitaplığı   ctx.D  araç ölçüleri
 *   ctx.V  tür sabitleri (ALL, ICE, PETROL)
 */
import { Mesh, Group } from 'three';
import { M } from '../core/materials.js';
import * as S from '../core/shapes.js';
import { D } from './dims.js';
import { ALL, ICE, PETROL, VARIANTS } from '../core/variants.js';

export function createContext(registry, parent) {
  function mesh(geometry, material, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) {
    if (!material) throw new Error('mesh: malzeme yok');
    const m = new Mesh(geometry, material);
    m.position.set(...p);
    m.rotation.set(...r);
    if (Array.isArray(s)) m.scale.set(...s);
    else m.scale.setScalar(s);
    m.matrixAutoUpdate = true;
    m.castShadow = !material.transparent || Boolean(material.userData.castShadow);
    m.receiveShadow = !material.transparent;
    return m;
  }

  function part({ id, system, variants, at = [0, 0, 0], rot = [0, 0, 0], meshes, detach, explode, group, info }) {
    const g = new Group();
    g.position.set(...at);
    g.rotation.set(...rot);
    for (const m of meshes) g.add(m);
    const p = registry.add({ id, system, variants, object: g, detach, explode, group, info });
    parent.add(g);
    return p;
  }

  return { mesh, part, M, S, D, V: { ALL, ICE, PETROL, VARIANTS } };
}
