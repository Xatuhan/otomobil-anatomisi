// Geliştirme sunucusunda tarayıcı konsolunda çalıştırılan performans ölçümü.
// Her tür için: mesh/çizgi sayısı, çizim çağrısı, üçgen ve GPU ile eşzamanlanmış kare süresi.
// Kullanım: konsola yapıştır; sonuç bir nesne olarak döner.
(async () => {
  const { viewer, state } = window.__otomobil;
  const r = viewer.renderer;
  const gl = r.getContext();
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  const out = { gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL), dpr: r.getPixelRatio(), boyut: [r.domElement.width, r.domElement.height] };
  for (const v of ['benzin', 'dizel', 'lpg', 'ev']) {
    location.hash = `#/arac/${v}`;
    await wait(1500);
    let mesh = 0;
    let line = 0;
    viewer.scene.traverseVisible((o) => {
      if (o.isMesh) mesh++;
      else if (o.isLineSegments) line++;
    });
    r.render(viewer.scene, viewer.camera);
    const calls = r.info.render.calls;
    const tris = r.info.render.triangles;
    const N = 30;
    gl.finish();
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      viewer.camera.position.applyAxisAngle({ x: 0, y: 1, z: 0, isVector3: true }, 0.01);
      viewer.camera.lookAt(viewer.controls.target);
      r.render(viewer.scene, viewer.camera);
    }
    gl.finish();
    out[v] = { mesh, line, calls, tris, msKare: +((performance.now() - t0) / N).toFixed(2) };
  }
  location.hash = `#/arac/${state.variant}`;
  return out;
})();
