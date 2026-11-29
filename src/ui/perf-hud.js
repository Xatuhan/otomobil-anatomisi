import { el } from './dom.js';

/**
 * Performans göstergesi (`?perf`): GPU adı, fps, kare süresi, piksel oranı, tuval boyutu,
 * çizim çağrısı. Kullanıcı cihazındaki takılmaları teşhis etmek için; hiçbir veri gönderilmez.
 */
export function mountPerfHud(viewer, container) {
  const r = viewer.renderer;
  const gl = r.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const software = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
  const box = el('pre', { class: 'perf-hud', 'aria-hidden': 'true' });
  container.append(box);

  let frames = 0;
  let sum = 0;
  let worst = 0;
  let last = 0;
  let shown = 0;
  return viewer.addAnimator(() => {
    const t = performance.now();
    if (last) {
      const dt = t - last;
      if (dt < 500) {
        frames++;
        sum += dt;
        worst = Math.max(worst, dt);
      }
    }
    last = t;
    if (t - shown > 500 && frames) {
      shown = t;
      const avg = sum / frames;
      box.textContent = [
        `GPU   ${gpu}${software ? '  ← YAZILIM ÇİZİMİ: tarayıcıda donanım hızlandırması kapalı' : ''}`,
        `fps   ${(1000 / avg).toFixed(0)}   kare ${avg.toFixed(1)} ms   en kötü ${worst.toFixed(1)} ms`,
        `DPR   ${r.getPixelRatio()}   tuval ${r.domElement.width}×${r.domElement.height}`,
        `çizim ${r.info.render.calls}   üçgen ${(r.info.render.triangles / 1000).toFixed(0)} bin`,
      ].join('\n');
      frames = 0;
      sum = 0;
      worst = 0;
    }
    return false;
  });
}
