/**
 * Elektrik: 12 V akü, sigorta/röle kutusu, motor kontrol ünitesi, kablo demeti, korna.
 * Akü sol arka köşede (yangın duvarının yanında), sigorta kutusu akünün önünde; ECU yangın duvarının
 * sağ yarısına cıvatalı; demet bu üçünü ve ön donanımı birbirine bağlar.
 */
const TAU = Math.PI * 2;
const PI2 = Math.PI / 2;

// Yerel bağlantı noktaları (dims.js'te yok).
const ECU_YERI = [1.05, 0.8, -0.3]; // yangın duvarının sağ yarısı, ön yüze cıvatalı
const KORNA_YERI = [1.92, 0.36, 0.44]; // sol ön, radyatör davlumbazının yanında

export function build(ctx) {
  const { S, M, D, V, mesh, part, THREE } = ctx;
  const rel = (pts, c) => pts.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
  const hex = (r, h, p, rot = [0, 0, 0]) => S.xf(S.cyl(r, r, h, 6), { p, r: rot });

  // ---------------------------------------------------------------- akü
  {
    const at = D.akuYeri;
    const W = 0.2; // x
    const H = 0.175; // y
    const B = 0.15; // z
    const top = H / 2;
    const caseG = S.merge([
      S.roundedBox(W, H, B, 0.006, 2),
      S.xf(S.box(W + 0.014, 0.012, B + 0.012), { p: [0, -top + 0.0064, 0] }), // alt pabuç
      S.xf(S.box(W - 0.02, 0.006, B - 0.02), { p: [0, top + 0.0025, 0] }), // üst kabartma
      ...[-1, 1].map((s) => S.xf(S.box(0.03, 0.012, 0.03), { p: [s * 0.04, top + 0.008, -0.03] })), // gaz tahliye kapakları
    ]);
    const steel = [
      S.xf(S.box(W + 0.03, 0.004, B + 0.03), { p: [0, -top - 0.0035, 0] }), // taşıyıcı tabla
      ...[-1, 1].map((s) => S.xf(S.box(0.012, 0.006, B + 0.05), { p: [s * (W / 2 + 0.006), -top + 0.008, 0] })), // pabuç tutucu
      ...[-1, 1].map((s) => S.xf(S.cyl(0.0035, 0.0035, H + 0.035, 8), { p: [s * (W / 2 + 0.014), 0.0, B / 2 + 0.014] })), // gergi çubuğu
      S.xf(S.box(W + 0.04, 0.008, 0.012), { p: [0, -top + 0.014, B / 2 + 0.014] }), // gergi traversi
    ];
    // kutup başları: pozitif +x, negatif -x; kablo yönüne (+z) yakın
    for (const s of [-1, 1]) {
      const p = [s * 0.06, top + 0.016, 0.04];
      steel.push(S.xf(S.cyl(0.0075, 0.0095, 0.022, 14), { p }));
      steel.push(S.xf(S.box(0.026, 0.008, 0.02), { p: [p[0], p[1] + 0.012, p[2] + 0.004] })); // kablo kulağı
      steel.push(hex(0.006, 0.006, [p[0], p[1] + 0.019, p[2] + 0.004]));
    }
    const cap = S.xf(S.cyl(0.0125, 0.0125, 0.006, 16), { p: [0.06, top + 0.007, 0.04] }); // pozitif kutup koruma halkası
    part({
      id: 'aku',
      system: 'elektrik',
      variants: V.ALL,
      at,
      meshes: [mesh(caseG, M.plastik), mesh(S.merge(steel), M.celik), mesh(cap, M.kirmizi)],
      detach: [0, 0.55, 0],
      explode: [-0.15, 0.4, 0.2],
    });
  }

  // ---------------------------------------------------------------- sigorta ve röle kutusu
  {
    const at = D.sigortaKutusu;
    const body = [S.xf(S.roundedBox(0.2, 0.08, 0.13, 0.008, 2), { p: [0, 0, 0] })];
    // kapak kenar nervürleri ve mandallar
    for (const s of [-1, 1]) body.push(S.xf(S.box(0.012, 0.016, 0.03), { p: [s * 0.104, 0.0, 0] }));
    for (let k = -2; k <= 2; k++) body.push(S.xf(S.box(0.004, 0.003, 0.12), { p: [k * 0.04, 0.0415, 0] }));
    // röle bölümü (yüksek bloklar)
    for (let i = 0; i < 3; i++) body.push(S.xf(S.roundedBox(0.032, 0.026, 0.026, 0.003, 1), { p: [-0.07 + i * 0.038, 0.052, -0.04] }));
    // ana besleme kablosu girişi (+B)
    body.push(S.xf(S.cyl(0.011, 0.011, 0.03, 12), { p: [-0.1, 0.0, 0.05], r: [0, 0, PI2] }));
    // sigorta sırası (renkli bıçak sigortalar)
    const fuses = [];
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 9; i++) {
        fuses.push(S.xf(S.box(0.0105, 0.012, 0.016), { p: [-0.08 + i * 0.0195, 0.0455, 0.015 + r * 0.025] }));
      }
    }
    part({
      id: 'sigorta-kutusu',
      system: 'elektrik',
      variants: V.ALL,
      at,
      meshes: [mesh(S.merge(body), M.plastik), mesh(S.merge(fuses), M.sari)],
      detach: [0, 0.5, 0],
      explode: [0.1, 0.38, 0.28],
    });
  }

  // ---------------------------------------------------------------- motor kontrol ünitesi
  {
    const at = ECU_YERI;
    const caseG = [S.xf(S.roundedBox(0.04, 0.12, 0.18, 0.005, 2), { p: [0, 0, 0] })];
    for (let k = -4; k <= 4; k++) caseG.push(S.xf(S.box(0.006, 0.108, 0.005), { p: [0.0225, 0, k * 0.017] })); // soğutma kanatçıkları
    for (const s of [-1, 1]) {
      caseG.push(S.xf(S.box(0.012, 0.03, 0.02), { p: [0, 0.0, s * 0.105] })); // montaj kulağı
      caseG.push(hex(0.006, 0.014, [0.0065, 0, s * 0.105], [0, 0, PI2]));
    }
    const conn = [];
    for (const z of [-0.045, 0.05]) {
      conn.push(S.xf(S.box(0.034, 0.03, z < 0 ? 0.075 : 0.06), { p: [0, -0.075, z] }));
      conn.push(S.xf(S.box(0.012, 0.01, z < 0 ? 0.06 : 0.045), { p: [0.016, -0.093, z] })); // kilit kolu
    }
    part({
      id: 'motor-kontrol-unitesi',
      system: 'elektrik',
      variants: V.ICE,
      at,
      meshes: [mesh(S.merge(caseG), M.aluminyum), mesh(S.merge(conn), M.plastik)],
      detach: [0.2, 0.3, 0],
      explode: [0.2, 0.3, -0.2],
    });
  }

  // ---------------------------------------------------------------- kablo demeti (ana hatlar)
  {
    const at = [1.4, 0.82, 0.1];
    const batPlus = [[1.22, 0.835, 0.58], [1.28, 0.865, 0.62], [1.34, 0.86, 0.63], [1.355, 0.835, 0.625]];
    const batMinus = [[1.1, 0.835, 0.58], [1.08, 0.82, 0.62], [1.05, 0.78, 0.66]];
    const trunk = [[1.45, 0.83, 0.62], [1.6, 0.86, 0.58], [1.8, 0.82, 0.56], [1.95, 0.76, 0.55], [2.05, 0.72, 0.55]];
    const toEcu = [[1.38, 0.845, 0.56], [1.3, 0.89, 0.4], [1.2, 0.9, 0.2], [1.12, 0.89, 0.0], [1.07, 0.87, -0.15], [1.05, 0.85, -0.25], [1.05, 0.85, -0.3]];
    const toAlt = [[1.05, 0.85, -0.3], [1.15, 0.89, -0.36], [1.35, 0.93, -0.41], [1.55, 0.87, -0.4], [1.62, 0.78, -0.33], [1.62, 0.75, -0.3]];
    const wires = S.merge([
      S.tube(rel(trunk, at), 0.0115, { segments: 40, radial: 10 }),
      S.tube(rel(toEcu, at), 0.009, { segments: 44, radial: 10 }),
      S.tube(rel(toAlt, at), 0.008, { segments: 36, radial: 10 }),
      S.tube(rel(batMinus, at), 0.006, { segments: 12, radial: 8 }),
    ]);
    const power = S.tube(rel(batPlus, at), 0.0065, { segments: 20, radial: 8 });
    const conns = [];
    const blk = (p, w, h, d) => conns.push(S.xf(S.box(w, h, d), { p: rel([p], at)[0] }));
    blk([2.05, 0.72, 0.55], 0.03, 0.03, 0.04);
    blk([1.05, 0.85, -0.3], 0.02, 0.026, 0.026);
    blk([1.62, 0.75, -0.3], 0.024, 0.024, 0.03);
    blk([1.05, 0.78, 0.66], 0.016, 0.016, 0.016);
    // demet kelepçeleri (plastik bantlar)
    for (const [pts, r] of [[trunk, 0.0115], [toEcu, 0.009], [toAlt, 0.008]]) {
      for (const k of [1, 3]) {
        const p = rel([pts[k]], at)[0];
        conns.push(S.xf(S.torus(r + 0.0015, 0.0017, 6, 12), { p, r: [0, PI2, 0] }));
      }
    }
    part({
      id: 'kablo-demeti',
      system: 'elektrik',
      variants: V.ALL,
      at,
      meshes: [mesh(wires, M.kaucuk), mesh(power, M.kirmizi), mesh(S.merge(conns), M.plastikAcik)],
      detach: [0, 0.45, 0],
      explode: [0.1, 0.45, 0.1],
    });
  }

  // ---------------------------------------------------------------- korna (disk tipi)
  {
    const at = KORNA_YERI;
    const housing = S.merge([
      S.xf(S.lathe([[0, -0.02], [0.044, -0.02], [0.05, -0.012], [0.05, 0.012], [0.056, 0.018], [0.056, 0.022], [0, 0.022]], 32), { r: [0, 0, -PI2] }),
      S.xf(S.cyl(0.011, 0.011, 0.012, 6), { r: [0, 0, PI2], p: [-0.026, 0, 0] }), // ortadaki cıvata
      S.xf(S.box(0.004, 0.06, 0.024), { p: [-0.026, -0.04, 0] }), // braket kolu
      S.xf(S.box(0.044, 0.004, 0.05), { p: [-0.045, -0.07, 0] }), // montaj plakası
      S.xf(S.cyl(0.0045, 0.0045, 0.006, 8), { p: [-0.045, -0.067, 0.018] }),
      S.xf(S.cyl(0.0045, 0.0045, 0.006, 8), { p: [-0.045, -0.067, -0.018] }),
    ]);
    const term = S.merge([
      S.xf(S.box(0.02, 0.024, 0.026), { p: [-0.012, 0.056, 0] }),
      S.xf(S.box(0.004, 0.012, 0.004), { p: [-0.012, 0.074, 0.006] }),
      S.xf(S.box(0.004, 0.012, 0.004), { p: [-0.012, 0.074, -0.006] }),
    ]);
    part({
      id: 'korna',
      system: 'elektrik',
      variants: V.ALL,
      at,
      meshes: [mesh(housing, M.celikKoyu), mesh(term, M.plastik)],
      detach: [0.1, -0.3, 0.2],
      explode: [0.3, 0, 0.3],
    });
  }
}
