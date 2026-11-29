/**
 * Soğutma sistemi: radyatör, radyatör fanı, su pompası, termostat, genleşme kabı, hortumlar.
 * Radyatör çapraz akışlıdır: sıcak sıvı sol üst depodan girer, sağ alt depodan çıkar.
 * Üst hortum termostattan (silindir kapağının şanzıman ucu) radyatöre, alt hortum radyatörden
 * su pompasının girişine gider. Alt hortum kayış düzlemini kayış halkasının içinden geçer.
 */
import { Vector3, Quaternion } from 'three';

const TAU = Math.PI * 2;
const PI2 = Math.PI / 2;

// Yerel bağlantı noktaları (dims.js'te yok).
const TERMOSTAT = [1.53, 0.70, 0.125]; // silindir kapağının sol ucu (z ≈ 0.10 yüzü), ön tarafı
const FAN_X = 1.965; // davlumbaz kökü, radyatör çekirdeğinin ~4 cm arkası

/** Y eksenli poly-V kasnak profili (increasing y), r: dış yarıçap, w: genişlik. */
function polyV(r, w, ribs, hub = 0) {
  const pts = [[hub, -w / 2], [r, -w / 2]];
  const step = w / ribs;
  for (let i = 0; i < ribs; i++) {
    const y0 = -w / 2 + i * step;
    pts.push([r - 0.0028, y0 + step * 0.5], [r, y0 + step]);
  }
  pts.push([hub, w / 2]);
  return pts;
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;
  const up = new Vector3(0, 1, 0);

  /** a→b arasında silindir. */
  const rod = (a, b, r, seg = 12) => {
    const va = new Vector3(...a);
    const vb = new Vector3(...b);
    const d = vb.clone().sub(va);
    const g = S.cyl(r, r, d.length(), seg);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(up, d.normalize()));
    const m = va.add(vb).multiplyScalar(0.5);
    return g.translate(m.x, m.y, m.z);
  };
  /** p noktasında dir eksenli halka (kelepçe, boncuk). */
  const ringAt = (p, dir, R, r) => {
    const g = S.torus(R, r, 6, 20);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...dir).normalize()));
    return g.translate(...p);
  };
  const rel = (pts, c) => pts.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);

  // ---------------------------------------------------------------- radyatör
  {
    const at = D.radyator;
    const core = S.box(0.022, 0.396, 0.556); // kanatçık dokusu (koyu)
    const tubes = [];
    const n = 36;
    for (let i = 0; i < n; i++) {
      const y = -0.195 + (i * 0.39) / (n - 1);
      tubes.push(S.xf(S.box(0.026, 0.0024, 0.556), { p: [0, y, 0] }));
    }
    for (const s of [-1, 1]) {
      tubes.push(S.xf(S.box(0.03, 0.008, 0.56), { p: [0, s * 0.206, 0] })); // üst/alt yan sac
      tubes.push(S.xf(S.box(0.05, 0.404, 0.006), { p: [0, 0, s * 0.282] })); // kıvrık depo başlığı
    }
    const tanks = [];
    for (const s of [-1, 1]) {
      tanks.push(S.xf(S.roundedBox(0.044, 0.4, 0.036, 0.008), { p: [0, 0, s * 0.302] }));
      for (let k = -2; k <= 2; k++) tanks.push(S.xf(S.box(0.03, 0.004, 0.004), { p: [0, k * 0.075, s * 0.321] })); // nervür
      for (const ys of [-1, 1]) tanks.push(S.xf(S.cyl(0.009, 0.009, 0.025, 10), { p: [0, ys * 0.212, s * 0.3] })); // bağlantı pimi
    }
    // giriş (sol üst) ve çıkış (sağ alt) ağızları, arkaya bakar
    for (const [y, z] of [[0.14, 0.305], [-0.16, -0.305]]) {
      tanks.push(S.xf(S.cyl(0.016, 0.016, 0.05, 16), { r: [0, 0, PI2], p: [-0.047, y, z] }));
      tanks.push(S.xf(S.torus(0.016, 0.0028, 6, 18), { r: [0, PI2, 0], p: [-0.064, y, z] }));
    }
    tanks.push(S.xf(S.cyl(0.006, 0.006, 0.012, 6), { p: [0, -0.203, -0.27] })); // boşaltma tapası
    part({
      id: 'radyator',
      system: 'sogutma',
      variants: V.ALL,
      at,
      meshes: [mesh(core, M.celikKoyu), mesh(S.merge(tubes), M.aluminyum), mesh(S.merge(tanks), M.plastik)],
      detach: [0, 0.6, 0],
      explode: [0.45, 0.15, 0],
    });
  }

  // ---------------------------------------------------------------- radyatör fanı
  {
    const at = [FAN_X, D.radyator[1], D.radyator[2]];
    const shroud = [];
    const hole = [];
    for (let i = 0; i < 48; i++) {
      const a = (-i / 48) * TAU;
      hole.push([Math.cos(a) * 0.188, Math.sin(a) * 0.188]);
    }
    const plate = S.extrudeProfile(
      [[-0.275, -0.2], [0.275, -0.2], [0.275, 0.2], [-0.275, 0.2]],
      0.006,
      { bevel: 0.001, holes: [hole], curveSegments: 8 },
    );
    shroud.push(S.xf(plate, { r: [0, PI2, 0], p: [0.02, 0, 0] }));
    // radyatöre doğru dudak
    for (const s of [-1, 1]) {
      shroud.push(S.xf(S.box(0.012, 0.006, 0.55), { p: [0.029, s * 0.197, 0] }));
      shroud.push(S.xf(S.box(0.012, 0.4, 0.006), { p: [0.029, 0, s * 0.272] }));
    }
    // venturi halkası
    const ring = S.lathe([[0.188, -0.02], [0.194, -0.02], [0.194, 0.02], [0.188, 0.02], [0.188, -0.02]], 48);
    shroud.push(S.xf(ring, { r: [0, 0, -PI2], p: [-0.003, 0, 0] }));
    // motor taşıyıcı kollar (3)
    for (let k = 0; k < 3; k++) {
      const a = PI2 + (k * TAU) / 3;
      const b = S.box(0.006, 0.152, 0.012);
      shroud.push(S.xf(b, { r: [a - PI2, 0, 0], p: [-0.035, Math.sin(a) * 0.118, Math.cos(a) * 0.118] }));
    }
    // 7 kanatlı fan: kanatlar XY düzleminde, eksen Z; sonra eksen X'e çevrilir
    const blades = [];
    for (let k = 0; k < 7; k++) {
      const lead = [];
      const trail = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const r = 0.04 + t * 0.14;
        const c = 0.045 + 0.035 * t;
        const s = 0.028 * t * t; // ileri süpürme
        lead.push([r, s + c / 2]);
        trail.push([r, s - c / 2]);
      }
      const outline = [...trail, ...lead.reverse()];
      const g = S.extrudeProfile(outline, 0.003, { bevel: 0.0008 });
      S.xf(g, { r: [0.38, 0, 0] }); // hatve açısı
      S.xf(g, { r: [0, 0, (k * TAU) / 7] });
      blades.push(g);
    }
    blades.push(S.xf(S.cyl(0.045, 0.045, 0.03, 28), { r: [PI2, 0, 0] }));
    blades.push(S.xf(S.cyl(0.03, 0.035, 0.008, 24), { r: [PI2, 0, 0], p: [0, 0, 0.019] }));
    const fan = S.xf(S.merge(blades), { r: [0, -PI2, 0], p: [-0.005, 0, 0] });
    const fanMesh = mesh(fan, M.plastik);
    fanMesh.name = 'fan-kanatlari';
    const motor = S.merge([
      S.xf(S.cyl(0.042, 0.042, 0.05, 24), { r: [0, 0, PI2], p: [-0.055, 0, 0] }),
      S.xf(S.cyl(0.03, 0.042, 0.01, 24), { r: [0, 0, PI2], p: [-0.085, 0, 0] }),
      S.xf(S.box(0.012, 0.018, 0.012), { p: [-0.07, 0.048, 0] }), // soket
    ]);
    part({
      id: 'radyator-fani',
      system: 'sogutma',
      variants: V.ALL,
      at,
      meshes: [mesh(S.merge(shroud), M.plastik), fanMesh, mesh(motor, M.celikKoyu)],
      detach: [0, 0.55, 0],
      explode: [0.25, 0.22, 0],
    });
  }

  // ---------------------------------------------------------------- su pompası
  // Kök kasnak merkezinde; yerel +z motora doğru (gövde z -0.30'daki blok yüzüne oturur).
  {
    const at = D.suPompasiKasnagi;
    const pulley = [S.xf(S.lathe(polyV(0.05, 0.022, 6), 40), { r: [PI2, 0, 0] })];
    for (let k = 0; k < 4; k++) {
      const a = (k * TAU) / 4 + TAU / 8;
      pulley.push(S.xf(S.cyl(0.005, 0.005, 0.006, 6), { r: [PI2, 0, 0], p: [Math.cos(a) * 0.02, Math.sin(a) * 0.02, -0.014] }));
    }
    pulley.push(S.xf(S.cyl(0.012, 0.012, 0.004, 16), { r: [PI2, 0, 0], p: [0, 0, -0.013] }));
    const body = [];
    body.push(
      S.xf(S.lathe([[0, 0.011], [0.018, 0.011], [0.018, 0.024], [0.042, 0.026], [0.046, 0.032], [0.046, 0.052], [0, 0.052]], 32), {
        r: [PI2, 0, 0],
      }),
    );
    // üç kulaklı flanş
    const fl = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const lobe = Math.pow(Math.max(0, Math.cos(3 * (a - 0.4))), 6);
      const r = 0.05 + 0.016 * lobe;
      fl.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    body.push(S.xf(S.extrudeProfile(fl, 0.008, { bevel: 0.001 }), { p: [0, 0, 0.055] }));
    for (let k = 0; k < 3; k++) {
      const a = 0.4 + (k * TAU) / 3;
      body.push(S.xf(S.cyl(0.0055, 0.0055, 0.006, 6), { r: [PI2, 0, 0], p: [Math.cos(a) * 0.058, Math.sin(a) * 0.058, 0.049] }));
    }
    // nervürler
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6;
      body.push(S.xf(S.box(0.004, 0.012, 0.02), { r: [0, 0, a], p: [Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0.042] }));
    }
    // giriş ağzı: alt hortum buraya, kayış düzleminin içinden gelir
    body.push(S.tube([[0.02, -0.02, 0.04], [0.05, -0.045, 0.04], [0.065, -0.057, 0.025], [0.065, -0.057, 0.0]], 0.015, { segments: 16, radial: 12 }));
    body.push(S.xf(S.torus(0.015, 0.0025, 6, 16), { p: [0.065, -0.057, 0.006] }));
    const pulleyMesh = mesh(S.merge(pulley), M.celik);
    pulleyMesh.name = 'kasnak';
    part({
      id: 'su-pompasi',
      system: 'sogutma',
      variants: V.ICE,
      at,
      meshes: [pulleyMesh, mesh(S.merge(body), M.dokum)],
      detach: [0, 0.3, -0.25],
      explode: [0.08, 0.15, -0.32],
    });
  }

  // ---------------------------------------------------------------- termostat
  {
    const at = TERMOSTAT;
    const g = [];
    const fl = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      const lobe = Math.pow(Math.max(0, Math.cos(1.5 * (a - PI2))), 8) + Math.pow(Math.max(0, Math.cos(a + PI2)), 10);
      const r = 0.036 + 0.012 * Math.min(1, lobe);
      fl.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    g.push(S.xf(S.extrudeProfile(fl, 0.008, { bevel: 0.001 }), { p: [0, 0, -0.017] }));
    g.push(S.xf(S.lathe([[0, -0.013], [0.031, -0.013], [0.031, 0.006], [0.026, 0.014], [0.014, 0.018], [0, 0.018]], 24), { r: [PI2, 0, 0] }));
    // çıkış boynu (+x, radyatöre doğru) ve boncuk
    g.push(S.xf(S.cyl(0.0165, 0.0175, 0.05, 18), { r: [0, 0, PI2], p: [0.045, 0.008, 0] }));
    g.push(S.xf(S.torus(0.017, 0.0028, 6, 18), { r: [0, PI2, 0], p: [0.06, 0.008, 0] }));
    // sıcaklık sensörü
    g.push(S.xf(S.cyl(0.0085, 0.0085, 0.01, 6), { p: [-0.006, 0.033, 0] }));
    g.push(S.xf(S.box(0.016, 0.014, 0.012), { p: [-0.006, 0.045, 0] }));
    for (const a of [PI2, -PI2 + 0.3, -PI2 - 0.3]) {
      g.push(S.xf(S.cyl(0.005, 0.005, 0.006, 6), { r: [PI2, 0, 0], p: [Math.cos(a) * 0.042, Math.sin(a) * 0.042, -0.01] }));
    }
    part({
      id: 'termostat',
      system: 'sogutma',
      variants: V.ICE,
      at,
      meshes: [mesh(S.merge(g), M.dokum)],
      detach: [0, 0.4, 0.1],
      explode: [0.12, 0.28, 0.18],
    });
  }

  // ---------------------------------------------------------------- genleşme kabı
  {
    const at = D.genlesmeKabi;
    const shell = S.merge([
      S.roundedBox(0.14, 0.12, 0.1, 0.018, 3),
      S.xf(S.cyl(0.02, 0.022, 0.016, 20), { p: [-0.03, 0.068, 0] }),
    ]);
    const liquid = S.xf(S.roundedBox(0.128, 0.068, 0.088, 0.012, 2), { p: [0, -0.019, 0] });
    const cap = S.merge([
      S.xf(S.ribbedCylinder({ r: 0.026, h: 0.02, ribs: 12, depth: 0.0015 }), { p: [-0.03, 0.086, 0] }),
      S.xf(S.cyl(0.02, 0.025, 0.004, 24), { p: [-0.03, 0.098, 0] }),
      S.xf(S.cyl(0.007, 0.007, 0.02, 10), { p: [0.03, -0.07, 0.02] }), // alt çıkış ağzı
      S.xf(S.box(0.02, 0.04, 0.006), { p: [0.077, 0.02, 0] }), // bağlantı kulağı
      S.xf(S.box(0.03, 0.003, 0.003), { p: [0.04, 0.0, -0.051] }), // MIN
      S.xf(S.box(0.03, 0.003, 0.003), { p: [0.04, 0.035, -0.051] }), // MAX
    ]);
    part({
      id: 'genlesme-kabi',
      system: 'sogutma',
      variants: V.ALL,
      at,
      meshes: [mesh(shell, M.cam), mesh(liquid, M.sivi), mesh(cap, M.plastik)],
      detach: [0, 0.45, 0],
      explode: [0, 0.32, -0.2],
    });
  }

  // ---------------------------------------------------------------- radyatör hortumları
  {
    const at = [1.72, 0.55, -0.1];
    const upper = [[1.585, 0.708, 0.125], [1.66, 0.715, 0.14], [1.76, 0.70, 0.21], [1.87, 0.665, 0.295], [1.925, 0.64, 0.305], [1.968, 0.64, 0.305]];
    const lower = [[1.968, 0.34, -0.305], [1.92, 0.34, -0.31], [1.86, 0.36, -0.37], [1.76, 0.41, -0.44], [1.62, 0.475, -0.455], [1.51, 0.52, -0.43], [1.468, 0.523, -0.385], [1.465, 0.523, -0.345]];
    const bleed = [[1.23, 0.705, -0.54], [1.25, 0.63, -0.52], [1.36, 0.565, -0.48], [1.47, 0.53, -0.445], [1.515, 0.52, -0.432]];
    const hoses = S.merge([
      S.tube(rel(upper, at), 0.019, { segments: 40, radial: 14 }),
      S.tube(rel(lower, at), 0.019, { segments: 56, radial: 14 }),
      S.tube(rel(bleed, at), 0.007, { segments: 30, radial: 8 }),
    ]);
    const clamps = S.merge([
      ringAt(rel([[1.598, 0.709, 0.127]], at)[0], [1, 0.1, 0.2], 0.02, 0.003),
      ringAt(rel([[1.955, 0.64, 0.305]], at)[0], [1, 0, 0], 0.02, 0.003),
      ringAt(rel([[1.955, 0.34, -0.305]], at)[0], [1, 0, 0], 0.02, 0.003),
      ringAt(rel([[1.465, 0.523, -0.355]], at)[0], [0, 0, 1], 0.02, 0.003),
      ringAt(rel([[1.229, 0.69, -0.538]], at)[0], [0.2, 1, 0.2], 0.008, 0.0018),
    ]);
    part({
      id: 'radyator-hortumlari',
      system: 'sogutma',
      variants: V.ICE,
      at,
      meshes: [mesh(hoses, M.kaucuk), mesh(clamps, M.celik)],
      detach: [0, 0.5, 0],
      explode: [0.25, 0.32, 0],
    });
  }
}
