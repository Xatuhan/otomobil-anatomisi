import { isVariant } from './variants.js';
import { SYSTEM_IDS } from '../data/systems.js';

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

/**
 * Parça kayıt defteri. Her parça bir Three.js nesnesi ve meta veriden oluşur.
 * PartDef = { id, system, variants, object, detach:[x,y,z], explode:[x,y,z], group?, info? }
 * info: metin kaydının kimliği; verilmezse id. Dört lastik gibi tekrar eden parçalar
 * ayrı kimlikle (lastik-on-sol …) ama tek bilgi kaydıyla (lastik) eklenir.
 */
export function createRegistry() {
  const parts = new Map();

  function add(def) {
    const { id, system, variants, object, detach, explode, group } = def;
    const info = def.info ?? id;
    if (!ID_RE.test(info)) throw new Error(`Geçersiz bilgi kimliği (${id})`);
    if (typeof id !== 'string' || !ID_RE.test(id)) throw new Error(`Geçersiz parça kimliği: ${id}`);
    if (parts.has(id)) throw new Error(`yinelenen parça kimliği: ${id}`);
    if (!SYSTEM_IDS.has(system)) throw new Error(`Bilinmeyen sistem "${system}" (${id})`);
    if (!Array.isArray(variants) || variants.length === 0 || !variants.every(isVariant)) {
      throw new Error(`Geçersiz tür listesi (${id})`);
    }
    if (!object || !object.isObject3D) throw new Error(`Nesne yok (${id})`);
    if (!isVec3(detach) || !isVec3(explode)) throw new Error(`detach/explode üç sayı olmalı (${id})`);
    if (group !== undefined && !ID_RE.test(group)) throw new Error(`Geçersiz takım kimliği (${id})`);

    object.name = id;
    object.userData.partId = id;
    object.traverse((o) => {
      if (o.isMesh) o.userData.partId = id;
    });
    const part = {
      id,
      info,
      system,
      variants: Object.freeze([...variants]),
      object,
      detach,
      explode,
      group,
      home: { position: object.position.clone(), quaternion: object.quaternion.clone() },
    };
    parts.set(id, part);
    return part;
  }

  return {
    add,
    get: (id) => parts.get(id),
    has: (id) => parts.has(id),
    all: () => [...parts.values()],
    forVariant: (v) => [...parts.values()].filter((p) => p.variants.includes(v)),
    ids: () => new Set(parts.keys()),
    /** Aynı bilgi kaydını paylaşan parçalar (ör. dört lastik → "lastik"). */
    byInfo: (info) => [...parts.values()].filter((p) => p.info === info),
    infoKeys: () => new Set([...parts.values()].map((p) => p.info)),
  };
}
