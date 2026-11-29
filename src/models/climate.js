/**
 * Klima: kompresör (V kayışıyla döner), kondenser (radyatörün önünde), HVAC kutusu (ön panelin
 * altında; evaporatör + ısıtıcı radyatör + körük), polen filtresi, soğutucu akışkan boruları.
 * Çevrim: kompresör → (yüksek basınç, sıcak gaz) → kondenser → sıvı hattı → genleşme valfi (yangın
 * duvarı) → evaporatör → emiş hortumu → kompresör.
 */
import { Vector3, Quaternion } from 'three';

const TAU = Math.PI * 2;
const PI2 = Math.PI / 2;

// Yerel bağlantı noktaları (dims.js'te yok).
const KONDENSER_YERI = [2.075, 0.5, 0.0]; // radyatör çekirdeğinin ~3 cm önü
const HVAC_YERI = [0.75, 0.6, 0.0]; // ön panelin altı (x 0.6–0.9)
const POLEN_YERI = [0.78, 0.6, -0.42];
const KOMP_PORTLARI = { yuksek: [1.745, 0.33, -0.235], dusuk: [1.745, 0.275, -0.235] }; // kompresör arka kafası, öne bakar

/** Y eksenli poly-V kasnak profili. */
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
  const rel = (pts, c) => pts.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
  const up = new Vector3(0, 1, 0);
  const rod = (a, b, r, seg = 10) => {
    const va = new Vector3(...a);
    const vb = new Vector3(...b);
    const d = vb.clone().sub(va);
    const g = S.cyl(r, r, d.length(), seg);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(up, d.normalize()));
    const m = va.add(vb).multiplyScalar(0.5);
    return g.translate(m.x, m.y, m.z);
  };

  // ---------------------------------------------------------------- klima kompresörü
  // Kök kasnak merkezinde; yerel +z motora doğru.
  {
    const at = D.klimaKasnagi;
    const pulley = [S.xf(S.lathe(polyV(0.055, 0.024, 6), 44), { r: [PI2, 0, 0], p: [0, 0, -0.004] })];
    pulley.push(S.xf(S.cyl(0.044, 0.044, 0.004, 32), { r: [PI2, 0, 0], p: [0, 0, 0.01] })); // arka yüz
    const clutch = S.merge([
      S.xf(S.cyl(0.04, 0.04, 0.006, 28), { r: [PI2, 0, 0], p: [0, 0, -0.019] }), // kavrama plakası
      S.xf(S.cyl(0.013, 0.013, 0.01, 6), { r: [PI2, 0, 0], p: [0, 0, -0.024] }), // mil somunu
      S.xf(S.torus(0.03, 0.006, 6, 28), { p: [0, 0, 0.0] }), // elektromıknatıs bobini
    ]);
    const body = [];
    body.push(S.xf(S.lathe([[0, 0.016], [0.045, 0.016], [0.048, 0.02], [0.048, 0.095], [0.044, 0.1], [0.044, 0.14], [0, 0.14]], 32), { r: [PI2, 0, 0] }));
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5 + 0.3;
      body.push(S.xf(S.box(0.006, 0.01, 0.07), { r: [0, 0, a], p: [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.06] })); // soğutma nervürü
    }
    // montaj kulakları (blok yüzüne cıvatalı)
    for (const s of [-1, 1]) {
      body.push(S.xf(S.box(0.018, 0.034, 0.016), { p: [s * 0.006, s * 0.06, 0.1] }));
      body.push(S.xf(S.box(0.07, 0.016, 0.016), { p: [0.055 * s, 0, 0.06] }));
    }
    // arka kafa: emiş ve basma bağlantı bloğu (öne bakar)
    body.push(S.xf(S.box(0.05, 0.075, 0.034), { p: [0.05, 0.0, 0.125] }));
    const hi = rel([KOMP_PORTLARI.yuksek], at)[0];
    const lo = rel([KOMP_PORTLARI.dusuk], at)[0];
    for (const p of [hi, lo]) body.push(S.xf(S.cyl(0.011, 0.011, 0.016, 12), { r: [0, 0, PI2], p: [p[0] - 0.008, p[1], p[2]] }));
    // basınç emniyet valfi
    body.push(S.xf(S.cyl(0.007, 0.007, 0.012, 8), { p: [0.04, 0.045, 0.125] }));
    const pulleyMesh = mesh(S.merge(pulley), M.celik);
    pulleyMesh.name = 'kasnak';
    part({
      id: 'klima-kompresoru',
      system: 'klima',
      variants: V.ICE,
      at,
      meshes: [pulleyMesh, mesh(S.merge(body), M.aluminyum), mesh(clutch, M.celikKoyu)],
      detach: [0.15, -0.3, -0.2],
      explode: [0.18, -0.2, -0.28],
    });
  }

  // ---------------------------------------------------------------- kondenser
  {
    const at = KONDENSER_YERI;
    const core = S.box(0.016, 0.352, 0.568);
    const metal = [];
    const n = 20;
    for (let i = 0; i < n; i++) {
      metal.push(S.xf(S.box(0.018, 0.0022, 0.57), { p: [0, -0.17 + (i * 0.34) / (n - 1), 0] })); // paralel akış boruları
    }
    for (const s of [-1, 1]) {
      metal.push(S.xf(S.cyl(0.0105, 0.0105, 0.375, 12), { p: [0, 0, s * 0.289] })); // toplayıcı tüp
      metal.push(S.xf(S.box(0.018, 0.006, 0.572), { p: [0, s * 0.178, 0] })); // üst/alt sac
    }
    // kurutucu şişe (sol toplayıcı üzerinde)
    metal.push(S.xf(S.cyl(0.021, 0.021, 0.2, 18), { p: [0.0, -0.045, 0.325] }));
    metal.push(S.xf(S.sphere(0.021, 14, 8), { p: [0, 0.055, 0.325], s: [1, 0.5, 1] }));
    // bağlantı blokları: giriş sağ üst, çıkış sol alt
    metal.push(S.xf(S.box(0.026, 0.026, 0.026), { p: [0.0, 0.14, -0.304] }));
    metal.push(S.xf(S.box(0.026, 0.026, 0.026), { p: [0.0, -0.15, 0.325] }));
    // radyatör ön yüzüne dayanan montaj kulakları
    for (const s of [-1, 1]) metal.push(S.xf(S.box(0.016, 0.03, 0.01), { p: [0.0, s * 0.195, 0.0] }));
    part({
      id: 'kondenser',
      system: 'klima',
      variants: V.ALL,
      at,
      meshes: [mesh(core, M.celikKoyu), mesh(S.merge(metal), M.aluminyum)],
      detach: [0.45, 0, 0],
      explode: [0.55, 0, 0],
    });
  }

  // ---------------------------------------------------------------- HVAC kutusu
  // Yerel +x ileri (yangın duvarı), +z sürücü. Körük yolcu tarafında (z<0).
  {
    const at = HVAC_YERI;
    const shell = [];
    // arka (kabin) ve ön (yangın duvarı) yarı kabuk; ikisinin arası evaporatörün göründüğü derzdir
    shell.push(S.xf(S.roundedBox(0.12, 0.22, 0.46, 0.014, 2), { p: [-0.14, 0, 0.0] }));
    shell.push(S.xf(S.roundedBox(0.12, 0.22, 0.46, 0.014, 2), { p: [0.14, 0, 0.0] }));
    // hava kanalları (ayak, orta ve cam)
    shell.push(S.xf(S.box(0.1, 0.04, 0.26), { p: [-0.15, 0.13, 0.0] }));
    shell.push(S.xf(S.box(0.1, 0.05, 0.04), { p: [-0.15, -0.13, 0.07] }));
    shell.push(S.xf(S.box(0.1, 0.05, 0.04), { p: [-0.15, -0.13, -0.07] }));
    shell.push(S.xf(S.box(0.07, 0.07, 0.05), { p: [-0.21, 0.04, 0.0] }));
    // körük salyangozu (yolcu tarafı)
    shell.push(S.xf(S.cyl(0.095, 0.095, 0.12, 36, true), { r: [0, 0, PI2], p: [0.0, 0.0, -0.31] }));
    shell.push(S.xf(S.box(0.14, 0.12, 0.08), { p: [0, -0.1, -0.265], r: [0, 0, 0] }));
    // hava alma ağzı (dış hava/iç hava kapağı)
    shell.push(S.xf(S.cyl(0.05, 0.065, 0.06, 20), { p: [0.0, 0.1, -0.31] }));
    // kapak motorları (aktüatör)
    for (const [x, y, z] of [[-0.19, 0.11, 0.2], [0.15, -0.11, 0.2], [-0.19, -0.11, -0.19]]) {
      shell.push(S.xf(S.box(0.036, 0.024, 0.034), { p: [x, y, z] }));
    }
    // cıvata dişleri
    for (const sy of [-1, 1]) shell.push(S.xf(S.box(0.02, 0.03, 0.04), { p: [0.07, sy * 0.12, 0.22] }));
    const evap = [];
    // evaporatör ve ısıtıcı radyatör: iki yarı arasındaki dilimde görünen petekler
    const n = 22;
    for (let i = 0; i < n; i++) {
      const z = -0.17 + (i * 0.34) / (n - 1);
      evap.push(S.xf(S.box(0.052, 0.19, 0.0035), { p: [-0.05, 0, z] }));
    }
    for (let i = 0; i < 14; i++) {
      const z = -0.12 + (i * 0.24) / 13;
      evap.push(S.xf(S.box(0.026, 0.14, 0.003), { p: [0.05, -0.01, z] }));
    }
    // yangın duvarından geçen borular: soğutucu akışkan (alüminyum) ve ısıtıcı su hortumları
    evap.push(rod([0.07, 0.04, 0.2], [0.19, 0.06, 0.2], 0.0085));
    evap.push(rod([0.07, 0.0, 0.11], [0.19, 0.03, 0.11], 0.0125));
    evap.push(rod([0.08, -0.06, -0.1], [0.19, -0.06, -0.1], 0.01));
    evap.push(rod([0.08, -0.06, -0.14], [0.19, -0.06, -0.14], 0.01));
    const fan = [];
    // körük çarkı: salyangoz içinde (yerel, kutu dışı kısım görünür kalsın diye uç yüzey açık)
    fan.push(S.xf(S.cyl(0.07, 0.07, 0.06, 28, true), { r: [0, 0, PI2], p: [0.0, 0, -0.31] }));
    fan.push(S.xf(S.cyl(0.032, 0.032, 0.09, 18), { r: [0, 0, PI2], p: [0.0, 0, -0.31] }));
    for (let k = 0; k < 12; k++) {
      const a = (k * TAU) / 12;
      fan.push(S.xf(S.box(0.05, 0.014, 0.003), { r: [a, 0, 0], p: [0, Math.cos(a) * 0.052, -0.31 + Math.sin(a) * 0.052] }));
    }
    part({
      id: 'hvac-kutusu',
      system: 'klima',
      variants: V.ALL,
      at,
      meshes: [mesh(S.merge(shell), M.plastik), mesh(S.merge(evap), M.aluminyum), mesh(S.merge(fan), M.celikKoyu)],
      detach: [-0.35, -0.1, 0.0],
      explode: [-0.25, -0.1, 0.0],
    });
  }

  // ---------------------------------------------------------------- polen filtresi
  {
    const at = POLEN_YERI;
    const hous = [];
    hous.push(S.xf(S.box(0.26, 0.02, 0.2), { p: [0, -0.14, 0] })); // alt taban
    hous.push(S.xf(S.box(0.26, 0.2, 0.012), { p: [0, -0.05, 0.1] }));
    hous.push(S.xf(S.box(0.26, 0.2, 0.012), { p: [0, -0.05, -0.1] }));
    hous.push(S.xf(S.box(0.012, 0.2, 0.2), { p: [0.125, -0.05, 0] }));
    hous.push(S.xf(S.box(0.012, 0.2, 0.2), { p: [-0.125, -0.05, 0] }));
    // üstte çıkarılabilir kapak ve mandal
    hous.push(S.xf(S.roundedBox(0.27, 0.014, 0.21, 0.004, 1), { p: [0, 0.07, 0] }));
    for (const s of [-1, 1]) hous.push(S.xf(S.box(0.03, 0.02, 0.02), { p: [s * 0.1, 0.085, 0] }));
    // elemanın kıvrımlı (körük) profili: XZ düzleminde zikzak, Y yüksekliği
    const pts = [];
    const m = 14;
    const hw = 0.11;
    const hd = 0.085;
    for (let i = 0; i <= m; i++) pts.push([-hw + (i * 2 * hw) / m, i % 2 === 0 ? -hd : hd]);
    const back = [];
    for (let i = m; i >= 0; i--) back.push([-hw + (i * 2 * hw) / m, (i % 2 === 0 ? -hd : hd) + (i % 2 === 0 ? 0.004 : -0.004)]);
    const elem = S.xf(S.extrudeProfile([...pts, ...back], 0.19, { bevel: 0.0004, curveSegments: 1 }), { r: [PI2, 0, 0], p: [0, -0.05, 0] });
    const frame = [];
    frame.push(S.xf(S.box(0.236, 0.006, 0.19), { p: [0, 0.052, 0] }));
    frame.push(S.xf(S.box(0.236, 0.006, 0.19), { p: [0, -0.152, 0] }));
    part({
      id: 'polen-filtresi',
      system: 'klima',
      variants: V.ALL,
      at,
      meshes: [mesh(S.merge(hous), M.plastik), mesh(S.merge([elem, ...frame]), M.plastikAcik)],
      detach: [0.0, 0.3, -0.2],
      explode: [-0.1, 0.35, -0.3],
    });
  }

  // ---------------------------------------------------------------- klima boruları
  {
    const at = [1.45, 0.55, 0.0];
    const hot = [[1.745, 0.33, -0.235], [1.8, 0.42, -0.38], [1.95, 0.55, -0.39], [2.04, 0.62, -0.36], [2.075, 0.64, -0.31]]; // kompresör → kondenser
    const liquid = [
      [2.075, 0.35, 0.325], [2.0, 0.33, 0.4], [1.85, 0.35, 0.43], [1.6, 0.52, 0.41], [1.3, 0.6, 0.44], [1.1, 0.66, 0.42], [0.97, 0.66, 0.31], [0.93, 0.66, 0.2],
    ]; // kondenser → genleşme valfi
    const suction = [[0.93, 0.63, 0.11], [1.03, 0.74, 0.0], [1.12, 0.72, -0.28], [1.2, 0.66, -0.44], [1.45, 0.5, -0.46], [1.65, 0.34, -0.43], [1.75, 0.285, -0.3], [1.745, 0.275, -0.235]]; // evaporatör → kompresör
    const lines = S.merge([
      S.tube(rel(hot, at), 0.0075, { segments: 36, radial: 10 }),
      S.tube(rel(liquid, at), 0.0055, { segments: 56, radial: 10 }),
    ]);
    const expansion = S.merge([
      S.xf(S.box(0.03, 0.03, 0.05), { p: rel([[0.93, 0.645, 0.15]], at)[0] }), // genleşme valfi bloğu
      S.xf(S.cyl(0.012, 0.012, 0.03, 10), { p: rel([[0.93, 0.66, 0.2]], at)[0], r: [0, 0, PI2] }),
      // yangın duvarı geçiş lastiği
      S.xf(S.cyl(0.04, 0.04, 0.012, 20), { r: [0, 0, PI2], p: rel([[0.955, 0.645, 0.15]], at)[0] }),
      // pres kelepçeler
      ...[hot[2], liquid[3], liquid[4]].map((p) => S.xf(S.torus(0.0095, 0.002, 6, 14), { p: rel([p], at)[0] })),
    ]);
    const hose = S.merge([
      S.tube(rel(suction, at), 0.0165, { segments: 56, radial: 12 }),
      // iki ucundaki alüminyum kelepçe boncukları
      ...[suction[0], suction[7]].map((p) => S.xf(S.torus(0.017, 0.003, 6, 16), { p: rel([p], at)[0], r: [0, PI2, 0] })),
    ]);
    // servis portları: alçak basınç (mavi), yüksek basınç (kırmızı)
    const lowCap = S.merge([S.xf(S.cyl(0.0075, 0.0075, 0.025, 10), { p: rel([[1.12, 0.745, -0.2]], at)[0] })]);
    const highCap = S.merge([S.xf(S.cyl(0.0075, 0.0075, 0.025, 10), { p: rel([[1.58, 0.58, 0.405]], at)[0] })]);
    part({
      id: 'klima-borulari',
      system: 'klima',
      variants: V.ALL,
      at,
      meshes: [mesh(lines, M.aluminyum), mesh(S.merge([expansion]), M.celik), mesh(hose, M.kaucuk), mesh(lowCap, M.mavi), mesh(highCap, M.kirmizi)],
      detach: [0, 0.4, 0],
      explode: [0.25, 0.3, 0.1],
    });
  }
}
