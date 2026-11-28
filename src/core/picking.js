import { Raycaster, Vector2 } from 'three';

const CLICK_TOLERANCE = 5; // px

function isShown(o) {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}

/**
 * Tıklama ve üzerine gelme ile parça seçimi.
 * Tıklama: pointerdown/up arasında < 5 px hareket (sürükleme döndürmedir, seçim değil).
 * Hover: yalnızca fare için, kare başına en fazla bir ışın.
 * Hayalet (soluk) parçalar ışını geçirir, böylece arkalarındaki parça seçilebilir.
 */
export function createPicker(viewer, registry) {
  const canvas = viewer.renderer.domElement;
  const ray = new Raycaster();
  const ndc = new Vector2();
  let down = null;
  let hoverPending = null;
  let hoverRaf = 0;
  let pickCb = () => {};
  let hoverCb = () => {};
  let lastHover = null;

  function pickAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, viewer.camera);
    const roots = [];
    for (const p of registry.all()) if (p.object.visible) roots.push(p.object);
    const hits = ray.intersectObjects(roots, true);
    for (const h of hits) {
      const o = h.object;
      if (!o.isMesh || !o.userData.partId) continue;
      if (o.material?.name?.endsWith(':hayalet')) continue;
      if (!isShown(o)) continue;
      return o.userData.partId;
    }
    return null;
  }

  const onDown = (e) => {
    if (e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e) => {
    if (!down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved < CLICK_TOLERANCE) pickCb(pickAt(e.clientX, e.clientY), e);
  };
  const onMove = (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    hoverPending = { x: e.clientX, y: e.clientY };
    if (!hoverRaf) {
      hoverRaf = requestAnimationFrame(() => {
        hoverRaf = 0;
        const id = pickAt(hoverPending.x, hoverPending.y);
        if (id !== lastHover) {
          lastHover = id;
          hoverCb(id, hoverPending);
        } else if (id) hoverCb(id, hoverPending);
      });
    }
  };
  const onLeave = () => {
    lastHover = null;
    hoverCb(null, null);
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);

  return {
    onPick: (cb) => (pickCb = cb),
    onHover: (cb) => (hoverCb = cb),
    pickAt,
    dispose() {
      cancelAnimationFrame(hoverRaf);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
    },
  };
}
