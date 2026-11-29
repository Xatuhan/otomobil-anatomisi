/**
 * Arıza Laboratuvarı sahne etkileri: tonlama, kaportayı soluklaştırma, motor titreşimi,
 * kopan kayışın yerinden çıkması ve egzoz dumanı (sabit boyutlu parçacık havuzu).
 */
import { BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, Color, Vector3 } from 'three';
import { D } from '../models/dims.js';

const SMOKE = { mavi: new Color(0x8fa6c8), beyaz: new Color(0xeeeeea), siyah: new Color(0x26272a) };
const POOL = 160;
const BELTS = ['v-kayisi', 'triger-kayisi'];
const OUTER = new Set(['govde', 'ic']);

export function createEffects({ viewer, registry, assembly }) {
  // ── Duman havuzu ───────────────────────────────────────────────
  const pos = new Float32Array(POOL * 3);
  const col = new Float32Array(POOL * 4);
  const vel = new Float32Array(POOL * 3);
  const life = new Float32Array(POOL);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 4));
  const mat = new PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
  const smoke = new Points(geo, mat);
  smoke.frustumCulled = false;
  viewer.scene.add(smoke);
  let next = 0;
  let spawnAcc = 0;
  let alive = 0;

  const dropped = new Set();
  const engineParts = registry.all().filter((p) => p.group === 'motor-takimi');
  const crankPulley = registry.get('krank-kasnagi')?.object.getObjectByName('kasnak') ?? null;
  const beltPulleys = ['alternator', 'su-pompasi', 'klima-kompresoru']
    .map((id) => registry.get(id)?.object.getObjectByName('kasnak') ?? null)
    .filter(Boolean);
  const fanBlades = registry.get('radyator-fani')?.object.getObjectByName('fan-kanatlari') ?? null;
  const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let jitterOn = false;

  function setGhostOuter() {
    assembly.setGhost(new Set(registry.all().filter((p) => OUTER.has(p.system)).map((p) => p.id)));
  }
  setGhostOuter();

  function spawn(color) {
    const i = next;
    next = (next + 1) % POOL;
    const [x, y, z] = D.egzozUcu;
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    vel[i * 3] = -0.35 - Math.random() * 0.2;
    vel[i * 3 + 1] = 0.12 + Math.random() * 0.1;
    vel[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
    life[i] = 2.2;
    col[i * 4] = color.r;
    col[i * 4 + 1] = color.g;
    col[i * 4 + 2] = color.b;
  }

  function stepSmoke(dt, state) {
    const running = state.motorCalisiyor && state.duman && SMOKE[state.duman];
    if (running) {
      spawnAcc += dt * 40;
      while (spawnAcc >= 1) {
        spawnAcc -= 1;
        spawn(SMOKE[state.duman]);
      }
    }
    alive = 0;
    for (let i = 0; i < POOL; i++) {
      if (life[i] <= 0) {
        col[i * 4 + 3] = 0;
        continue;
      }
      alive++;
      life[i] -= dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3 + 1] += 0.05 * dt;
      col[i * 4 + 3] = Math.max(0, Math.min(0.75, life[i] / 2.2) * 0.75);
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    return running || alive > 0;
  }

  // Titreşim montaj durumunun geçici öteleme kanalından uygulanır; söküm animasyonuyla çakışmaz.
  const jit = new Vector3();
  function stepJitter(state) {
    if (reduceMotion()) return false;
    const amp = state.motorCalisiyor ? 0.0015 + (state.titresim ?? 0) * 0.006 : 0;
    if (amp === 0) {
      if (jitterOn) {
        assembly.clearOffsets();
        jitterOn = false;
        return true; // son kare: parçalar yerine otursun
      }
      return false;
    }
    jitterOn = true;
    for (const p of engineParts) assembly.setOffset(p.id, jit.set(0, (Math.random() - 0.5) * amp, 0));
    return true;
  }

  function stepSpin(dt, state) {
    if (reduceMotion()) return false;
    let spun = false;
    if (state.motorCalisiyor && (state.devir ?? 0) > 0) {
      // Görsel açısal hız: rölantide okunur hızda, yüksek devirde daha hızlı.
      const omega = Math.min(18, 2 + (state.devir / 1000) * 3.5);
      if (crankPulley) {
        crankPulley.rotation.z += omega * dt;
        spun = true;
      }
      if (state.baglar?.vKayisi) {
        for (const p of beltPulleys) p.rotation.z += omega * 1.2 * dt;
        spun = beltPulleys.length > 0 || spun;
      }
    }
    if (fanBlades && state.ic?.fanAcik && (state.saglik?.radyatorFani ?? 1) > 0) {
      fanBlades.rotation.x += 12 * dt;
      spun = true;
    }
    return spun;
  }

  return {
    tint(faultInfos, affectedInfos) {
      const map = new Map();
      for (const info of affectedInfos) for (const p of registry.byInfo(info)) map.set(p.id, 'etkilenen');
      for (const info of faultInfos) for (const p of registry.byInfo(info)) map.set(p.id, 'ariza');
      assembly.setTint(map);
      viewer.requestRender();
    },
    onEvent(e) {
      if (!['hasar', 'durma', 'lamba', 'calismaz'].includes(e.kind)) return;
      for (const info of e.parts ?? []) {
        // Kullanıcı kayışı zaten sökmüşse dokunma; yalnızca bizim söktüğümüzü geri takarız.
        if (BELTS.includes(info) && !dropped.has(info) && !assembly.isInfoDetached(info)) {
          dropped.add(info);
          assembly.setInfoDetached(info, true);
        }
      }
    },
    update(dt, state, playing = true) {
      if (!playing) return false;
      const a = stepSmoke(dt, state);
      const b = stepJitter(state);
      const c = stepSpin(dt, state);
      return a || b || c;
    },
    reset() {
      for (const info of dropped) assembly.setInfoDetached(info, false);
      dropped.clear();
      life.fill(0);
      assembly.clearOffsets();
      jitterOn = false;
      if (crankPulley) crankPulley.rotation.z = 0;
      for (const p of beltPulleys) p.rotation.z = 0;
      if (fanBlades) fanBlades.rotation.x = 0;
      viewer.requestRender();
    },
    dispose() {
      this.reset();
      viewer.scene.remove(smoke);
      geo.dispose();
      mat.dispose();
      assembly.setTint(new Map());
      assembly.setGhost(new Set());
      viewer.requestRender();
    },
  };
}
