/**
 * Dizel sistemleri: common rail yakıt enjeksiyonu, kızdırma bujileri, turboşarj ve ara soğutucu,
 * EGR, vakum pompası, su ayırıcılı yakıt filtresi ve egzoz arıtma (DOC, DPF, SCR + AdBlue,
 * NOx sensörleri). Hepsi yalnızca `dizel` türünde bulunur.
 *
 * Motor enine: krank x=1.48, silindirler Z boyunca (D.silindirZ), emme tarafı +X (öne),
 * egzoz manifoldu çıkışı D.egzozManifoldCikisi (yangın duvarına bakar). Turbo bu çıkışa
 * cıvatalanır; DOC/DPF gövdesi benzinli katalizörün yerinde, turbonun hemen arkasında durur.
 */
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

// ---- Yerel bağlantı noktaları (dims.js'te karşılığı yok; rapora yazıldı) ----
const HP_POMPA = [1.64, 0.52, -0.28]; // yüksek basınç pompası gövde merkezi, eksen Z, triger tarafı
const TRIGER_Z = -0.338; // pompa dişlisinin triger kayışı düzlemi (V kayışının içinde)
const RAIL = [1.635, 0.81, -0.105]; // common rail merkezi, eksen Z, emme tarafında kapağın yanında
const ENJ_X = 1.5; // enjektör ekseni (silindir ekseninin 2 cm önü)
const ENJ_Y = 0.78; // enjektör gövde merkezi; uç 0.70, üst 0.865
const TURBO = [1.18, 0.457, -0.12]; // turbo yatak gövdesi merkezi, mil ekseni Z
const DOC_DPF = [1.03, 0.06]; // tek gövdeli DOC + DPF dikey ekseni (x, z)
const SCR = [0.5, 0.22, 0.0]; // tünel borusu üzerinde SCR kutusu, eksen X
const ADBLUE_DOZAJ = [0.745, 0.255, 0.0]; // enjektörün boru üzerindeki göbeği
const NOX_ON = [0.865, 0.245, -0.01];
const NOX_ARKA = [0.24, 0.245, 0.0];
const ADBLUE_DEPO = [-1.86, 0.27, 0.5]; // sol arka taban altı, LPG tankı (stepne yuvası) dışında
const INTERCOOLER = [2.11, 0.21, 0.0]; // radyatörün önünde ve altında, tampon arkası
const EGR_VALF = [1.66, 0.73, 0.15]; // emme manifoldunun sol ucundaki hava girişi / EGR karışımı
const EGR_SOGUTUCU = [1.24, 0.72, 0.06]; // egzoz tarafında, eksen Z
const VAKUM_POMPA = [1.42, 0.78, 0.125]; // silindir kapağının sol ucu, egzoz eksantriğinden tahrikli
const SERVO_GIRIS = [1.11, 0.84, 0.38]; // fren servosu çek valfi (D.frenMerkezi önü)
const YAKIT_FILTRE = [1.84, 0.56, -0.44]; // motor bölmesi sağ ön

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Dünya koordinatlı noktaları parça köküne göre yerelleştirir. */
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

/** a → b arasında silindir (r0 a ucunda, r1 b ucunda). */
function rod(ctx, a, b, r0, r1 = r0, seg = 12) {
  const d = sub(b, a);
  const len = Math.hypot(...d);
  return ctx.S.xf(ctx.S.cyl(r1, r0, len, seg), {
    r: alignY(ctx.THREE, d),
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
  });
}

/** Altıgen somun / cıvata başı, eksen dir. */
const hex = (ctx, p, dir, r, h) => ctx.S.xf(ctx.S.cyl(r, r, h, 6), { r: alignY(ctx.THREE, dir), p });

/** Eksen Y olan profili Z eksenine çevirir (+Y → +Z). */
const toZ = (S, g, p = [0, 0, 0]) => S.xf(g, { r: [HALF, 0, 0], p });
/** Eksen Y olan profili X eksenine çevirir (+Y → +X). */
const toX = (S, g, p = [0, 0, 0]) => S.xf(g, { r: [0, 0, -HALF], p });

/**
 * Turbo salyangozu (volüt): mil ekseni Z, XY düzleminde genişleyen sarmal boru.
 * dir=+1 saat yönü tersi, -1 saat yönü. Büyük uç θ=end'de, teğeti (−sin, dir·cos).
 * Dış yüz normalinin dışa bakması için kesit çemberinin yönü k = −dir seçilir.
 */
function volute(S, { hub, t0, t1, span, end, dir, z }) {
  const k = -dir;
  return S.patch(
    (u, v, p) => {
      const th = end - span + u * span;
      const t = t0 + (t1 - t0) * u;
      const rr = hub + t + t * Math.cos(v);
      p.set(Math.cos(th) * rr, dir * Math.sin(th) * rr, z + k * t * Math.sin(v));
    },
    [0, 1],
    [0, TAU],
    48,
    14,
  );
}

/** Dişli kasnak etrafında üç kulaklı bağlantı flanşı (eksen Z). */
function earFlange(S, rBase, rEar, thick, phase = 0) {
  const pts = [];
  const n = 72;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const c = Math.max(0, Math.cos(3 * (a - phase)));
    pts.push([Math.cos(a) * (rBase + rEar * c ** 6), Math.sin(a) * (rBase + rEar * c ** 6)]);
  }
  return S.extrudeProfile(pts, thick, { bevel: 0.001 });
}

export function build(ctx) {
  const { S, M, D, THREE, mesh, part } = ctx;
  const DZ = ['dizel'];
  const TAKIM = 'dizel-enjeksiyon-takimi';

  // =========================== YÜKSEK BASINÇ POMPASI ===========================
  {
    const at = HP_POMPA;
    const body = toZ(
      S,
      S.lathe(
        [
          [0, -0.044],
          [0.03, -0.044],
          [0.03, -0.04],
          [0.044, -0.038],
          [0.046, -0.03],
          [0.046, 0.03],
          [0.043, 0.036],
          [0.036, 0.04],
          [0.036, 0.058],
          [0.03, 0.062],
          [0, 0.062],
        ],
        36,
      ),
    );
    const flange = S.xf(earFlange(S, 0.05, 0.016, 0.008, Math.PI / 6), { p: [0, 0, -0.034] });
    const head = S.merge([
      rod(ctx, [0, 0.03, 0.012], [0, 0.074, 0.012], 0.019, 0.017, 20), // radyal piston başı
      rod(ctx, [0.03, 0, 0.022], [0.058, 0, 0.022], 0.011, 0.011, 16), // giriş gövdesi
    ]);
    const steel = S.merge([
      S.xf(S.gear({ teeth: 22, module: 0.0045, width: 0.022, bore: 0.008 }), { p: [0, 0, TRIGER_Z - at[2]] }),
      hex(ctx, [0, 0, TRIGER_Z - at[2] - 0.016], [0, 0, 1], 0.012, 0.01), // dişli somunu
      hex(ctx, [0, 0.082, 0.012], [0, 1, 0], 0.009, 0.014), // çıkış rakoru
      hex(ctx, [0.064, 0, 0.022], [1, 0, 0], 0.008, 0.012), // giriş rakoru
      rod(ctx, [0, 0, 0.062], [0, 0, 0.088], 0.015, 0.014, 20), // debi ayar valfi (solenoid)
      S.xf(S.roundedBox(0.016, 0.02, 0.012, 0.003), { p: [0, 0.02, 0.08] }), // valf soketi
      ...[0, 1, 2].map((k) => {
        const a = Math.PI / 6 + (k * TAU) / 3;
        return hex(ctx, [Math.cos(a) * 0.058, Math.sin(a) * 0.058, -0.026], [0, 0, 1], 0.0065, 0.007);
      }),
    ]);
    part({
      id: 'yuksek-basinc-pompasi',
      system: 'dizel',
      variants: DZ,
      at,
      meshes: [mesh(S.merge([body, flange, head]), M.dokum), mesh(steel, M.celikKoyu)],
      detach: [0.35, 0.3, 0],
      explode: [0.3, 0.25, -0.25],
      group: TAKIM,
    });
  }

  // ================================ COMMON RAIL ================================
  {
    const at = RAIL;
    const geos = [
      toZ(
        S,
        S.lathe(
          [
            [0, -0.2],
            [0.011, -0.2],
            [0.014, -0.196],
            [0.014, 0.196],
            [0.011, 0.2],
            [0, 0.2],
          ],
          20,
        ),
      ),
      // basınç sensörü (sol uç) ve basınç sınırlama valfi (sağ uç)
      hex(ctx, [0, 0, 0.207], [0, 0, 1], 0.013, 0.012),
      rod(ctx, [0, 0, 0.213], [0, 0, 0.24], 0.01, 0.009, 16),
      S.xf(S.roundedBox(0.018, 0.016, 0.014, 0.003), { p: [0, 0.006, 0.245] }),
      hex(ctx, [0, 0, -0.207], [0, 0, 1], 0.013, 0.012),
      rod(ctx, [0, 0, -0.213], [0, 0, -0.245], 0.011, 0.01, 16),
      rod(ctx, [0, 0, -0.232], [0, 0.022, -0.232], 0.004, 0.004, 8), // sızıntı/dönüş çıkışı
      // pompa girişi
      rod(ctx, [0, 0, -0.17], [0.024, 0, -0.17], 0.008, 0.008, 12),
      hex(ctx, [0.026, 0, -0.17], [1, 0, 0], 0.0085, 0.01),
    ];
    // bağlantı kulakları (silindir kapağına)
    for (const z of [-0.09, 0.09]) {
      geos.push(S.xf(S.box(0.012, 0.04, 0.018), { p: [-0.012, -0.024, z] }));
      geos.push(hex(ctx, [-0.012, -0.03, z], [1, 0, 0], 0.0065, 0.024));
    }
    // her silindire çıkış rakoru + yüksek basınç borusu
    for (const zi of D.silindirZ) {
      const zl = zi - at[2];
      geos.push(rod(ctx, [0, 0, zl], [-0.022, 0.009, zl], 0.008, 0.007, 12));
      geos.push(hex(ctx, [-0.024, 0.01, zl], [-1, 0.4, 0], 0.0085, 0.01));
      geos.push(
        S.tube(
          rel(at, [
            [1.611, 0.82, zi],
            [1.588, 0.842, zi],
            [1.556, 0.853, zi],
            [1.531, 0.846, zi],
            [1.524, 0.835, zi],
          ]),
          0.003,
          { segments: 16, radial: 6 },
        ),
      );
    }
    // pompadan raile besleme borusu (alternatörün önünden dolanır)
    geos.push(
      S.tube(
        rel(at, [
          [1.64, 0.607, -0.268],
          [1.66, 0.627, -0.27],
          [1.705, 0.655, -0.268],
          [1.712, 0.75, -0.272],
          [1.69, 0.8, -0.275],
          [1.663, 0.81, -0.275],
        ]),
        0.0035,
        { segments: 36, radial: 6 },
      ),
    );
    part({
      id: 'common-rail',
      system: 'dizel',
      variants: DZ,
      at,
      meshes: [mesh(S.merge(geos), M.celik)],
      detach: [0.1, 0.45, 0],
      explode: [0.15, 0.45, 0],
      group: TAKIM,
    });
  }

  // ============================ DİZEL ENJEKTÖRLERİ ============================
  {
    const bodyGeo = S.lathe(
      [
        [0, -0.082],
        [0.0025, -0.08],
        [0.0045, -0.072],
        [0.0045, -0.05],
        [0.0075, -0.048],
        [0.0085, -0.03],
        [0.0105, -0.028],
        [0.0105, -0.016],
        [0.0125, -0.014],
        [0.0125, 0.008],
        [0.011, 0.01],
        [0.011, 0.05],
        [0.0135, 0.052],
        [0.0135, 0.07],
        [0.011, 0.075],
        [0, 0.075],
      ],
      20,
    );
    const steelGeo = S.merge([
      bodyGeo,
      rod(ctx, [0.01, 0.055, 0], [0.024, 0.055, 0], 0.0055, 0.0055, 10), // yakıt girişi
      hex(ctx, [0.022, 0.055, 0], [1, 0, 0], 0.0075, 0.008),
      rod(ctx, [-0.009, 0.072, 0], [-0.014, 0.078, 0], 0.0025, 0.0025, 8), // dönüş memesi
    ]);
    const n = D.silindirZ.length;
    D.silindirZ.forEach((zi, i) => {
      const at = [ENJ_X, ENJ_Y, zi];
      const plastic = [S.xf(S.roundedBox(0.02, 0.014, 0.026, 0.003), { p: [0.003, 0.082, 0] })];
      // sızıntı (dönüş) hattı: her enjektör bir öncekinin dönüşüne bağlanır, 1. silindir hattı dışarı alır
      if (i > 0) {
        const dz = D.silindirZ[i - 1] - zi;
        plastic.push(
          S.tube(
            [
              [-0.014, 0.078, 0],
              [-0.016, 0.088, dz * 0.25],
              [-0.016, 0.092, dz * 0.5],
              [-0.016, 0.088, dz * 0.75],
              [-0.014, 0.078, dz],
            ],
            0.0028,
            { segments: 16, radial: 6 },
          ),
        );
      } else {
        plastic.push(
          S.tube(
            [
              [-0.014, 0.078, 0],
              [-0.018, 0.09, -0.03],
              [-0.03, 0.075, -0.07],
              [-0.04, 0.03, -0.095],
            ],
            0.0028,
            { segments: 16, radial: 6 },
          ),
        );
      }
      part({
        id: `dizel-enjektoru-${i + 1}`,
        info: 'dizel-enjektoru',
        system: 'dizel',
        variants: DZ,
        at,
        meshes: [mesh(steelGeo, M.celik), mesh(S.merge(plastic), M.plastik)],
        detach: [0, 0.5, 0],
        explode: [0, 0.55, (i - (n - 1) / 2) * 0.03],
        group: TAKIM,
      });
    });
  }

  // ============================ KIZDIRMA BUJİLERİ ============================
  {
    D.silindirZ.forEach((zi, i) => {
      const tip = [1.515, 0.655, zi + 0.012];
      const term = [1.625, 0.69, zi + 0.042];
      const dir = sub(term, tip);
      const L = Math.hypot(...dir);
      const h = L / 2;
      const prof = [
        [0, 0],
        [0.0018, 0.0008],
        [0.0025, 0.004],
        [0.0025, 0.032],
        [0.0042, 0.035],
        [0.0048, 0.038],
        [0.0048, 0.086],
        [0.0042, 0.088],
        [0.004, 0.1],
        [0.0045, 0.1],
        [0.0045, 0.105],
        [0.0022, 0.106],
        [0.0022, L],
        [0, L],
      ].map(([r, s]) => [r, s - h]);
      const geo = S.merge([
        S.lathe(prof, 14),
        S.xf(S.cyl(0.0068, 0.0068, 0.01, 6), { p: [0, 0.093 - h, 0] }), // anahtar altıgeni
        S.xf(S.cyl(0.004, 0.004, 0.004, 6), { p: [0, L - 0.007 - h, 0] }), // terminal somunu
      ]);
      const u = dir.map((c) => c / L);
      part({
        id: `kizdirma-bujisi-${i + 1}`,
        info: 'kizdirma-bujisi',
        system: 'dizel',
        variants: DZ,
        at: [(tip[0] + term[0]) / 2, (tip[1] + term[1]) / 2, (tip[2] + term[2]) / 2],
        rot: alignY(THREE, dir),
        meshes: [mesh(geo, M.celik)],
        detach: [u[0] * 0.3, u[1] * 0.3 + 0.25, u[2] * 0.3],
        explode: [0.2, 0.3, 0],
      });
    });
  }

  // ================================ TURBOŞARJ ================================
  {
    const at = TURBO;
    const zT = 0.062; // türbin çarkı düzlemi (yerel)
    const zC = -0.075; // kompresör çarkı düzlemi (yerel)
    const outlet = sub(D.egzozManifoldCikisi, at); // manifold çıkış flanşı (yerel)
    // Türbin gövdesi (döküm): salyangoz + çark muhafazası + manifolda giden teğet giriş
    const turbine = S.merge([
      volute(S, { hub: 0.036, t0: 0.01, t1: 0.028, span: 1.8 * Math.PI, end: -HALF, dir: -1, z: zT }),
      toZ(
        S,
        S.lathe(
          [
            [0, 0.03],
            [0.034, 0.03],
            [0.04, 0.04],
            [0.042, 0.06],
            [0.04, 0.085],
            [0.036, 0.092],
            [0.036, 0.098],
            [0.045, 0.099],
            [0.045, 0.107],
            [0, 0.107],
          ],
          32,
        ),
      ),
      S.tube(
        [
          [0, 0.064, zT],
          [0.03, 0.064, zT - 0.003],
          [0.06, outlet[1], (zT + outlet[2]) / 2],
          [0.08, outlet[1], outlet[2]],
        ],
        0.026,
        { segments: 16, radial: 16 },
      ),
      S.xf(S.roundedBox(0.008, 0.075, 0.07, 0.008), { p: [0.083, outlet[1], outlet[2]] }),
      // değişken geometri ayar kolu (türbin arka yüzünde)
      S.xf(S.box(0.03, 0.006, 0.006), { p: [-0.045, 0.072, 0.028] }),
    ]);
    // Kompresör gövdesi (alüminyum): salyangoz + giriş ağzı + aşağı bakan çıkış + VGT vakum aktüatörü
    const compressor = S.merge([
      volute(S, { hub: 0.034, t0: 0.008, t1: 0.024, span: 1.8 * Math.PI, end: 0, dir: -1, z: zC }),
      toZ(
        S,
        S.lathe(
          [
            [0, -0.1],
            [0.012, -0.1],
            [0.026, -0.13],
            [0.03, -0.13],
            [0.034, -0.125],
            [0.034, -0.115],
            [0.03, -0.11],
            [0.03, -0.085],
            [0.036, -0.06],
            [0.05, -0.052],
            [0.05, -0.045],
            [0, -0.045],
          ],
          32,
        ),
      ),
      S.tube(
        [
          [0.058, 0, zC],
          [0.058, -0.03, zC],
          [0.058, -0.065, zC],
        ],
        0.024,
        { segments: 6, radial: 16 },
      ),
      S.xf(S.torus(0.025, 0.003, 6, 24), { r: [HALF, 0, 0], p: [0.058, -0.058, zC] }),
      // aktüatör: diyafram kabı + braket
      toZ(
        S,
        S.lathe(
          [
            [0, -0.0475],
            [0.026, -0.0475],
            [0.03, -0.042],
            [0.03, -0.018],
            [0.026, -0.0125],
            [0, -0.0125],
          ],
          24,
        ),
        [-0.06, 0.095, 0],
      ),
      S.xf(S.box(0.008, 0.035, 0.02), { p: [-0.05, 0.066, -0.045] }),
    ]);
    // Yatak gövdesi + yağ besleme/dönüş boruları + V-kelepçe + aktüatör çubuğu (çelik)
    const steel = S.merge([
      toZ(
        S,
        S.lathe(
          [
            [0, -0.043],
            [0.03, -0.043],
            [0.032, -0.035],
            [0.026, -0.025],
            [0.026, 0],
            [0.03, 0.01],
            [0.03, 0.022],
            [0.036, 0.028],
            [0.036, 0.032],
            [0, 0.032],
          ],
          28,
        ),
      ),
      rod(ctx, [0, 0.024, -0.005], [0, 0.04, -0.005], 0.007, 0.007, 10),
      rod(ctx, [0, -0.024, -0.005], [0, -0.04, -0.005], 0.011, 0.011, 12),
      S.tube(
        [
          [0, 0.04, -0.005],
          [0, 0.075, -0.01],
          [0.02, 0.15, -0.07],
          [0.1, 0.225, -0.13],
          [0.16, 0.243, -0.14],
        ],
        0.004,
        { segments: 32, radial: 6 },
      ),
      S.tube(
        [
          [0, -0.04, -0.005],
          [0, -0.09, -0.01],
          [0.05, -0.18, -0.015],
          [0.13, -0.212, -0.02],
          [0.18, -0.212, -0.02],
        ],
        0.007,
        { segments: 32, radial: 8 },
      ),
      S.xf(S.torus(0.047, 0.004, 6, 32), { p: [0, 0, 0.103] }),
      rod(ctx, [-0.06, 0.095, -0.0125], [-0.06, 0.095, 0.028], 0.0025, 0.0025, 8),
      // flanş saplamaları
      ...[
        [0.03, 0.028],
        [0.03, -0.028],
        [-0.03, 0.028],
        [-0.03, -0.028],
      ].map(([dy, dz]) => hex(ctx, [0.075, outlet[1] + dy, outlet[2] + dz], [1, 0, 0], 0.0065, 0.008)),
    ]);
    part({
      id: 'turbosarj',
      system: 'dizel',
      variants: DZ,
      at,
      meshes: [mesh(turbine, M.dokum), mesh(compressor, M.aluminyum), mesh(steel, M.celik)],
      detach: [-0.15, 0.55, 0],
      explode: [-0.3, 0.2, -0.15],
    });
  }

  // ======================== ARA SOĞUTUCU (INTERCOOLER) ========================
  {
    const at = INTERCOOLER;
    const al = [S.box(0.046, 0.12, 0.56)];
    for (let j = 0; j < 10; j++) al.push(S.xf(S.box(0.052, 0.0035, 0.56), { p: [0, -0.054 + j * 0.012, 0] }));
    for (const s of [-1, 1]) {
      al.push(S.xf(S.roundedBox(0.07, 0.15, 0.07, 0.015), { p: [-0.006, 0, s * 0.315] }));
      al.push(rod(ctx, [-0.03, 0, s * 0.34], [-0.075, 0, s * 0.34], 0.028, 0.028, 20));
      al.push(S.xf(S.torus(0.029, 0.003, 6, 24), { r: [0, HALF, 0], p: [-0.066, 0, s * 0.34] }));
      al.push(S.xf(S.box(0.02, 0.03, 0.012), { p: [0.0, 0.088, s * 0.31] })); // bağlantı kulağı
    }
    const hoses = S.merge([
      S.tube(
        rel(at, [
          [1.238, 0.392, -0.195],
          [1.24, 0.33, -0.2],
          [1.25, 0.24, -0.25],
          [1.33, 0.19, -0.34],
          [1.55, 0.175, -0.41],
          [1.8, 0.18, -0.42],
          [1.98, 0.2, -0.37],
          [2.035, 0.21, -0.34],
        ]),
        0.027,
        { segments: 80, radial: 14 },
      ),
      S.tube(
        rel(at, [
          [2.035, 0.21, 0.34],
          [1.98, 0.22, 0.37],
          [1.88, 0.33, 0.37],
          [1.83, 0.55, 0.3],
          [1.78, 0.69, 0.19],
          [1.725, 0.73, 0.15],
        ]),
        0.027,
        { segments: 64, radial: 14 },
      ),
    ]);
    part({
      id: 'intercooler',
      system: 'dizel',
      variants: DZ,
      at,
      meshes: [mesh(S.merge(al), M.aluminyum), mesh(hoses, M.kaucuk)],
      detach: [0.45, -0.2, 0],
      explode: [0.45, -0.1, 0],
    });
  }

  // ================================ EGR VALFİ ================================
  {
    const at = EGR_VALF;
    const al = S.merge([
      S.roundedBox(0.06, 0.065, 0.06, 0.008),
      rod(ctx, [0.03, 0, 0], [0.065, 0, 0], 0.026, 0.026, 20), // şarj havası girişi
      S.xf(S.torus(0.027, 0.003, 6, 24), { r: [0, HALF, 0], p: [0.058, 0, 0] }),
      rod(ctx, [0, 0, -0.03], [0, 0, -0.055], 0.026, 0.026, 20), // manifolda çıkış
      S.xf(S.roundedBox(0.07, 0.07, 0.008, 0.004), { p: [0, 0, -0.058] }),
      rod(ctx, [-0.03, 0.005, 0], [-0.05, 0.005, 0], 0.016, 0.016, 16), // egzoz gazı girişi
      S.xf(S.roundedBox(0.006, 0.045, 0.045, 0.004), { p: [-0.048, 0.005, 0] }),
    ]);
    const act = S.merge([
      rod(ctx, [0, 0.033, 0.005], [0, 0.075, 0.005], 0.022, 0.022, 24), // elektrik motoru
      S.xf(S.roundedBox(0.02, 0.016, 0.016, 0.003), { p: [0.02, 0.06, 0.005] }), // soket
    ]);
    part({
      id: 'egr-valfi',
      system: 'dizel',
      variants: DZ,
      at,
      meshes: [mesh(al, M.aluminyum), mesh(act, M.plastik)],
      detach: [0, 0.45, 0],
      explode: [0.2, 0.4, 0.2],
    });
  }

  // ============================== EGR SOĞUTUCUSU ==============================
  {
    const at = EGR_SOGUTUCU;
    const steel = S.merge([
      toZ(S, S.ribbedCylinder({ r: 0.03, h: 0.2, ribs: 12, depth: 0.004 })),
      toZ(
        S,
        S.lathe(
          [
            [0.012, 0.1],
            [0.032, 0.1],
            [0.026, 0.115],
            [0.013, 0.122],
            [0.012, 0.128],
          ],
          20,
        ),
      ),
      toZ(
        S,
        S.lathe(
          [
            [0.012, -0.128],
            [0.013, -0.122],
            [0.026, -0.115],
            [0.032, -0.1],
            [0.012, -0.1],
          ],
          20,
        ),
      ),
      // egzoz manifoldundan giriş, EGR valfine çıkış
      S.tube(
        rel(at, [
          [1.31, 0.662, -0.072],
          [1.3, 0.7, -0.085],
          [1.262, 0.722, -0.086],
          [1.242, 0.72, -0.074],
          [1.24, 0.72, -0.066],
        ]),
        0.012,
        { segments: 24, radial: 10 },
      ),
      S.tube(
        rel(at, [
          [1.24, 0.72, 0.186],
          [1.25, 0.745, 0.215],
          [1.34, 0.77, 0.225],
          [1.5, 0.765, 0.2],
          [1.585, 0.74, 0.155],
          [1.61, 0.735, 0.15],
        ]),
        0.012,
        { segments: 48, radial: 10 },
      ),
      // soğutma suyu giriş/çıkış memeleri
      rod(ctx, [0, 0.03, -0.07], [0, 0.05, -0.07], 0.008, 0.008, 10),
      rod(ctx, [0, 0.03, 0.07], [0, 0.05, 0.07], 0.008, 0.008, 10),
      // bağlantı ayakları
      S.xf(S.box(0.012, 0.04, 0.016), { p: [0.022, -0.036, -0.06] }),
      S.xf(S.box(0.012, 0.04, 0.016), { p: [0.022, -0.036, 0.06] }),
    ]);
    const hoses = S.merge([
      S.tube(
        rel(at, [
          [1.24, 0.765, -0.01],
          [1.24, 0.79, -0.02],
          [1.29, 0.8, -0.04],
          [1.355, 0.75, -0.05],
        ]),
        0.009,
        { segments: 20, radial: 8 },
      ),
      S.tube(
        rel(at, [
          [1.24, 0.765, 0.13],
          [1.24, 0.79, 0.14],
          [1.17, 0.8, 0.2],
          [1.05, 0.765, 0.22],
          [0.985, 0.74, 0.22],
        ]),
        0.009,
        { segments: 28, radial: 8 },
      ),
    ]);
    part({
      id: 'egr-sogutucusu',
      system: 'dizel',
      variants: DZ,
      at,
      meshes: [mesh(steel, M.celik), mesh(hoses, M.kaucuk)],
      detach: [0, 0.45, 0],
      explode: [-0.25, 0.35, 0.15],
    });
  }

  // =============================== VAKUM POMPASI ===============================
  {
    const at = VAKUM_POMPA;
    const al = S.merge([
      toZ(
        S,
        S.lathe(
          [
            [0, -0.023],
            [0.042, -0.023],
            [0.046, -0.018],
            [0.046, 0.014],
            [0.04, 0.022],
            [0, 0.022],
          ],
          32,
        ),
      ),
      S.xf(earFlange(S, 0.046, 0.012, 0.006, HALF), { p: [0, 0, -0.019] }),
      rod(ctx, [0, 0.042, 0.002], [0, 0.064, 0.005], 0.009, 0.007, 12), // çek valfli çıkış
      ...[0, 1, 2].map((k) => {
        const a = HALF + (k * TAU) / 3;
        return hex(ctx, [Math.cos(a) * 0.055, Math.sin(a) * 0.055, -0.012], [0, 0, 1], 0.006, 0.007);
      }),
    ]);
    const hose = S.tube(
      rel(at, [
        [1.42, 0.843, 0.13],
        [1.4, 0.85, 0.17],
        [1.3, 0.85, 0.25],
        [1.18, 0.845, 0.34],
        SERVO_GIRIS,
      ]),
      0.007,
      { segments: 40, radial: 8 },
    );
    part({
      id: 'vakum-pompasi',
      system: 'dizel',
      variants: DZ,
      at,
      meshes: [mesh(al, M.aluminyum), mesh(hose, M.kaucuk)],
      detach: [0, 0.3, 0.3],
      explode: [0, 0.3, 0.3],
    });
  }

  // =========================== DİZEL YAKIT FİLTRESİ ===========================
  {
    const at = YAKIT_FILTRE;
    const al = S.merge([
      S.lathe(
        [
          [0, -0.085],
          [0.03, -0.085],
          [0.04, -0.077],
          [0.044, -0.064],
          [0.044, 0.05],
          [0.049, 0.054],
          [0.049, 0.07],
          [0.042, 0.076],
          [0.022, 0.085],
          [0, 0.085],
        ],
        36,
      ),
      S.xf(S.torus(0.0445, 0.0025, 6, 36), { r: [HALF, 0, 0], p: [0, -0.02, 0] }),
      S.xf(S.torus(0.0445, 0.0025, 6, 36), { r: [HALF, 0, 0], p: [0, 0.02, 0] }),
      rod(ctx, [0.015, 0.08, 0], [0.015, 0.098, 0], 0.007, 0.006, 10), // çıkış
      rod(ctx, [-0.015, 0.08, 0], [-0.015, 0.098, 0], 0.007, 0.006, 10), // giriş
      S.xf(S.box(0.03, 0.05, 0.11), { p: [0, 0.03, -0.095] }), // iç çamurluk braketi
    ]);
    const plastic = S.merge([
      rod(ctx, [0, -0.085, 0], [0, -0.105, 0], 0.014, 0.012, 16), // su sensörü
      S.xf(S.roundedBox(0.016, 0.014, 0.02, 0.003), { p: [0.016, -0.1, 0] }),
      rod(ctx, [-0.022, -0.072, 0], [-0.03, -0.09, 0], 0.005, 0.005, 6), // tahliye vidası
      S.tube(
        rel(at, [
          [1.855, 0.658, -0.44],
          [1.855, 0.675, -0.44],
          [1.8, 0.66, -0.38],
          [1.74, 0.58, -0.31],
          [1.72, 0.53, -0.27],
          [1.71, 0.52, -0.258],
        ]),
        0.004,
        { segments: 36, radial: 6 },
      ),
      S.tube(
        rel(at, [
          [1.825, 0.658, -0.44],
          [1.822, 0.68, -0.46],
          [1.8, 0.62, -0.52],
          [1.78, 0.4, -0.53],
          [1.74, 0.22, -0.5],
        ]),
        0.004,
        { segments: 36, radial: 6 },
      ),
    ]);
    part({
      id: 'dizel-yakit-filtresi',
      system: 'dizel',
      variants: DZ,
      at,
      meshes: [mesh(al, M.aluminyum), mesh(plastic, M.plastik)],
      detach: [0, 0.45, 0],
      explode: [0.25, 0.35, -0.25],
    });
  }

  // ===================== EGZOZ ARITMA: DOC + DPF (tek gövde) =====================
  const [cx, cz] = DOC_DPF;
  {
    const at = [cx, 0.53, cz];
    const turbOut = add(TURBO, [0, 0, 0.107]); // türbin çıkış ağzı
    const geo = S.merge([
      S.lathe(
        [
          [0, -0.078],
          [0.076, -0.078],
          [0.076, -0.072],
          [0.072, -0.07],
          [0.072, 0.05],
          [0.03, 0.095],
          [0.028, 0.11],
        ],
        40,
      ),
      S.xf(S.torus(0.073, 0.0025, 6, 40), { r: [HALF, 0, 0], p: [0, -0.02, 0] }),
      S.xf(S.torus(0.073, 0.0025, 6, 40), { r: [HALF, 0, 0], p: [0, 0.02, 0] }),
      // türbin çıkışından gelen dirsek
      S.tube(
        rel(at, [
          add(turbOut, [0, 0, -0.004]),
          add(turbOut, [0, 0.003, 0.025]),
          [1.17, 0.52, 0.045],
          [1.12, 0.625, 0.06],
          [1.06, 0.672, 0.06],
          [1.033, 0.655, 0.06],
          [1.03, 0.635, 0.06],
        ]),
        0.025,
        { segments: 40, radial: 14 },
      ),
      S.xf(S.torus(0.03, 0.004, 6, 24), { p: sub(add(turbOut, [0, 0, 0.004]), at) }), // V-kelepçe
    ]);
    part({
      id: 'dizel-oksidasyon-katalizoru',
      system: 'egzoz',
      variants: DZ,
      at,
      meshes: [mesh(geo, M.celik)],
      detach: [-0.1, 0.5, 0],
      explode: [-0.35, 0.15, 0.2],
    });
  }
  {
    const at = [cx, 0.345, cz];
    const steel = S.merge([
      S.lathe(
        [
          [0.026, -0.13],
          [0.028, -0.125],
          [0.06, -0.11],
          [0.075, -0.09],
          [0.075, 0.095],
          [0.076, 0.097],
          [0.076, 0.103],
          [0, 0.103],
        ],
        40,
      ),
      S.xf(S.torus(0.076, 0.0025, 6, 40), { r: [HALF, 0, 0], p: [0, -0.04, 0] }),
      S.xf(S.torus(0.076, 0.0025, 6, 40), { r: [HALF, 0, 0], p: [0, 0.03, 0] }),
      // çıkış borusu: tünel hattına doğru
      S.tube(
        rel(at, [
          [1.03, 0.222, 0.06],
          [1.027, 0.195, 0.055],
          [1.0, 0.182, 0.04],
          [0.95, 0.192, 0.02],
          [0.9, 0.212, 0.0],
        ]),
        0.026,
        { segments: 24, radial: 14 },
      ),
      // fark basınç sensörü hatları: filtre girişi ve çıkışı
      S.tube(
        rel(at, [
          [1.03, 0.43, 0.137],
          [1.03, 0.43, 0.152],
          [1.04, 0.55, 0.162],
          [1.052, 0.64, 0.165],
          [1.055, 0.66, 0.165],
        ]),
        0.003,
        { segments: 24, radial: 6 },
      ),
      S.tube(
        rel(at, [
          [1.03, 0.265, 0.137],
          [1.03, 0.265, 0.156],
          [1.05, 0.4, 0.172],
          [1.07, 0.6, 0.175],
          [1.075, 0.66, 0.175],
        ]),
        0.003,
        { segments: 24, radial: 6 },
      ),
      rod(ctx, [0, 0.085, 0.074], [0, 0.085, 0.084], 0.005, 0.005, 6),
      rod(ctx, [0, -0.08, 0.074], [0, -0.08, 0.084], 0.005, 0.005, 6),
    ]);
    const sensor = S.merge([
      S.xf(S.roundedBox(0.045, 0.03, 0.035, 0.004), { p: sub([1.065, 0.677, 0.17], at) }),
      S.xf(S.roundedBox(0.018, 0.014, 0.016, 0.003), { p: sub([1.065, 0.698, 0.17], at) }),
    ]);
    part({
      id: 'dpf',
      system: 'egzoz',
      variants: DZ,
      at,
      meshes: [mesh(steel, M.celik), mesh(sensor, M.plastik)],
      detach: [0, -0.45, 0],
      explode: [-0.35, -0.1, 0.2],
    });
  }

  // ============================== SCR KATALİZÖRÜ ==============================
  {
    const at = SCR;
    const geo = S.merge([
      toX(
        S,
        S.lathe(
          [
            [0.03, -0.205],
            [0.032, -0.2],
            [0.07, -0.17],
            [0.074, -0.165],
            [0.074, 0.165],
            [0.07, 0.17],
            [0.032, 0.2],
            [0.03, 0.205],
          ],
          40,
        ),
      ),
      ...[-0.1, 0, 0.1].map((x) => S.xf(S.torus(0.075, 0.0025, 6, 40), { r: [0, HALF, 0], p: [x, 0, 0] })),
      S.xf(S.box(0.025, 0.06, 0.006), { p: [0.12, 0.1, 0] }), // askı braketi
    ]);
    part({
      id: 'scr-katalizoru',
      system: 'egzoz',
      variants: DZ,
      at,
      meshes: [mesh(geo, M.celik)],
      detach: [0, -0.4, 0],
      explode: [0, -0.3, 0],
    });
  }

  // =========================== ADBLUE DOZAJ ÜNİTESİ ===========================
  {
    const at = ADBLUE_DOZAJ;
    const dir = [0.03, 0.05, 0];
    const L = 0.065;
    const u = dir.map((c) => c / Math.hypot(...dir));
    const R = alignY(THREE, dir);
    const injector = S.xf(
      S.merge([
        S.lathe(
          [
            [0, -0.012],
            [0.018, -0.012],
            [0.018, 0.004],
            [0.025, 0.004],
            [0.025, 0.008],
            [0.013, 0.01],
            [0.013, 0.05],
            [0.011, 0.055],
            [0.011, L],
            [0, L],
          ],
          20,
        ),
        ...[0.02, 0.028, 0.036].map((y) => S.xf(S.cyl(0.02, 0.02, 0.0025, 20), { p: [0, y, 0] })), // ısı kanatçıkları
        ...[0, 1, 2].map((k) => {
          const a = (k * TAU) / 3;
          return S.xf(S.cyl(0.0045, 0.0045, 0.006, 6), { p: [Math.cos(a) * 0.021, 0.009, Math.sin(a) * 0.021] });
        }),
      ]),
      { r: R },
    );
    const top = u.map((c) => c * L);
    const plastic = S.merge([
      // soket: gövdenin yan yüzünde (eksene dik, arkaya bakan taraf)
      S.xf(S.roundedBox(0.016, 0.014, 0.022, 0.003), { r: R, p: add(u.map((c) => c * 0.045), [-u[1] * 0.018, u[0] * 0.018, 0]) }),
      S.tube(
        rel(at, [
          add(at, top),
          add(at, add(top, [0.012, 0.008, 0.0])),
          [0.795, 0.325, 0.03],
          [0.76, 0.325, 0.08],
          [0.6, 0.315, 0.1],
          [0.2, 0.31, 0.1],
          [0.0, 0.3, 0.1],
          [-0.05, 0.245, 0.11],
          [-0.12, 0.236, 0.18],
          [-0.3, 0.235, 0.22],
          [-0.55, 0.235, 0.25],
          [-0.68, 0.16, 0.32],
          [-1.2, 0.14, 0.4],
          [-1.55, 0.15, 0.44],
          [-1.66, 0.19, 0.46],
          [-1.705, 0.21, 0.46],
        ]),
        0.004,
        { segments: 160, radial: 6 },
      ),
    ]);
    part({
      id: 'adblue-dozaj-unitesi',
      system: 'egzoz',
      variants: DZ,
      at,
      meshes: [mesh(injector, M.celik), mesh(plastic, M.plastik)],
      detach: [0, -0.4, 0],
      explode: [0.1, -0.25, 0.15],
    });
  }

  // =============================== NOx SENSÖRLERİ ===============================
  {
    const sensors = [
      ['on', NOX_ON, [0.04, 1, 0], [0.865, 0.335, 0.09], [0.2, -0.3, 0.1]],
      ['arka', NOX_ARKA, [-0.04, 1, 0], [0.18, 0.335, -0.09], [-0.2, -0.3, 0.1]],
    ];
    for (const [name, at, dir, boxAt, explode] of sensors) {
      const R = alignY(THREE, dir);
      const u = dir.map((c) => c / Math.hypot(...dir));
      const body = S.xf(
        S.merge([
          S.lathe(
            [
              [0, -0.006],
              [0.012, -0.006],
              [0.012, 0.004],
              [0.0085, 0.02],
              [0.0085, 0.05],
              [0.006, 0.054],
              [0.006, 0.064],
              [0, 0.064],
            ],
            16,
          ),
          S.xf(S.cyl(0.013, 0.013, 0.011, 6), { p: [0, 0.011, 0] }),
        ]),
        { r: R },
      );
      const top = u.map((c) => c * 0.064);
      const cable = S.tube(
        [top, add(top, [0, 0.02, 0]), [boxAt[0] - at[0], 0.07, (boxAt[2] - at[2]) * 0.6], sub(boxAt, at)],
        0.0028,
        { segments: 24, radial: 6 },
      );
      const box = S.xf(S.roundedBox(0.065, 0.02, 0.045, 0.004), { p: sub(boxAt, at) });
      part({
        id: `nox-sensoru-${name}`,
        info: 'nox-sensoru',
        system: 'egzoz',
        variants: DZ,
        at,
        meshes: [mesh(S.merge([body, cable, box]), M.celik)],
        detach: [0, -0.35, 0],
        explode,
      });
    }
  }

  // ================================ ADBLUE DEPOSU ================================
  {
    const at = ADBLUE_DEPO;
    const tank = S.merge([
      S.roundedBox(0.3, 0.22, 0.24, 0.035, 3),
      ...[-0.05, 0.0, 0.05].map((y) => S.xf(S.roundedBox(0.306, 0.012, 0.246, 0.005), { p: [0, y, 0] })),
      rod(ctx, [0, -0.11, -0.03], [0, -0.123, -0.03], 0.06, 0.06, 28), // pompa + ısıtıcı modülü
      S.xf(S.roundedBox(0.03, 0.016, 0.022, 0.003), { p: [0.04, -0.128, -0.03] }),
      rod(ctx, [0.03, 0.1, 0.0], [0.03, 0.16, 0.02], 0.018, 0.018, 16), // dolum boynu
      ...[-1, 1].map((s) => S.xf(S.box(0.05, 0.012, 0.03), { p: [s * 0.16, 0.08, 0] })), // bağlantı kulakları
    ]);
    const cap = S.merge([
      rod(ctx, [0.03, 0.158, 0.02], [0.03, 0.18, 0.02], 0.025, 0.025, 12),
      S.xf(S.cyl(0.018, 0.022, 0.006, 20), { p: [0.03, 0.183, 0.02] }),
    ]);
    part({
      id: 'adblue-deposu',
      system: 'egzoz',
      variants: DZ,
      at,
      meshes: [mesh(tank, M.plastik), mesh(cap, M.mavi)],
      detach: [0, -0.45, 0],
      explode: [-0.1, -0.3, 0.25],
    });
  }
}
