import { Vector3 } from 'three';
import { ghostOf, tintOf, EDGE, EDGE_GHOST, edgeState } from './materials.js';

const EPS = 0.001;
const RATE = 9; // üstel yaklaşma hızı (1/s)

/**
 * Montaj durumu: tür görünürlüğü, söküm, patlatma, hayalet ve ton.
 * Konum her karede hedefe üstel olarak yaklaşır; art arda tıklamalar yalnızca hedefi değiştirir,
 * bu yüzden animasyon ortasındaki tıklama tutarlı bir son duruma varır.
 */
export function createAssembly(registry) {
  const detached = new Set();
  let explodeT = 0;
  let variant = null;
  let ghost = new Set();
  let tint = new Map();
  let hidden = new Set();
  const offsets = new Map(); // geçici öteleme (ör. titreşim): hedefe eklenir, yumuşatılmaz
  const target = new Vector3();

  function active(p) {
    return variant !== null && p.variants.includes(variant);
  }

  function targetOf(p, out) {
    out.copy(p.home.position);
    out.x += p.explode[0] * explodeT;
    out.y += p.explode[1] * explodeT;
    out.z += p.explode[2] * explodeT;
    if (detached.has(p.id)) {
      out.x += p.detach[0];
      out.y += p.detach[1];
      out.z += p.detach[2];
    }
    const o = offsets.get(p.id);
    if (o) out.add(o);
    return out;
  }

  function applyMaterials(p) {
    const kind = tint.get(p.id);
    const ghosted = !kind && ghost.has(p.id);
    p.object.traverse((o) => {
      if (o.userData.edge) {
        o.material = ghosted ? EDGE_GHOST : EDGE;
        o.visible = ghosted || edgeState.on;
        return;
      }
      if (!o.isMesh) return;
      const base = (o.userData.baseMaterial ??= o.material);
      o.material = kind ? tintOf(base, kind) : ghosted ? ghostOf(base) : base;
      o.userData.ghosted = ghosted; // seçim ışını hayalet parçalardan geçer
    });
  }

  function toggleMembers(list) {
    const members = list.filter(active);
    const anyAttached = members.some((p) => !detached.has(p.id));
    for (const p of members) {
      if (anyAttached) detached.add(p.id);
      else detached.delete(p.id);
    }
    return anyAttached;
  }

  function refreshVisibility() {
    for (const p of registry.all()) {
      const on = active(p);
      p.object.visible = on && !hidden.has(p.system);
      if (!on) detached.delete(p.id);
    }
  }

  return {
    setVariant(v) {
      variant = v;
      refreshVisibility();
    },
    /** Katman (sistem) gizleme. */
    setHiddenSystems(set) {
      hidden = new Set(set);
      refreshVisibility();
    },
    getVariant: () => variant,
    setExplode(t) {
      explodeT = Math.min(1, Math.max(0, Number(t) || 0));
    },
    getExplode: () => explodeT,
    /** Parçayı söker/takar; yeni durumu (sökülü mü) döndürür. */
    toggle(id) {
      const p = registry.get(id);
      if (!p || !active(p)) return false;
      if (detached.has(id)) detached.delete(id);
      else detached.add(id);
      return detached.has(id);
    },
    /** Aynı bilgi kaydını paylaşan tüm parçaları birlikte söker/takar. */
    toggleInfo(info) {
      return toggleMembers(registry.byInfo(info));
    },
    toggleGroup(group) {
      return toggleMembers(registry.all().filter((p) => p.group === group));
    },
    /** Bilgi kaydındaki parçaları açıkça söker (true) ya da takar (false). */
    setInfoDetached(info, on) {
      for (const p of registry.byInfo(info).filter(active)) {
        if (on) detached.add(p.id);
        else detached.delete(p.id);
      }
    },
    /** Geçici öteleme; null kaldırır. Titreşim gibi her karede değişen etkiler için. */
    setOffset(id, vec) {
      if (vec) offsets.set(id, vec.clone());
      else offsets.delete(id);
    },
    clearOffsets() {
      offsets.clear();
    },
    isInfoDetached(info) {
      const m = registry.byInfo(info).filter(active);
      return m.length > 0 && m.every((p) => detached.has(p.id));
    },
    isDetached: (id) => detached.has(id),
    detachedCount: () => detached.size,
    resetAll() {
      detached.clear();
      explodeT = 0;
    },
    setGhost(ids) {
      const prev = ghost;
      ghost = new Set(ids);
      for (const id of new Set([...prev, ...ghost])) {
        const p = registry.get(id);
        if (p) applyMaterials(p);
      }
    },
    setTint(map) {
      const prev = tint;
      tint = new Map(map);
      for (const id of new Set([...prev.keys(), ...tint.keys()])) {
        const p = registry.get(id);
        if (p) applyMaterials(p);
      }
    },
    /** Bir kare ilerletir; hâlâ hareket eden parça varsa true döner. */
    update(dt) {
      const k = 1 - Math.exp(-RATE * Math.min(dt, 0.1));
      let moving = false;
      for (const p of registry.all()) {
        if (!p.object.visible) continue;
        targetOf(p, target);
        const pos = p.object.position;
        if (pos.distanceToSquared(target) < EPS * EPS) {
          if (!pos.equals(target)) pos.copy(target);
          continue;
        }
        if (offsets.has(p.id)) {
          pos.copy(target); // titreşim yumuşatılmadan uygulanır
          continue;
        }
        pos.lerp(target, k);
        if (pos.distanceToSquared(target) < EPS * EPS) pos.copy(target);
        else moving = true;
      }
      return moving;
    },
  };
}
