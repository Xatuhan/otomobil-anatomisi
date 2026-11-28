/**
 * Tekerlekler: lastik, alaşım jant, bijon somunları, teker göbeği ve rulmanı.
 * Referans modelleyici: diğer modelleyiciler bu dosyanın üslubunu izler —
 * aynı malzemeli alt şekiller `S.merge` ile tek mesh'e birleştirilir, tekrar eden parçalar
 * köşe başına ayrı kimlikle ama ortak `info` ile eklenir, ölçüler gerçek değerlerden türetilir.
 */
const TAU = Math.PI * 2;

/** 205/55 R16 lastik kesiti: sırt, omuz, yanak; sırtta 3 boyuna diş kanalı. */
function tireProfile(D) {
  const R = D.tekerYaricap;
  const rb = D.jantYaricap + 0.006; // topuk
  const hw = D.lastikGenislik / 2;
  const g = 0.006; // kanal derinliği
  return [
    [rb, -hw * 0.86],
    [rb + 0.03, -hw * 0.98],
    [R - 0.05, -hw * 1.02], // yanak şişkinliği
    [R - 0.018, -hw * 0.97],
    [R - 0.004, -hw * 0.86], // omuz
    [R, -hw * 0.74],
    [R, -0.052],
    [R - g, -0.048],
    [R - g, -0.036],
    [R, -0.032],
    [R, -0.006],
    [R - g, -0.004],
    [R - g, 0.008],
    [R, 0.012],
    [R, 0.032],
    [R - g, 0.036],
    [R - g, 0.048],
    [R, 0.052],
    [R, hw * 0.74],
    [R - 0.004, hw * 0.86],
    [R - 0.018, hw * 0.97],
    [R - 0.05, hw * 1.02],
    [rb + 0.03, hw * 0.98],
    [rb, hw * 0.86],
  ];
}

/** 5 kollu jant yüzü: dış halka + kollar + göbek; kollar arasında pencereler. */
function rimFace(S, D) {
  const ro = D.jantYaricap - 0.004;
  const outline = [];
  for (let i = 0; i < 64; i++) outline.push([Math.cos((i / 64) * TAU) * ro, Math.sin((i / 64) * TAU) * ro]);
  const holes = [];
  const spokes = 5;
  const rIn = 0.075;
  const rOut = ro - 0.022;
  const halfSpoke = 0.11; // radyan, kol yarı genişliği (içte)
  for (let k = 0; k < spokes; k++) {
    const a0 = (k / spokes) * TAU + halfSpoke;
    const a1 = ((k + 1) / spokes) * TAU - halfSpoke;
    const pts = [];
    const n = 10;
    // pencere: içte dar, dışta geniş (kollar dışa doğru incelir)
    for (let i = 0; i <= n; i++) {
      const a = a0 + 0.05 + ((a1 - a0 - 0.1) * i) / n;
      pts.push([Math.cos(a) * rOut, Math.sin(a) * rOut]);
    }
    for (let i = n; i >= 0; i--) {
      const a = a0 + 0.12 + ((a1 - a0 - 0.24) * i) / n;
      pts.push([Math.cos(a) * rIn, Math.sin(a) * rIn]);
    }
    holes.push(pts.reverse());
  }
  // göbek deliği ve 5 bijon deliği
  const circ = (r, cx, cy, n = 16) => {
    const a = [];
    for (let i = 0; i < n; i++) a.push([cx + Math.cos((-i / n) * TAU) * r, cy + Math.sin((-i / n) * TAU) * r]);
    return a;
  };
  holes.push(circ(0.03, 0, 0, 20));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + TAU / 10;
    holes.push(circ(0.008, Math.cos(a) * 0.054, Math.sin(a) * 0.054, 10));
  }
  return S.extrudeProfile(outline, 0.022, { bevel: 0.003, holes, curveSegments: 6 });
}

function rimBarrel(S, D) {
  const r = D.jantYaricap;
  const w = 0.165 / 2; // 6.5J jant genişliği
  return S.lathe(
    [
      [r + 0.012, -w], // iç flanş
      [r + 0.012, -w + 0.008],
      [r - 0.002, -w + 0.012],
      [r - 0.004, -w + 0.03],
      [r - 0.028, -w + 0.05], // drop center
      [r - 0.028, w - 0.06],
      [r - 0.004, w - 0.03],
      [r - 0.002, w - 0.012],
      [r + 0.012, w - 0.008],
      [r + 0.012, w], // dış flanş
      [r - 0.004, w + 0.002],
    ],
    64,
  );
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;

  const tireGeo = S.xf(S.lathe(tireProfile(D), 72), { r: [Math.PI / 2, 0, 0] });
  const barrelGeo = S.xf(rimBarrel(S, D), { r: [Math.PI / 2, 0, 0] });
  const faceGeo = S.xf(rimFace(S, D), { p: [0, 0, 0.045] });
  const rimGeo = S.merge([barrelGeo, faceGeo]);

  // bijon somunları: altıgen gövde + konik oturma yüzeyi, eksen Z
  const lug = (a) =>
    S.merge([
      S.xf(S.cyl(0.0095, 0.0095, 0.018, 6), { r: [Math.PI / 2, 0, 0], p: [Math.cos(a) * 0.054, Math.sin(a) * 0.054, 0.062] }),
      S.xf(S.cyl(0.006, 0.0095, 0.006, 12), { r: [Math.PI / 2, 0, 0], p: [Math.cos(a) * 0.054, Math.sin(a) * 0.054, 0.05] }),
    ]);
  const lugGeo = S.merge([0, 1, 2, 3, 4].map((k) => lug((k / 5) * TAU + TAU / 10)));
  const capGeo = S.xf(S.lathe([[0, 0.012], [0.028, 0.008], [0.031, 0], [0.031, -0.006], [0, -0.006]], 32), {
    r: [Math.PI / 2, 0, 0],
    p: [0, 0, 0.058],
  });

  // teker göbeği: flanş + rulman yuvası + saplamalar (eksen Z, dışa bakan yüz +Z)
  const hubGeo = S.merge([
    S.disc({ outer: 0.072, inner: 0.016, thickness: 0.012, holes: { count: 5, r: 0.0065, radius: 0.054 } }),
    S.xf(S.cyl(0.042, 0.046, 0.055, 32), { r: [Math.PI / 2, 0, 0], p: [0, 0, -0.034] }),
    S.xf(S.cyl(0.03, 0.03, 0.02, 24), { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.012] }),
  ]);
  const bearingGeo = S.xf(S.lathe([[0.026, -0.022], [0.04, -0.022], [0.04, 0.022], [0.026, 0.022]], 32), {
    r: [Math.PI / 2, 0, 0],
    p: [0, 0, -0.034],
  });

  const corners = [
    ['on-sol', D.onAksX, D.onIz / 2, 1],
    ['on-sag', D.onAksX, -D.onIz / 2, -1],
    ['arka-sol', D.arkaAksX, D.arkaIz / 2, 1],
    ['arka-sag', D.arkaAksX, -D.arkaIz / 2, -1],
  ];

  for (const [name, x, z, side] of corners) {
    // Sağ taraftakiler Y ekseni etrafında 180° çevrilir: dış yüz her zaman araç dışına bakar.
    const rot = side > 0 ? [0, 0, 0] : [0, Math.PI, 0];
    const at = [x, D.tekerYaricap, z];
    part({
      id: `lastik-${name}`,
      info: 'lastik',
      system: 'tekerlek',
      variants: V.ALL,
      at,
      rot,
      meshes: [mesh(tireGeo, M.kaucuk)],
      detach: [0, 0, side * 0.75],
      explode: [x > 0 ? 0.35 : -0.35, 0, side * 0.9],
    });
    part({
      id: `jant-${name}`,
      info: 'jant',
      system: 'tekerlek',
      variants: V.ALL,
      at,
      rot,
      meshes: [mesh(rimGeo, M.aluminyum), mesh(capGeo, M.plastik)],
      detach: [0, 0, side * 0.55],
      explode: [x > 0 ? 0.35 : -0.35, 0, side * 0.72],
    });
    part({
      id: `bijon-${name}`,
      info: 'bijon-somunlari',
      system: 'tekerlek',
      variants: V.ALL,
      at,
      rot,
      meshes: [mesh(lugGeo, M.krom)],
      detach: [0, 0, side * 0.95],
      explode: [x > 0 ? 0.35 : -0.35, 0, side * 1.1],
    });
    const hubZ = z - side * 0.06; // göbek jant yüzünün içinde
    part({
      id: `teker-gobegi-${name}`,
      info: 'teker-gobegi',
      system: 'tekerlek',
      variants: V.ALL,
      at: [x, D.tekerYaricap, hubZ],
      rot,
      meshes: [mesh(hubGeo, M.dokum), mesh(bearingGeo, M.celik)],
      detach: [0, 0, side * 0.4],
      explode: [x > 0 ? 0.35 : -0.35, 0, side * 0.45],
    });
  }
}
