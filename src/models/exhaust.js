/**
 * Egzoz hattı (içten yanmalı türler): katalitik konvertör, lambda sondaları, boru hattı,
 * orta ve arka susturucu, ısı kalkanı.
 * Katalizör manifoldun çıkış flanşının hemen arkasındadır (KATALIZOR_YERI). Dizelde DOC/DPF
 * kutusu (diesel.js) aynı bölgeyi kullanır; hat her iki durumda da [1.05, 0.22, 0.06] noktasında
 * (yangın duvarının önü, taban altı) başlar.
 * Hat tünelin altından düz geçer (x 0.3–0.7: dizelde SCR kutusu bu düz bölüme oturur),
 * orta susturucudan sonra arka susturucuya, oradan sağ arkadaki egzoz ucuna gider.
 */
import { Vector3, Quaternion } from 'three';

const PI2 = Math.PI / 2;

/** Katalitik konvertör gövdesinin merkezi (eksen X). Manifold flanşı x=1.27'dedir. */
export const KATALIZOR_YERI = [1.16, 0.52, -0.1];
const HAT_BASI = [1.05, 0.22, 0.06]; // konvertör/DPF çıkış borusunun taban altındaki ucu

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;
  const rel = (pts, c) => pts.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
  const toX = (g) => S.xf(g, { r: [0, 0, -PI2] }); // lathe ekseni Y → +X
  const hexAt = (r, h, p, rot = [0, 0, 0]) => S.xf(S.cyl(r, r, h, 6), { p, r: rot });
  /** x ekseninde, yanlardan ezilmiş (oval) gövde. */
  const oval = (profile, sy, sz, seg = 40) => S.xf(toX(S.lathe(profile, seg)), { s: [1, sy, sz] });

  // ---------------------------------------------------------------- katalitik konvertör
  {
    const at = KATALIZOR_YERI;
    const shell = [];
    // giriş konisi (manifold flanşına), gövde, çıkış konisi
    shell.push(
      toX(S.lathe([[0.026, -0.1], [0.034, -0.088], [0.052, -0.06], [0.06, -0.044], [0.06, 0.07], [0.052, 0.088], [0.034, 0.098], [0.026, 0.104]], 36)),
    );
    // ön ve arka tutma bantları (kaynak dikişi)
    for (const x of [-0.045, 0.065]) shell.push(S.xf(S.torus(0.061, 0.0024, 6, 36), { r: [0, PI2, 0], p: [x, 0, 0] }));
    // manifold flanşı (3 cıvata)
    const fl = S.xf(S.cyl(0.05, 0.05, 0.01, 6), { r: [0, 0, PI2], p: [0.105, 0, 0] });
    shell.push(fl);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3 + PI2;
      shell.push(hexAt(0.0065, 0.008, [0.094, Math.cos(a) * 0.04, Math.sin(a) * 0.04], [0, 0, PI2]));
    }
    // lambda sondası yuvaları (yaka kaynağı)
    shell.push(S.xf(S.cyl(0.013, 0.013, 0.012, 12), { p: [0.092, 0.037, 0], r: [0, 0, 0.35] }));
    // çıkış borusu: tabana, hat başına iner
    shell.push(
      S.tube(
        rel([[1.045, 0.52, -0.1], [1.015, 0.5, -0.085], [1.0, 0.4, -0.02], [1.015, 0.29, 0.04], [HAT_BASI[0], 0.23, HAT_BASI[2]]], at),
        0.025,
        { segments: 36, radial: 14 },
      ),
    );
    shell.push(S.xf(S.cyl(0.036, 0.036, 0.006, 6), { p: rel([[HAT_BASI[0], 0.222, HAT_BASI[2]]], at)[0] })); // hat flanşı
    // ısı kalkanı: gövdenin üstünü saran oluklu alüminyum sac
    const prof = [];
    const N = 18;
    for (let i = 0; i <= N; i++) {
      const t = -0.25 * Math.PI + (i / N) * 1.5 * Math.PI; // yan - üst - yan
      prof.push([Math.cos(t) * 0.0735, Math.sin(t) * 0.0735]);
    }
    for (let i = N; i >= 0; i--) {
      const t = -0.25 * Math.PI + (i / N) * 1.5 * Math.PI;
      prof.push([Math.cos(t) * 0.071, Math.sin(t) * 0.071]);
    }
    const shieldG = S.xf(S.extrudeProfile(prof, 0.1, { bevel: 0.0004, curveSegments: 1 }), { r: [0, PI2, 0], p: [0.012, 0, 0] });
    const shield = [shieldG];
    for (const x of [-0.025, 0.012, 0.05]) shield.push(S.xf(S.torus(0.0735, 0.002, 5, 24, 1.1), { r: [0, PI2, 0], p: [x, 0, 0] }));
    part({
      id: 'katalitik-konvertor',
      system: 'egzoz',
      variants: V.PETROL,
      at,
      group: 'egzoz-hatti-takimi',
      meshes: [mesh(S.merge(shell), M.celik), mesh(S.merge(shield), M.aluminyum)],
      detach: [0, -0.5, 0.1],
      explode: [-0.2, -0.1, 0.2],
    });
  }

  // ---------------------------------------------------------------- lambda sondası (ortak model)
  // Yerel +Y: sondanın dışarı baktığı eksen; y=0 boru yüzeyi, ucu y<0 ile boruya girer.
  const lambda = (id, at, rot, wireDir, exp) => {
    const body = S.merge([
      S.xf(S.lathe([[0, -0.03], [0.005, -0.03], [0.007, -0.022], [0.007, 0.0], [0, 0.0]], 12)), // seramik uç
      S.xf(S.cyl(0.0085, 0.0085, 0.024, 14), { p: [0, -0.014, 0] }), // delikli koruma tüpü
      hexAt(0.0125, 0.008, [0, 0.014, 0]), // 22 mm altıgen
      S.xf(S.cyl(0.0095, 0.0095, 0.012, 14), { p: [0, 0.004, 0] }), // diş kısmı
      S.xf(S.cyl(0.0075, 0.0075, 0.04, 12), { p: [0, 0.038, 0] }), // gövde
      S.xf(S.cyl(0.009, 0.0075, 0.008, 12), { p: [0, 0.062, 0] }),
    ]);
    const wire = S.merge([
      S.tube([[0, 0.066, 0], [wireDir[0] * 0.015, 0.09, wireDir[2] * 0.015], [wireDir[0] * 0.05, 0.1, wireDir[2] * 0.05], [wireDir[0] * 0.095, 0.085, wireDir[2] * 0.095]], 0.0028, { segments: 18, radial: 6 }),
      S.xf(S.box(0.022, 0.014, 0.014), { p: [wireDir[0] * 0.105, 0.083, wireDir[2] * 0.105] }), // soket
    ]);
    part({
      id,
      info: 'lambda-sondasi',
      system: 'egzoz',
      variants: V.ICE,
      at,
      rot,
      group: 'egzoz-hatti-takimi',
      meshes: [mesh(body, M.celik), mesh(wire, M.kaucuk)],
      detach: [0, 0.35, 0],
      explode: exp,
    });
  };
  lambda('lambda-sondasi-on', [1.25, 0.56, -0.1], [0, 0, -0.35], [1, 0, 0], [0.15, 0.3, -0.15]);
  lambda('lambda-sondasi-arka', [1.026, 0.4, -0.02], [0, 0, -1.2], [0, 0, 1], [-0.2, 0.15, 0.25]);

  // ---------------------------------------------------------------- egzoz hattı
  {
    const at = [0.0, 0.22, 0.0];
    const a = [[1.05, 0.22, 0.06], [1.0, 0.22, 0.05], [0.95, 0.22, 0.033], [0.93, 0.22, 0.02]];
    const b = [[0.79, 0.22, 0.02], [0.74, 0.22, 0.01], [0.68, 0.22, 0.0], [0.45, 0.22, 0.0], [0.2, 0.22, 0.0], [0.04, 0.22, 0.0]];
    const c = [
      [-0.54, 0.2, 0.0], [-0.65, 0.19, 0.0], [-0.8, 0.17, 0.0], [-1.0, 0.17, -0.01], [-1.2, 0.18, -0.06], [-1.4, 0.21, -0.16],
      [-1.55, 0.25, -0.24], [-1.66, 0.275, -0.29], [-1.72, 0.28, -0.3],
    ];
    const pipe = S.merge([
      S.tube(rel(a, at), 0.025, { segments: 12, radial: 14 }),
      S.tube(rel(b, at), 0.025, { segments: 30, radial: 14 }),
      S.tube(rel(c, at), 0.025, { segments: 56, radial: 14 }),
      // flanş çifti (katalizör çıkışı) ve flex bağlantı kelepçeleri
      S.xf(S.cyl(0.04, 0.04, 0.008, 6), { p: rel([[1.05, 0.22, 0.06]], at)[0] }),
      S.xf(S.torus(0.032, 0.003, 6, 20), { r: [0, PI2, 0], p: rel([[0.93, 0.22, 0.02]], at)[0] }),
      S.xf(S.torus(0.032, 0.003, 6, 20), { r: [0, PI2, 0], p: rel([[0.79, 0.22, 0.02]], at)[0] }),
    ]);
    // esnek (körüklü, örgülü) bağlantı: motor titreşimini boruya geçirmez
    const bel = [[0.032, -0.07]];
    for (let i = 0; i < 8; i++) {
      const y0 = -0.07 + i * 0.0175;
      bel.push([0.0385, y0 + 0.00875], [0.032, y0 + 0.0175]);
    }
    bel.push([0.0, 0.07]);
    const flex = S.xf(toX(S.lathe(bel, 24)), { p: rel([[0.86, 0.22, 0.02]], at)[0] });
    // kauçuk askılar: zemine bağlı çubuk + kauçuk halka
    const hangers = [];
    for (const [x, y, z] of [[0.25, 0.22, 0.0], [-0.75, 0.17, 0.0], [-1.6, 0.265, -0.265]]) {
      const p = rel([[x, y, z]], at)[0];
      hangers.push(S.xf(S.cyl(0.011, 0.011, 0.03, 12), { p: [p[0], p[1] + 0.04, p[2]] }));
      hangers.push(S.xf(S.torus(0.026, 0.004, 6, 18), { p: [p[0], p[1], p[2]], r: [PI2, 0, 0] }));
      hangers.push(S.xf(S.cyl(0.0035, 0.0035, 0.04, 6), { p: [p[0], p[1] + 0.065, p[2]] }));
    }
    part({
      id: 'egzoz-hatti',
      system: 'egzoz',
      variants: V.ICE,
      at,
      group: 'egzoz-hatti-takimi',
      meshes: [mesh(pipe, M.celik), mesh(flex, M.celikKoyu), mesh(S.merge(hangers), M.kaucuk)],
      detach: [0, -0.4, 0],
      explode: [0, -0.35, 0],
    });
  }

  // ---------------------------------------------------------------- orta susturucu
  {
    const at = D.ortaSusturucu;
    const shell = [[0, -0.255], [0.058, -0.25], [0.074, -0.235], [0.078, -0.2], [0.078, 0.2], [0.074, 0.235], [0.058, 0.25], [0, 0.255]];
    const body = oval(shell, 0.72, 1.35, 40);
    // dış kaynak dikişleri
    const seams = [-0.12, 0, 0.12].map((x) => S.xf(S.torus(0.0795, 0.0017, 5, 36), { r: [0, PI2, 0], p: [x, 0, 0], s: [1, 0.72, 1.35] }));
    const inner = [
      S.xf(S.cyl(0.028, 0.028, 0.08, 14), { r: [0, 0, PI2], p: [0.27, 0, 0] }),
      S.xf(S.cyl(0.028, 0.028, 0.08, 14), { r: [0, 0, PI2], p: [-0.27, 0, 0] }),
      S.xf(S.box(0.1, 0.012, 0.03), { p: [0.0, -0.075, 0.085] }), // askı kulağı
      S.xf(S.box(0.1, 0.012, 0.03), { p: [0.0, -0.075, -0.085] }),
    ];
    part({
      id: 'orta-susturucu',
      system: 'egzoz',
      variants: V.ICE,
      at,
      group: 'egzoz-hatti-takimi',
      meshes: [mesh(S.merge([body, ...seams]), M.celik), mesh(S.merge(inner), M.celikKoyu)],
      detach: [0, -0.5, 0],
      explode: [0, -0.5, 0],
    });
  }

  // ---------------------------------------------------------------- arka susturucu
  {
    const at = D.arkaSusturucu;
    const shell = [[0, -0.255], [0.07, -0.248], [0.092, -0.23], [0.096, -0.19], [0.096, 0.19], [0.092, 0.23], [0.07, 0.248], [0, 0.255]];
    const body = oval(shell, 0.75, 1.3, 44);
    const seams = [-0.1, 0.1].map((x) => S.xf(S.torus(0.0975, 0.0018, 5, 40), { r: [0, PI2, 0], p: [x, 0, 0], s: [1, 0.75, 1.3] }));
    const neck = S.xf(S.cyl(0.028, 0.028, 0.08, 14), { r: [0, 0, PI2], p: [0.27, 0, 0] });
    const lugs = [-0.09, 0.09].map((z) => S.xf(S.box(0.12, 0.012, 0.03), { p: [0.0, -0.085, z * 1.3] }));
    const tailPts = rel([[-2.18, 0.27, -0.36], [-2.19, 0.27, -0.43], [-2.206, 0.27, -0.48], [-2.225, 0.27, -0.512]], at);
    const tail = S.tube(tailPts, 0.0255, { segments: 24, radial: 14 });
    // egzoz ucu: D.egzozUcu merkezinde, hafif dışa açılı krom boru
    const dir = new Vector3(-1, 0, -0.25).normalize();
    const tipCenter = rel([D.egzozUcu], at)[0];
    const tipG = S.merge([
      S.xf(S.lathe([[0.03, -0.035], [0.032, -0.032], [0.0345, -0.024], [0.0345, 0.03], [0.0325, 0.035], [0.0305, 0.033], [0.0305, -0.03]], 28), {}),
      S.xf(S.cyl(0.0345, 0.0345, 0.006, 28, true), { p: [0, 0.0, 0] }),
    ]);
    tipG.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir));
    tipG.translate(...tipCenter);
    const tip = mesh(tipG, M.krom);
    tip.name = 'egzoz-ucu';
    part({
      id: 'arka-susturucu',
      system: 'egzoz',
      variants: V.ICE,
      at,
      group: 'egzoz-hatti-takimi',
      meshes: [mesh(S.merge([body, ...seams, ...lugs]), M.celik), mesh(S.merge([neck, tail]), M.celikKoyu), tip],
      detach: [-0.1, -0.5, 0],
      explode: [-0.4, -0.5, -0.1],
    });
  }

  // ---------------------------------------------------------------- tünel ısı kalkanı
  {
    const at = [0.35, 0.22, 0.0];
    const R0 = 0.093;
    const R1 = 0.0955;
    const outer = [];
    const inner = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI; // 0..π: z=+R → z=-R, üstten geçer
      outer.push([Math.cos(a) * R1, Math.sin(a) * R1]);
      inner.push([Math.cos(a) * R0, Math.sin(a) * R0]);
    }
    const prof = [...outer, ...inner.reverse()];
    const arch = S.xf(S.extrudeProfile(prof, 0.62, { bevel: 0.0003, curveSegments: 1 }), { r: [0, PI2, 0] });
    // profil XY düzleminde (x=z, y=y); döndürünce x ekseni uzunluk, z ekseni enine olur
    const parts = [arch];
    // oluk kabartmaları
    for (let k = -3; k <= 3; k++) parts.push(S.xf(S.torus(0.0965, 0.0022, 5, 20, Math.PI), { r: [0, PI2, 0], p: [k * 0.075, 0, 0] }));
    for (const x of [-0.29, 0.29]) {
      for (const s of [-1, 1]) parts.push(S.xf(S.box(0.03, 0.002, 0.026), { p: [x, 0, s * 0.108] })); // cıvata kulakları
    }
    part({
      id: 'isi-kalkani',
      system: 'egzoz',
      variants: V.ICE,
      at,
      group: 'egzoz-hatti-takimi',
      meshes: [mesh(S.merge(parts), M.aluminyum)],
      detach: [0, 0.35, 0],
      explode: [0, 0.4, 0],
    });
  }
}
