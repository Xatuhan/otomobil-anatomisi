/**
 * LPG kiti (benzinli motor + sıralı gaz enjeksiyonu): stepne yuvasında toroidal tank ve çoklu
 * valf, arka tampon altında dolum ağzı, taban altından motor bölmesine bakır hat, motor suyuyla
 * ısıtılan buharlaştırıcı-regülatör (redüktör), gaz faz filtresi, enjektör rampası, MAP sensörü,
 * LPG beyni ve gösterge panelindeki yakıt seçim anahtarı. Hepsi yalnızca `lpg` türünde bulunur.
 */
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

// ---- Yerel bağlantı noktaları (dims.js'te karşılığı yok; rapora yazıldı) ----
const LPG_DOLUM = [-2.2, 0.3, -0.72]; // arka tampon altı, sağ; egzoz ucundan (z −0.52) uzakta
const REDUKTOR = [1.03, 0.66, -0.32]; // yangın duvarı sağ, eksen X (ön yüz öne bakar)
const GAZ_FILTRE = [1.14, 0.74, -0.3]; // redüktör çıkışında, eksen X
const RAMPA = [1.86, 0.7, -0.12]; // emme manifoldunun önünde, eksen Z
const MEME_X = 1.66; // emme kanallarına delinen gaz memeleri (her silindir z'sinde)
const MEME_Y = 0.745;
const MAP = [1.86, 0.715, 0.01];
const LPG_BEYNI = [1.82, 0.66, 0.6]; // sol iç çamurluk
const ANAHTAR = [0.55, 0.85, 0.05]; // gösterge paneli, orta konsol yanı

// Toroidal tank ölçüleri (yerel): dış yarıçap, yükseklik, köşe yarıçapı, orta çukur
const T_R = 0.3;
const T_H = 0.1; // yarı yükseklik
const T_K = 0.045;
const T_KUYU = 0.11;
const T_KUYU_TABAN = -0.03;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const rel = (at, pts) => pts.map((p) => sub(p, at));
const arc = (cx, cy, r, a0, a1, n = 6) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

function alignY(THREE, dir) {
  const v = new THREE.Vector3(...dir).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

function rod(ctx, a, b, r0, r1 = r0, seg = 12) {
  const d = sub(b, a);
  const len = Math.hypot(...d);
  return ctx.S.xf(ctx.S.cyl(r1, r0, len, seg), {
    r: alignY(ctx.THREE, d),
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
  });
}
const hex = (ctx, p, dir, r, h) => ctx.S.xf(ctx.S.cyl(r, r, h, 6), { r: alignY(ctx.THREE, dir), p });
const toX = (S, g, p = [0, 0, 0]) => S.xf(g, { r: [0, 0, -HALF], p });

/** Polyline'ı t kalınlığında şerit çokgenine çevirir (2B). */
function band(line, t) {
  const L = [];
  const R = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const n = Math.hypot(dx, dy) || 1;
    const nx = -dy / n;
    const ny = dx / n;
    L.push([line[i][0] + (nx * t) / 2, line[i][1] + (ny * t) / 2]);
    R.push([line[i][0] - (nx * t) / 2, line[i][1] - (ny * t) / 2]);
  }
  return [...L, ...R.reverse()];
}

/** Tankın üstünden x=xs düzleminde geçen bağlama kayışının orta çizgisi (z, y). */
function strapLine(xs) {
  const off = 0.0035;
  const half = [];
  const zFlat = Math.sqrt((T_R - T_K) ** 2 - xs * xs);
  half.push([0, T_H + off], [zFlat, T_H + off]);
  for (let i = 1; i <= 8; i++) {
    const phi = HALF - (HALF * i) / 8;
    const rho = T_R - T_K + (T_K + off) * Math.cos(phi);
    const y = T_H - T_K + (T_K + off) * Math.sin(phi);
    half.push([Math.sqrt(rho * rho - xs * xs), y]);
  }
  const zSide = half[half.length - 1][0];
  half.push([zSide, -T_H + 0.008], [zSide + 0.008, -T_H - 0.0015], [zSide + 0.04, -T_H - 0.0015]);
  const neg = half
    .slice(1)
    .reverse()
    .map(([z, y]) => [-z, y]);
  return [...neg, ...half];
}

export function build(ctx) {
  const { S, M, THREE, D, mesh, part } = ctx;
  const LP = ['lpg'];

  // ================================ LPG TANKI ================================
  {
    const at = D.stepneYuvasi;
    const prof = [
      [0, -T_H],
      [T_R - T_K, -T_H],
      ...arc(T_R - T_K, -T_H + T_K, T_K, -HALF, 0, 8).slice(1),
      ...arc(T_R - T_K, T_H - T_K, T_K, 0, HALF, 8),
      [T_KUYU + 0.02, T_H],
      ...arc(T_KUYU + 0.02, T_H - 0.02, 0.02, HALF, Math.PI, 5).slice(1),
      [T_KUYU, T_KUYU_TABAN + 0.015],
      ...arc(T_KUYU - 0.015, T_KUYU_TABAN + 0.015, 0.015, 0, -HALF, 4).slice(1),
      [0, T_KUYU_TABAN],
    ];
    // tank gövdesi + kaynak dikişi (ekvator) + tip etiketi plakası
    const body = S.merge([
      S.lathe(prof, 64),
      S.xf(S.torus(T_R + 0.001, 0.003, 6, 64), { r: [HALF, 0, 0] }),
      S.xf(S.box(0.002, 0.05, 0.09), { p: [T_R + 0.001, 0.0, 0] }),
    ]);
    const straps = [];
    for (const xs of [-0.15, 0.15]) {
      straps.push(S.xf(S.extrudeProfile(band(strapLine(xs), 0.003), 0.03, { bevel: 0 }), { r: [0, -HALF, 0], p: [xs, 0, 0] }));
      const zs = Math.sqrt((T_R + 0.0035) ** 2 - xs * xs) + 0.03;
      for (const s of [-1, 1]) straps.push(hex(ctx, [xs, -T_H + 0.004, s * zs], [0, 1, 0], 0.008, 0.007));
    }
    part({
      id: 'lpg-tanki',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(body, M.plastikAcik), mesh(S.merge(straps), M.celikKoyu)],
      detach: [0, 0.6, 0],
      explode: [-0.3, 0.45, 0],
    });
  }

  // ================================= MULTİVALF =================================
  const MV = [D.stepneYuvasi[0], D.stepneYuvasi[1], D.stepneYuvasi[2]];
  const mvFill = add(MV, [0.033, 0.036, 0.016]); // dolum rakoru ucu
  const mvOut = add(MV, [-0.057, 0.0, -0.012]); // çıkış rakoru ucu
  {
    const at = MV;
    const y0 = T_KUYU_TABAN + 0.002; // flanş tank yüzeyinin 2 mm üstünde
    const al = S.merge([
      S.xf(S.disc({ outer: 0.05, inner: 0, thickness: 0.008, segments: 32 }), { r: [HALF, 0, 0], p: [0, y0 + 0.004, 0] }),
      ...Array.from({ length: 6 }, (_, k) => {
        const a = (k * TAU) / 6;
        return hex(ctx, [Math.cos(a) * 0.042, y0 + 0.011, Math.sin(a) * 0.042], [0, 1, 0], 0.005, 0.006);
      }),
      S.xf(S.roundedBox(0.08, 0.035, 0.05, 0.006), { p: [0, y0 + 0.026, 0] }),
      // dolum girişi (%80 dolum kesici ve geri dönüşsüz valf bu kolda)
      rod(ctx, [0.033, y0 + 0.04, 0.016], [0.033, 0.03, 0.016], 0.006, 0.006, 10),
      hex(ctx, [0.033, 0.031, 0.016], [0, 1, 0], 0.0075, 0.007),
      // çıkış (aşırı akış valfi + solenoid valf)
      rod(ctx, [-0.04, 0.0, -0.012], [-0.057, 0.0, -0.012], 0.006, 0.006, 10),
      hex(ctx, [-0.052, 0.0, -0.012], [1, 0, 0], 0.0075, 0.007),
      // el valfleri (dolum ve çıkış): mil + T kol
      ...[
        [0.02, -0.016],
        [-0.012, -0.018],
      ].flatMap(([x, z]) => [
        rod(ctx, [x, y0 + 0.043, z], [x, y0 + 0.058, z], 0.003, 0.003, 8),
        S.xf(S.box(0.022, 0.004, 0.005), { p: [x, y0 + 0.059, z] }),
      ]),
      // basınç emniyet valfi ve termal sigorta (yan yüz)
      rod(ctx, [0, y0 + 0.026, 0.025], [0, y0 + 0.026, 0.038], 0.007, 0.007, 10),
      hex(ctx, [0, y0 + 0.026, 0.036], [0, 0, 1], 0.008, 0.006),
    ]);
    const plastic = S.merge([
      // seviye göstergesi (şamandıra göstergesi ve sinyal vericisi)
      rod(ctx, [0.012, y0 + 0.043, 0.004], [0.012, y0 + 0.054, 0.004], 0.019, 0.019, 24),
      // solenoid bobini + soket
      rod(ctx, [-0.026, y0 + 0.043, 0.006], [-0.026, y0 + 0.074, 0.006], 0.012, 0.012, 16),
      S.xf(S.roundedBox(0.012, 0.012, 0.014, 0.002), { p: [-0.026, y0 + 0.078, 0.02] }),
    ]);
    part({
      id: 'multivalf',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(al, M.aluminyum), mesh(plastic, M.plastik)],
      detach: [0, 0.45, 0],
      explode: [-0.3, 0.6, 0],
    });
  }

  // =============================== LPG DOLUM AĞZI ===============================
  {
    const at = LPG_DOLUM;
    const dir = [-0.5, -0.85, 0]; // ağız aşağı ve arkaya bakar
    const R = alignY(THREE, dir);
    const geo = S.xf(
      S.merge([
        S.lathe(
          [
            [0, -0.03],
            [0.008, -0.03],
            [0.008, -0.012],
            [0.014, -0.01],
            [0.014, 0.012],
            [0.011, 0.014],
            [0.011, 0.024],
            [0.0135, 0.026],
            [0.0135, 0.032],
            [0.006, 0.034],
            [0, 0.034],
          ],
          20,
        ),
        S.xf(S.cyl(0.017, 0.017, 0.012, 6), { p: [0, -0.002, 0] }),
        S.xf(S.disc({ outer: 0.035, inner: 0.0145, thickness: 0.003, holes: { count: 3, r: 0.003, radius: 0.026 } }), {
          r: [HALF, 0, 0],
          p: [0, -0.012, 0],
        }),
      ]),
      { r: R },
    );
    part({
      id: 'lpg-dolum-agzi',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(geo, M.pirinc)],
      detach: [-0.15, -0.35, 0],
      explode: [-0.35, -0.2, -0.1],
    });
  }

  // ================================= LPG HATTI =================================
  {
    const at = [-0.5, 0.2, -0.3];
    const supply = [
      mvOut,
      add(mvOut, [-0.01, 0.02, -0.008]),
      [-1.94, 0.42, -0.03],
      [-1.9, 0.455, -0.04],
      [-1.8, 0.457, -0.04],
      [-1.62, 0.457, -0.04],
      [-1.565, 0.43, -0.04],
      [-1.555, 0.3, -0.04],
      [-1.545, 0.18, -0.07],
      [-1.47, 0.15, -0.22],
      [-1.3, 0.14, -0.42],
      [-0.62, 0.14, -0.45],
      [-0.5, 0.235, -0.45],
      [0.8, 0.235, -0.45],
      [0.96, 0.3, -0.44],
      [1.03, 0.45, -0.38],
      [1.03, 0.52, -0.33],
      [1.03, 0.552, -0.32],
    ];
    const fill = [
      add(LPG_DOLUM, [0.02, 0.0, 0.0]),
      [-2.12, 0.27, -0.71],
      [-1.95, 0.2, -0.66],
      [-1.75, 0.16, -0.5],
      [-1.63, 0.16, -0.2],
      [-1.575, 0.18, 0.02],
      [-1.56, 0.3, 0.04],
      [-1.575, 0.43, 0.04],
      [-1.62, 0.452, 0.035],
      [-1.8, 0.452, 0.03],
      [mvFill[0] + 0.01, 0.43, mvFill[2]],
      add(mvFill, [0, 0.02, 0]),
      mvFill,
    ];
    const geo = S.merge([
      S.tube(rel(at, supply), 0.004, { segments: 220, radial: 6, tension: 0.3 }),
      S.tube(rel(at, fill), 0.004, { segments: 90, radial: 6, tension: 0.3 }),
    ]);
    part({
      id: 'lpg-hatti',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(geo, M.bakir)],
      detach: [0, -0.35, 0],
      explode: [0, -0.3, -0.1],
    });
  }

  // ========================= REDÜKTÖR (buharlaştırıcı) =========================
  {
    const at = REDUKTOR;
    const al = S.merge([
      toX(
        S,
        S.lathe(
          [
            [0, -0.035],
            [0.058, -0.035],
            [0.064, -0.03],
            [0.064, -0.005],
            [0.06, 0.0],
            [0.06, 0.005],
            [0.066, 0.008],
            [0.066, 0.03],
            [0.06, 0.036],
            [0.045, 0.04],
            [0.045, 0.045],
            [0.012, 0.047],
            [0, 0.047],
          ],
          40,
        ),
      ),
      ...[-0.026, -0.018, -0.01].map((x) => S.xf(S.torus(0.065, 0.0025, 5, 40), { r: [0, HALF, 0], p: [x, 0, 0] })),
      ...Array.from({ length: 6 }, (_, k) => {
        const a = (k * TAU) / 6 + 0.3;
        return hex(ctx, [0.038, Math.cos(a) * 0.053, Math.sin(a) * 0.053], [1, 0, 0], 0.005, 0.005);
      }),
      hex(ctx, [0.05, 0, 0], [1, 0, 0], 0.008, 0.008), // basınç ayar vidası
      // su giriş/çıkış memeleri (+Z, motora bakan yüz)
      rod(ctx, [0.0, 0.025, 0.055], [0.0, 0.025, 0.085], 0.0075, 0.0075, 10),
      rod(ctx, [0.02, -0.02, 0.055], [0.02, -0.02, 0.085], 0.0075, 0.0075, 10),
      // gaz çıkışı (üst) ve sıvı giriş solenoid valfi gövdesi (alt)
      rod(ctx, [0.01, 0.06, 0], [0.01, 0.09, 0], 0.007, 0.007, 10),
      rod(ctx, [0, -0.06, 0], [0, -0.1, 0], 0.01, 0.009, 12),
      hex(ctx, [0, -0.1, 0], [0, 1, 0], 0.007, 0.006),
      // yangın duvarı braketi
      S.xf(S.box(0.006, 0.12, 0.1), { p: [-0.042, 0, 0] }),
      S.xf(S.box(0.035, 0.02, 0.02), { p: [-0.06, 0.04, 0] }),
      S.xf(S.box(0.035, 0.02, 0.02), { p: [-0.06, -0.04, 0] }),
    ]);
    const rubber = S.merge([
      rod(ctx, [0, -0.064, 0.0], [0, -0.09, 0.0], 0.016, 0.016, 16), // solenoid bobini
      S.xf(S.roundedBox(0.014, 0.012, 0.014, 0.002), { p: [0.018, -0.078, 0] }),
      S.tube(
        rel(at, [
          [1.03, 0.685, -0.235],
          [1.03, 0.69, -0.21],
          [1.06, 0.66, -0.19],
          [1.1, 0.6, -0.18],
        ]),
        0.009,
        { segments: 20, radial: 8 },
      ),
      S.tube(
        rel(at, [
          [1.05, 0.64, -0.235],
          [1.06, 0.62, -0.21],
          [1.09, 0.575, -0.2],
          [1.1, 0.56, -0.22],
        ]),
        0.009,
        { segments: 20, radial: 8 },
      ),
    ]);
    part({
      id: 'lpg-reduktoru',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(al, M.aluminyum), mesh(rubber, M.kaucuk)],
      detach: [0, 0.5, 0],
      explode: [-0.1, 0.4, -0.2],
    });
  }

  // ============================== GAZ FAZ FİLTRESİ ==============================
  {
    const at = GAZ_FILTRE;
    const al = S.merge([
      toX(
        S,
        S.lathe(
          [
            [0, -0.045],
            [0.006, -0.045],
            [0.006, -0.055],
            [0.0035, -0.056],
            [0.0035, -0.045],
            [0.016, -0.042],
            [0.022, -0.034],
            [0.022, 0.034],
            [0.016, 0.042],
            [0.0035, 0.045],
            [0.0035, 0.056],
            [0.006, 0.055],
            [0.006, 0.045],
            [0, 0.045],
          ],
          24,
        ),
      ),
      S.xf(S.torus(0.0222, 0.002, 5, 24), { r: [0, HALF, 0], p: [0.01, 0, 0] }),
      S.xf(S.box(0.02, 0.03, 0.004), { p: [0, -0.03, -0.02] }), // kelepçe braketi
    ]);
    const hoses = S.merge([
      S.tube(
        rel(at, [
          [1.04, 0.75, -0.32],
          [1.04, 0.775, -0.32],
          [1.07, 0.765, -0.31],
          [1.085, 0.74, -0.3],
        ]),
        0.0065,
        { segments: 16, radial: 8 },
      ),
      S.tube(
        rel(at, [
          [1.195, 0.74, -0.3],
          [1.24, 0.77, -0.35],
          [1.33, 0.81, -0.42],
          [1.5, 0.825, -0.43],
          [1.68, 0.81, -0.42],
          [1.8, 0.75, -0.36],
          [1.85, 0.71, -0.3],
          [RAMPA[0], RAMPA[1], RAMPA[2] - 0.125],
        ]),
        0.0065,
        { segments: 80, radial: 8 },
      ),
    ]);
    part({
      id: 'gaz-faz-filtresi',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(al, M.aluminyum), mesh(hoses, M.kaucuk)],
      detach: [0, 0.45, 0],
      explode: [0, 0.45, -0.25],
    });
  }

  // =========================== LPG ENJEKTÖR RAMPASI ===========================
  {
    const at = RAMPA;
    const outZ = [-0.0675, -0.0225, 0.0225, 0.0675];
    const al = [
      S.roundedBox(0.04, 0.03, 0.18, 0.005),
      rod(ctx, [0, 0, -0.09], [0, 0, -0.125], 0.006, 0.006, 10), // giriş
      hex(ctx, [0, 0, -0.095], [0, 0, 1], 0.008, 0.007),
      S.xf(S.box(0.006, 0.05, 0.03), { p: [0.022, -0.03, 0] }), // braket
    ];
    const pl = [];
    outZ.forEach((zj, k) => {
      al.push(rod(ctx, [0, 0.015, zj], [0, 0.035, zj], 0.011, 0.011, 16)); // enjektör gövdesi
      al.push(rod(ctx, [-0.02, -0.005, zj], [-0.035, -0.005, zj], 0.004, 0.004, 8)); // çıkış memesi
      pl.push(rod(ctx, [0, 0.035, zj], [0, 0.06, zj], 0.013, 0.013, 16)); // bobin
      pl.push(S.xf(S.roundedBox(0.012, 0.012, 0.012, 0.002), { p: [0.012, 0.058, zj] }));
      const zi = D.silindirZ[k];
      const zw = at[2] + zj;
      // gaz memesi (emme kanalına vidalı) — pirinç görünümü alüminyum gövdeyle birleşik
      al.push(hex(ctx, sub([MEME_X, MEME_Y, zi], at), [0, 1, 0], 0.006, 0.006));
      al.push(rod(ctx, sub([MEME_X, MEME_Y + 0.003, zi], at), sub([MEME_X, MEME_Y + 0.02, zi], at), 0.0032, 0.0032, 8));
      pl.push(
        S.tube(
          rel(at, [
            [at[0] - 0.035, at[1] - 0.005, zw],
            [1.8, 0.72, zw],
            [1.76, 0.785, (zw + zi) / 2],
            [1.7, 0.79, zi],
            [1.665, 0.778, zi],
            [MEME_X, MEME_Y + 0.018, zi],
          ]),
          0.004,
          { segments: 28, radial: 6 },
        ),
      );
    });
    part({
      id: 'lpg-enjektor-rampasi',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(S.merge(al), M.aluminyum), mesh(S.merge(pl), M.plastik)],
      detach: [0, 0.5, 0],
      explode: [0.15, 0.5, 0],
    });
  }

  // ================================ MAP SENSÖRÜ ================================
  {
    const at = MAP;
    const geo = S.merge([
      S.roundedBox(0.03, 0.035, 0.045, 0.004),
      S.xf(S.roundedBox(0.012, 0.016, 0.02, 0.002), { p: [0.02, 0.006, 0.005] }), // soket
      rod(ctx, [-0.005, 0.0175, 0.0], [-0.005, 0.03, 0.0], 0.003, 0.003, 8),
      rod(ctx, [0, -0.0175, -0.012], [0, -0.028, -0.012], 0.003, 0.003, 8),
      // manifold basıncı hortumu ve rampa gaz basıncı hortumu
      S.tube(
        rel(at, [
          [1.855, 0.745, 0.01],
          [1.85, 0.765, 0.015],
          [1.81, 0.785, 0.03],
          [1.76, 0.79, 0.04],
          [1.73, 0.775, 0.05],
        ]),
        0.0035,
        { segments: 24, radial: 6 },
      ),
      S.tube(
        rel(at, [
          [1.86, 0.687, -0.002],
          [1.86, 0.672, -0.015],
          [1.858, 0.68, -0.03],
          [1.856, 0.69, -0.035],
        ]),
        0.0035,
        { segments: 12, radial: 6 },
      ),
    ]);
    part({
      id: 'map-sensoru',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(geo, M.plastik)],
      detach: [0, 0.45, 0],
      explode: [0.2, 0.5, 0.1],
    });
  }

  // ================================= LPG BEYNİ =================================
  {
    const at = LPG_BEYNI;
    const geo = [S.roundedBox(0.14, 0.1, 0.03, 0.006)];
    for (let i = 0; i < 7; i++) geo.push(S.xf(S.box(0.12, 0.004, 0.008), { p: [0, -0.04 + i * 0.0133, -0.018] }));
    geo.push(S.xf(S.roundedBox(0.05, 0.02, 0.022, 0.003), { p: [0, -0.06, 0.0] })); // soket
    geo.push(S.tube([[0, -0.07, 0], [0, -0.09, 0], [-0.04, -0.11, -0.02]], 0.007, { segments: 10, radial: 8 }));
    for (const [x, y] of [
      [-0.075, 0.04],
      [0.075, 0.04],
      [-0.075, -0.04],
      [0.075, -0.04],
    ])
      geo.push(S.xf(S.box(0.02, 0.016, 0.004), { p: [x, y, 0.013] })); // bağlantı kulakları
    part({
      id: 'lpg-beyni',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(S.merge(geo), M.aluminyum)],
      detach: [0, 0.5, 0],
      explode: [0.1, 0.4, 0.25],
    });
  }

  // ============================ YAKIT SEÇİM ANAHTARI ============================
  {
    const at = ANAHTAR;
    const body = S.merge([
      S.roundedBox(0.014, 0.032, 0.058, 0.004),
      rod(ctx, [-0.007, 0.0, 0.018], [-0.012, 0.0, 0.018], 0.0065, 0.006, 20), // seçim düğmesi
      S.xf(S.box(0.002, 0.005, 0.032), { p: [-0.0075, -0.009, -0.01] }), // LED çerçevesi
    ]);
    const leds = S.merge([
      ...[-0.022, -0.014, -0.006, 0.002].map((z) => S.xf(S.cyl(0.0022, 0.0022, 0.003, 10), { r: [0, 0, HALF], p: [-0.0085, 0.006, z] })),
      S.xf(S.cyl(0.0022, 0.0022, 0.003, 10), { r: [0, 0, HALF], p: [-0.0135, 0.0, 0.018] }), // mod LED'i
    ]);
    part({
      id: 'yakit-secim-anahtari',
      system: 'lpg',
      variants: LP,
      at,
      meshes: [mesh(body, M.plastik), mesh(leds, M.yesil)],
      detach: [-0.3, 0.1, 0],
      explode: [-0.2, 0.15, 0],
    });
  }
}
