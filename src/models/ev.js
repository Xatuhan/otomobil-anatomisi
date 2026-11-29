/**
 * Elektrikli tahrik ('ev' türü): yüksek gerilim batarya paketi (kasa, kapak, modüller, BMS,
 * soğutma plakası, servis ayırıcı), elektrik motoru + invertör + tek kademeli redüktör,
 * araç kontrol ünitesi, araç üstü şarj cihazı, DC-DC dönüştürücü, CCS2 şarj soketi,
 * turuncu yüksek gerilim kabloları ve termal yönetim (elektrikli klima kompresörü, ısı pompası,
 * batarya soğutucusu, elektrikli su pompaları, soğutma hatları).
 *
 * Bağlantı noktaları dims.js'ten alınır (bataryaPaketi, elektrikMotoru, invertor, sarjSoketi,
 * diferansiyel, akuYeri, genlesmeKabi, radyator). dims.js'te olmayan konumlar aşağıda yerel
 * sabit olarak tanımlıdır; başka bir sistemle buluşanlar raporda belirtilmiştir.
 */
import { Vector3, Quaternion } from 'three';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const EV = ['ev'];

// --- Yerel sabitler (dims.js'te yok) -----------------------------------------------------
/**
 * Motor ekseni. dims.elektrikMotoru [1.40, 0.40, 0.02] noktasından 2,4 cm yukarı/ileri alınmıştır:
 * sağ aks mili dims.diferansiyel hizasından (x 1.32, y 0.316) motorun altından geçer; motor tam
 * dims noktasında olsaydı aks mili motor gövdesinin içinden geçerdi.
 */
const MOTOR = [1.415, 0.415, 0.01];
const MOTOR_R = 0.112; // gövde yarıçapı (kanatçıklar +6 mm) → ~0,24 m çap
const REDUKTOR = [1.37, 0.37, 0.221]; // motorun sol ucunda, diferansiyel çıkışını saran gövde
const ARA_MIL = [1.30, 0.47]; // redüktör ara mili ekseni (x, y)
const DAGITIM_KUTUSU = [1.15, 0.53, -0.05]; // yüksek gerilim dağıtım kutusu (kabloların kökü)
const OBC = [1.15, 0.72, -0.35];
const DCDC = [1.185, 0.72, 0.2];
const VCU = [1.0, 0.7, -0.12];
const KOMPRESOR = [1.64, 0.32, -0.3]; // içten yanmalıdaki klima kasnağı bölgesi
const ISI_POMPASI = [1.76, 0.64, -0.25];
const SOGUTUCU = [1.7, 0.55, 0.3]; // chiller
const POMPA_BATARYA = [1.68, 0.4, 0.3];
const POMPA_MOTOR = [1.7, 0.45, -0.12];
const SERVIS_AYIRICI = [-0.8, 0.2925, 0]; // orta tünelin altında, arka koltuk bölgesi
const SOKET = [-1.52, 0.86, -0.81]; // dims.sarjSoketi'nden 6 cm içeride (kapak arkasında)
/** Radyatör yan depo bağlantıları (cooling modülü radyatörü dims.radyator'da, 0.64 m genişlik). */
const RADYATOR_ALT = [1.98, 0.34, -0.36];
const RADYATOR_UST = [1.98, 0.64, -0.36];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

function circlePts(cx, cy, r, n = 24) {
  const out = [];
  for (let i = 0; i < n; i++) out.push([cx + Math.cos((i / n) * TAU) * r, cy + Math.sin((i / n) * TAU) * r]);
  return out;
}

/** Dışbükey zarf (monoton zincir), saat yönü tersine. */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/** Kapalı çokgenin çevresinden eşit aralıklı n nokta. */
function samplePerimeter(poly, n) {
  const seg = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const total = seg.reduce((s, x) => s + x.len, 0);
  const out = [];
  let k = 0;
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const d = (i / n) * total;
    while (acc + seg[k].len < d) acc += seg[k++].len;
    const t = (d - acc) / seg[k].len;
    out.push([seg[k].a[0] + (seg[k].b[0] - seg[k].a[0]) * t, seg[k].a[1] + (seg[k].b[1] - seg[k].a[1]) * t]);
  }
  return out;
}

/** Yassı uçlu D biçimi (Tip 2 soket ağzı): yarıçap r, üst düzlük y = flat. */
function dShape(cx, cy, r, flat, n = 28) {
  const a0 = Math.asin(flat / r);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - a0 + ((Math.PI + 2 * a0) * i) / n;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/** Stadyum (iki ucu yarım daire) çevresi. */
function stadium(cx, cy, w, h, n = 12) {
  const r = h / 2;
  const dx = w / 2 - r;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = -HALF + (Math.PI * i) / n;
    pts.push([cx + dx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  for (let i = 0; i <= n; i++) {
    const a = HALF + (Math.PI * i) / n;
    pts.push([cx - dx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

export function build(ctx) {
  const { S, M, D, mesh, part } = ctx;

  // --- küçük şekil yardımcıları (hepsi yerel uzayda) ---
  const bx = (w, h, d, p, r = [0, 0, 0]) => S.xf(S.box(w, h, d), { p, r });
  const rbx = (w, h, d, rad, p) => S.xf(S.roundedBox(w, h, d, rad, 2), { p });
  const cylY = (r, h, p, seg = 16) => S.xf(S.cyl(r, r, h, seg), { p });
  const cylX = (r, h, p, seg = 16) => S.xf(S.cyl(r, r, h, seg), { r: [0, 0, HALF], p });
  const cylZ = (r, h, p, seg = 16) => S.xf(S.cyl(r, r, h, seg), { r: [HALF, 0, 0], p });
  const hexY = (r, h, p) => cylY(r, h, p, 6);
  const hexZ = (r, h, p) => cylZ(r, h, p, 6);
  /** Dünya koordinatlı noktalardan parça köküne göre boru. */
  const tubeW = (pts, at, radius, segments = 32, radial = 8) =>
    S.tube(pts.map((q) => sub(q, at)), radius, { segments, radial });
  /** Hortum kelepçesi: d yönüne dik halka. */
  const clamp = (pWorld, dir, at, R) => {
    const g = S.torus(R, 0.0028, 6, 18);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...dir).normalize()));
    const q = sub(pWorld, at);
    g.translate(q[0], q[1], q[2]);
    return g;
  };

  // ================================================================ Batarya paketi
  const P = D.bataryaPaketi;
  const PC = [(P.xMin + P.xMax) / 2, (P.yMin + P.yMax) / 2, 0]; // [-0.025, 0.185, 0]
  const HX = (P.xMax - P.xMin) / 2; // 1.025
  const ZH = P.zYari; // 0.68
  const ZI = ZH - 0.06; // eşik iç yüzü
  const W = (at) => (q) => sub(q, at); // dünya → yerel

  // Modül yerleşimi (dünya x): 6 sıra × 2 sütun, öndeki 0.18 m BMS + kontaktörlere ayrılır.
  const MOD_X0 = P.xMin + 0.05; // -1.0
  const MOD_X1 = 0.78;
  const ROWS = 6;
  const PITCH = (MOD_X1 - MOD_X0) / ROWS;
  const MOD_LEN = 0.27;

  {
    const w = W(PC);
    const frame = [];
    // taban sacı
    frame.push(bx(2 * HX, 0.008, 2 * ZH, w([PC[0], 0.124, 0])));
    // yan eşikler (çarpışma çerçevesi): çok odalı alüminyum ekstrüzyon profili, kapak için iç basamaklı
    const sill = S.extrudeProfile(
      [[ZI, 0.128], [ZH, 0.128], [ZH, 0.245], [ZI + 0.015, 0.245], [ZI + 0.015, 0.237], [ZI, 0.237]].map(([z, y]) => [z, y - PC[1]]),
      2 * HX,
      {
        bevel: 0.002,
        holes: [
          [[ZI + 0.007, 0.135], [ZH - 0.007, 0.135], [ZH - 0.007, 0.18], [ZI + 0.007, 0.18]],
          [[ZI + 0.022, 0.187], [ZH - 0.007, 0.187], [ZH - 0.007, 0.238], [ZI + 0.022, 0.238]],
        ].map((h) => h.map(([z, y]) => [z, y - PC[1]])),
      },
    );
    S.xf(sill, { r: [0, -HALF, 0] }); // profil x → araç z (sol eşik)
    frame.push(sill, S.xf(sill.clone(), { r: [0, Math.PI, 0] }));
    // ön ve arka duvar + kapak oturma basamağı
    for (const s of [1, -1]) {
      frame.push(bx(0.04, 0.117, 2 * ZI, w([PC[0] + s * (HX - 0.02), 0.1865, 0])));
      frame.push(bx(0.012, 0.006, 2 * ZI, w([PC[0] + s * (HX - 0.046), 0.234, 0])));
    }
    // modül sıraları arasındaki çapraz kirişler + orta boyuna kiriş
    for (let i = 1; i <= ROWS; i++) frame.push(bx(0.012, 0.06, 2 * ZI, w([MOD_X0 + i * PITCH, 0.171, 0])));
    frame.push(bx(MOD_X1 - MOD_X0, 0.06, 0.012, w([(MOD_X0 + MOD_X1) / 2, 0.171, 0])));

    // bağlantı noktaları: eşik üstünde gövdeye bağlanan cıvatalar (+ pullar), ön/arka duvarda ikişer
    const bolts = [];
    const boltAt = (x, z) => {
      bolts.push(hexY(0.011, 0.007, w([x, 0.2485, z])));
      bolts.push(cylY(0.016, 0.0015, w([x, 0.24575, z]), 20));
    };
    for (const x of [-0.9, -0.54, -0.18, 0.18, 0.54, 0.9]) for (const z of [ZH - 0.023, -(ZH - 0.023)]) boltAt(x, z);
    for (const s of [1, -1]) for (const z of [-0.35, 0.35]) boltAt(PC[0] + s * (HX - 0.02), z);

    part({
      id: 'batarya-paketi',
      system: 'ev',
      variants: EV,
      at: PC,
      meshes: [mesh(S.merge(frame), M.aluminyum), mesh(S.merge(bolts), M.celik)],
      detach: [0, -0.5, 0],
      explode: [0, -0.4, 0],
    });
  }

  // ---------------------------------------------------------------- Kapak
  {
    const LC = [PC[0], 0.243, 0];
    const g = [bx(1.96, 0.006, 1.264, [0, 0, 0])];
    // sertlik kanalları (preste basılmış kabartmalar)
    for (let k = 0; k < 8; k++) g.push(bx(0.035, 0.003, 1.16, [-0.6 + k * 0.2 - LC[0], 0.0045, 0]));
    for (const z of [-0.3, 0.3]) g.push(bx(1.5, 0.003, 0.03, [0.1 - LC[0], 0.0045, z]));
    // çevre cıvataları (conta flanşı)
    for (let i = 0; i <= 13; i++) for (const z of [-0.624, 0.624]) g.push(hexY(0.006, 0.004, [-0.97 + i * 0.145, 0.005, z]));
    for (const x of [-0.975, 0.975]) for (const z of [-0.45, -0.15, 0.15, 0.45]) g.push(hexY(0.006, 0.004, [x, 0.005, z]));
    part({
      id: 'batarya-kapagi',
      system: 'ev',
      variants: EV,
      at: LC,
      meshes: [mesh(S.merge(g), M.celikKoyu)],
      detach: [0, -0.65, 0],
      explode: [0, -0.02, 0],
    });
  }

  // ---------------------------------------------------------------- Modüller
  {
    const MC = [(MOD_X0 + MOD_X1) / 2, 0.189, 0];
    const w = W(MC);
    const cells = [];
    const frames = [];
    const copper = [];
    const CELLS = 11;
    const inner = MOD_LEN - 0.024;
    const cp = inner / CELLS;
    for (let i = 0; i < ROWS; i++) {
      const cx = MOD_X0 + PITCH * (i + 0.5);
      for (const s of [1, -1]) {
        const colZ = s * 0.3075;
        // uç plakaları ve yan bantlar
        for (const e of [-1, 1]) frames.push(bx(0.012, 0.086, 0.578, w([cx + e * (MOD_LEN / 2 - 0.006), 0.185, colZ])));
        for (const e of [-1, 1]) frames.push(bx(inner, 0.07, 0.004, w([cx, 0.183, colZ + e * 0.287])));
        // hücre gerilim ölçüm kablosu taşıyıcısı
        frames.push(bx(inner, 0.005, 0.02, w([cx, 0.2285, colZ])));
        for (const st of [-0.145, 0.145]) {
          const zc = colZ + st;
          // prizmatik hücreler (iki yığın)
          for (let c = 0; c < CELLS; c++) {
            cells.push(bx(cp - 0.0016, 0.083, 0.28, w([cx - inner / 2 + cp * (c + 0.5), 0.1845, zc])));
          }
          // hücre kutuplarını birleştiren bakır baralar
          for (const t of [-0.09, 0.09]) copper.push(bx(inner - 0.006, 0.003, 0.016, w([cx, 0.228, zc + t])));
        }
        // modül kutup başları
        for (const e of [-1, 1]) copper.push(cylY(0.006, 0.008, w([cx + e * (MOD_LEN / 2 - 0.02), 0.232, colZ + 0.235])));
        // komşu modüle seri bağlantı barası (sıra aralığının üstünden)
        if (i < ROWS - 1) copper.push(bx(PITCH - 0.03, 0.004, 0.02, w([cx + PITCH / 2, 0.234, colZ + 0.235])));
      }
    }
    // iki sütunu arkada birleştiren bara
    copper.push(bx(0.02, 0.004, 0.47, w([MOD_X0 + 0.03, 0.234, 0])));
    part({
      id: 'batarya-modulleri',
      system: 'ev',
      variants: EV,
      at: MC,
      meshes: [mesh(S.merge(cells), M.aluminyum), mesh(S.merge(frames), M.plastik), mesh(S.merge(copper), M.bakir)],
      detach: [0, -0.4, 0],
      explode: [0, -0.12, 0],
    });
  }

  // ---------------------------------------------------------------- BMS (+ ana kontaktörler)
  {
    const BC = [0.885, 0.18, -0.08];
    const w = W(BC);
    const housing = [rbx(0.12, 0.055, 0.34, 0.006, [0, 0, 0])];
    const dark = [];
    // kart üstü bileşenler ve alçak gerilim bağlantı soketleri
    for (let k = 0; k < 6; k++) dark.push(bx(0.022, 0.004, 0.03, [-0.02 + (k % 2) * 0.04, 0.0325, -0.12 + Math.floor(k / 2) * 0.1]));
    dark.push(bx(0.02, 0.016, 0.06, [0.05, 0.036, 0.11]), bx(0.02, 0.016, 0.04, [0.05, 0.036, 0.03]));
    // ana kontaktörler (silindirik), ön şarj direnci ve sigorta
    for (const z of [0.15, 0.23]) {
      dark.push(cylY(0.024, 0.055, w([0.875, 0.175, z]), 20));
      housing.push(cylY(0.026, 0.006, w([0.875, 0.1475, z]), 20));
      dark.push(cylY(0.005, 0.012, w([0.865, 0.208, z]), 8), cylY(0.005, 0.012, w([0.885, 0.208, z]), 8));
    }
    housing.push(rbx(0.05, 0.03, 0.03, 0.004, w([0.875, 0.165, 0.29])));
    part({
      id: 'bms',
      system: 'ev',
      variants: EV,
      at: BC,
      meshes: [
        mesh(S.merge(housing), M.plastikAcik),
        mesh(bx(0.105, 0.003, 0.32, [0, 0.029, 0]), M.yesil),
        mesh(S.merge(dark), M.plastik),
      ],
      detach: [0, -0.45, 0],
      explode: [0, -0.12, 0],
    });
  }

  // ---------------------------------------------------------------- Soğutma plakası
  const COLD_PORTS = [0.3, 0.42].map((z) => [1.0, 0.17, z]); // giriş, çıkış
  {
    const CC = [PC[0], 0.135, 0];
    const w = W(CC);
    const plate = [bx(1.96, 0.005, 1.2, w([PC[0], 0.1365, 0]))];
    // alt yüzde sıvı kanalları (boyuna) ve ön/arka kollektörler
    for (let k = 0; k < 8; k++) plate.push(bx(1.86, 0.003, 0.03, w([PC[0], 0.1325, -0.525 + k * 0.15])));
    for (const x of [0.925, -0.975]) plate.push(bx(0.035, 0.006, 1.1, w([x, 0.134, 0])));
    const fittings = [];
    for (const [, , z] of COLD_PORTS) {
      plate.push(tubeW([[0.925, 0.137, z], [0.952, 0.15, z], [0.97, 0.17, z], [0.99, 0.17, z]], CC, 0.008, 16));
      fittings.push(cylX(0.012, 0.02, w([0.993, 0.17, z]), 16));
      fittings.push(cylX(0.0135, 0.004, w([0.986, 0.17, z]), 16));
    }
    part({
      id: 'batarya-sogutma-plakasi',
      system: 'ev',
      variants: EV,
      at: CC,
      meshes: [mesh(S.merge(plate), M.aluminyum), mesh(S.merge(fittings), M.plastik)],
      detach: [0, -0.55, 0],
      explode: [0, -0.25, 0],
    });
  }

  // ---------------------------------------------------------------- Servis ayırıcı
  {
    const SC = SERVIS_AYIRICI;
    const w = W(SC);
    const base = [rbx(0.1, 0.021, 0.07, 0.004, w([SC[0], 0.2575, 0]))];
    for (const x of [-0.04, 0.04]) for (const z of [-0.025, 0.025]) base.push(hexY(0.004, 0.004, w([SC[0] + x, 0.27, z])));
    const orange = [
      rbx(0.08, 0.045, 0.05, 0.006, w([SC[0], 0.2905, 0])),
      // kilit kolu: iki ayak + tutma çubuğu
      bx(0.012, 0.02, 0.012, w([SC[0] + 0.02, 0.322, -0.022])),
      bx(0.012, 0.02, 0.012, w([SC[0] + 0.02, 0.322, 0.022])),
      bx(0.016, 0.012, 0.07, w([SC[0] + 0.02, 0.334, 0])),
    ];
    part({
      id: 'servis-ayirici',
      system: 'ev',
      variants: EV,
      at: SC,
      meshes: [mesh(S.merge(orange), M.yuksekGerilim), mesh(S.merge(base), M.plastik)],
      detach: [0, 0.35, 0],
      explode: [0, -0.02, 0],
    });
  }

  // ================================================================ Elektrik motoru
  const MOTOR_GIRIS = [MOTOR[0] + 0.03, MOTOR[1] + 0.14, MOTOR[2] - 0.1]; // soğutma girişi (üst)
  const a40 = (40 * Math.PI) / 180;
  const MOTOR_CIKIS = [MOTOR[0] + Math.cos(a40) * 0.145, MOTOR[1] + Math.sin(a40) * 0.145, MOTOR[2] - 0.1];
  const KLEMENS_UST = MOTOR[1] + 0.1365; // klemens kutusu kapağının üstü
  {
    const housing = [S.xf(S.ribbedCylinder({ r: MOTOR_R, h: 0.24, ribs: 9, depth: 0.006 }), { r: [HALF, 0, 0] })];
    // 3 faz klemens kutusu + kapağı
    housing.push(rbx(0.07, 0.065, 0.12, 0.006, [0.075, 0.1, 0.06]), bx(0.074, 0.004, 0.124, [0.075, 0.1345, 0.06]));
    // soğutma ceketi rakorları
    housing.push(cylY(0.008, 0.03, [0.03, 0.125, -0.1], 12));
    housing.push(S.xf(S.cyl(0.008, 0.008, 0.03, 12), { r: [0, 0, a40 - HALF], p: [Math.cos(a40) * 0.13, Math.sin(a40) * 0.13, -0.1] }));
    const cast = [];
    // sağ (rulman) kapağı ve sol bağlantı flanşı (redüktöre)
    cast.push(
      S.xf(S.lathe([[0, -0.165], [0.05, -0.165], [0.052, -0.15], [0.1, -0.138], [MOTOR_R + 0.006, -0.134], [MOTOR_R + 0.006, -0.12]], 40), {
        r: [HALF, 0, 0],
      }),
    );
    cast.push(S.xf(S.lathe([[0.06, 0.12], [0.12, 0.12], [0.12, 0.14], [0.06, 0.14], [0.06, 0.12]], 40), { r: [HALF, 0, 0] }));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + TAU / 16;
      cast.push(hexZ(0.007, 0.008, [Math.cos(a) * 0.106, Math.sin(a) * 0.106, -0.139]));
    }
    // alt şasiye bağlantı ayakları
    for (const z of [-0.08, 0.08]) cast.push(bx(0.08, 0.03, 0.035, [0.06, -0.115, z]), cylZ(0.012, 0.045, [0.09, -0.12, z], 12));
    part({
      id: 'elektrik-motoru',
      system: 'ev',
      variants: EV,
      at: MOTOR,
      meshes: [mesh(S.merge(housing), M.aluminyum), mesh(S.merge(cast), M.dokum)],
      detach: [0.25, 0.5, 0],
      explode: [0, 0.25, 0],
    });
  }

  // ---------------------------------------------------------------- İnvertör
  const IC = D.invertor;
  const INV_DC_Z = [-0.08, -0.02];
  const INV_ON_PORT = [IC[0] + 0.1825, IC[1] - 0.02, -0.1];
  const INV_YAN_PORT = [IC[0], IC[1] - 0.02, -0.2025];
  const FAZ_Z = [0.03, 0.07, 0.11];
  const FAZ_X = IC[0] + 0.04;
  {
    const al = [
      rbx(0.3, 0.1, 0.34, 0.012, [0, -0.005, 0]),
      rbx(0.29, 0.012, 0.33, 0.004, [0, 0.051, 0]),
      bx(0.308, 0.008, 0.348, [0, 0.03, 0]),
    ];
    for (let k = 0; k < 5; k++) al.push(bx(0.24, 0.008, 0.01, [0, 0.061, -0.12 + k * 0.06]));
    for (const x of [-0.135, 0.135]) for (const z of [-0.155, 0, 0.155]) al.push(hexY(0.006, 0.006, [x, 0.06, z]));
    // motora oturduğu ayak (döküm kaide)
    al.push(bx(0.08, 0.168, 0.2, [MOTOR[0] - 0.035 - IC[0], 0.584 - IC[1], 0]));
    for (const z of [-0.104, 0.104]) al.push(bx(0.07, 0.12, 0.008, [MOTOR[0] - 0.035 - IC[0], 0.6 - IC[1], z]));
    // soğutma sıvısı rakorları
    al.push(cylX(0.009, 0.035, [0.165, -0.02, -0.1], 12), cylZ(0.009, 0.035, [0, -0.02, -0.185], 12));
    const hv = [];
    for (const z of INV_DC_Z) hv.push(rbx(0.035, 0.04, 0.045, 0.005, [-0.165, -0.02, z]));
    for (const z of FAZ_Z) hv.push(cylY(0.013, 0.014, [0.04, -0.062, z], 16));
    part({
      id: 'invertor',
      system: 'ev',
      variants: EV,
      at: IC,
      meshes: [mesh(S.merge(al), M.aluminyum), mesh(S.merge(hv), M.yuksekGerilim)],
      detach: [0, 0.6, 0],
      explode: [0, 0.45, 0],
    });
  }

  // ---------------------------------------------------------------- Tek kademeli redüktör
  {
    const RC = REDUKTOR;
    const L = (x, y) => [x - RC[0], y - RC[1]];
    const lobes = [
      [...L(MOTOR[0], MOTOR[1]), 0.085],
      [...L(ARA_MIL[0], ARA_MIL[1]), 0.06],
      [...L(D.diferansiyel[0], D.diferansiyel[1]), 0.095],
    ];
    const outline = (grow) => hull(lobes.flatMap(([x, y, r]) => circlePts(x, y, r + grow, 28)));
    const body = [S.extrudeProfile(outline(0), 0.136, { bevel: 0.006, curveSegments: 4 })];
    body.push(S.xf(S.extrudeProfile(outline(0.01), 0.012, { bevel: 0.002, curveSegments: 4 }), { p: [0, 0, -0.02] }));
    // dış (sol) yüzde yatak göbekleri ve aralarında takviye nervürleri
    const face = 0.068;
    const [dfx, dfy] = lobes[2];
    body.push(cylZ(0.05, 0.022, [dfx, dfy, face + 0.011], 32), cylZ(0.034, 0.006, [dfx, dfy, face + 0.025], 32));
    body.push(cylZ(0.045, 0.01, [lobes[0][0], lobes[0][1], face + 0.005], 28));
    body.push(cylZ(0.035, 0.01, [lobes[1][0], lobes[1][1], face + 0.005], 24));
    const rib = (a, b) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return bx(len, 0.012, 0.01, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, face + 0.005], [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]);
    };
    body.push(rib(lobes[0], lobes[1]), rib(lobes[1], lobes[2]), rib(lobes[2], lobes[0]));
    // park kilidi eyleyicisi (ara mil lobunun üstünde) ve havalandırma
    body.push(cylY(0.024, 0.05, [lobes[1][0] + 0.01, lobes[1][1] + 0.08, 0.02], 20));
    body.push(cylY(0.006, 0.02, [lobes[0][0], lobes[0][1] + 0.09, 0.03], 8));
    const steel = samplePerimeter(outline(0.006), 18).map(([x, y]) => hexZ(0.0055, 0.006, [x, y, -0.011]));
    steel.push(hexZ(0.011, 0.008, [dfx + 0.06, dfy - 0.045, face + 0.004])); // boşaltma tapası
    steel.push(hexZ(0.011, 0.008, [lobes[0][0] + 0.03, lobes[0][1] + 0.03, face + 0.004])); // doldurma tapası
    part({
      id: 'reduktor',
      system: 'aktarma',
      variants: EV,
      at: RC,
      meshes: [mesh(S.merge(body), M.dokum), mesh(S.merge(steel), M.celik)],
      detach: [0.15, 0.45, 0.25],
      explode: [0, 0.25, 0.12],
    });
  }

  // ---------------------------------------------------------------- Araç kontrol ünitesi
  {
    const al = [rbx(0.035, 0.14, 0.16, 0.004, [0, 0, 0])];
    for (let k = 0; k < 6; k++) al.push(bx(0.008, 0.004, 0.15, [0.021, -0.05 + k * 0.02, 0]));
    for (const y of [-0.06, 0.06]) for (const z of [-0.09, 0.09]) al.push(bx(0.004, 0.02, 0.025, [-0.0155, y, z]));
    part({
      id: 'arac-kontrol-unitesi',
      system: 'elektrik',
      variants: EV,
      at: VCU,
      meshes: [mesh(S.merge(al), M.aluminyum), mesh(rbx(0.026, 0.03, 0.09, 0.004, [0, 0.085, 0]), M.plastik)],
      detach: [0, 0.4, 0],
      explode: [0, 0.3, 0],
    });
  }

  // ---------------------------------------------------------------- Araç üstü şarj cihazı (OBC)
  const OBC_AC = [OBC[0] - 0.05, 0.715, -0.222];
  const OBC_DC = [OBC[0] + 0.05, 0.715, -0.222];
  {
    const al = [rbx(0.26, 0.07, 0.21, 0.008, [0, 0, 0])];
    for (let k = 0; k < 7; k++) al.push(bx(0.24, 0.012, 0.004, [0, 0.041, -0.09 + k * 0.03]));
    for (const x of [-0.14, 0.14]) for (const z of [-0.08, 0.08]) al.push(bx(0.03, 0.006, 0.03, [x, -0.03, z]));
    const hv = [OBC_AC, OBC_DC].map((q) => rbx(0.035, 0.03, 0.025, 0.004, [q[0] - OBC[0], q[1] - OBC[1], 0.1175]));
    part({
      id: 'arac-ustu-sarj-cihazi',
      system: 'ev',
      variants: EV,
      at: OBC,
      meshes: [mesh(S.merge(al), M.aluminyum), mesh(S.merge(hv), M.yuksekGerilim)],
      detach: [0, 0.45, -0.05],
      explode: [0, 0.35, -0.05],
    });
  }

  // ---------------------------------------------------------------- DC-DC dönüştürücü
  const DCDC_HV = [DCDC[0] - 0.04, 0.66, DCDC[2] - 0.05];
  {
    const al = [rbx(0.19, 0.065, 0.17, 0.008, [0, 0, 0])];
    for (let k = 0; k < 6; k++) al.push(bx(0.17, 0.012, 0.004, [0, 0.0385, -0.07 + k * 0.028]));
    for (const x of [-0.11, 0.11]) for (const z of [-0.06, 0.06]) al.push(bx(0.03, 0.006, 0.03, [x, -0.028, z]));
    // 12 V çıkış saplaması
    al.push(cylY(0.005, 0.03, [0.06, 0.045, 0.05], 8));
    part({
      id: 'dc-dc-donusturucu',
      system: 'ev',
      variants: EV,
      at: DCDC,
      meshes: [
        mesh(S.merge(al), M.aluminyum),
        mesh(rbx(0.04, 0.025, 0.035, 0.004, [DCDC_HV[0] - DCDC[0], -0.0455, DCDC_HV[2] - DCDC[2]]), M.yuksekGerilim),
        mesh(cylY(0.012, 0.018, [0.06, 0.04, 0.05], 16), M.kirmizi),
      ],
      detach: [0, 0.45, 0.05],
      explode: [0, 0.35, 0.05],
    });
  }

  // ---------------------------------------------------------------- CCS2 şarj soketi
  const T2 = [0, 0.03]; // Tip 2 (AC) ağzı merkezi, yerel
  const DCP = [0, -0.045]; // DC bölümü merkezi
  {
    const pl = [
      rbx(0.11, 0.17, 0.008, 0.006, [0, 0, -0.026]),
      rbx(0.09, 0.15, 0.06, 0.008, [0, 0, 0.008]),
      cylX(0.012, 0.04, [0.045, 0.06, 0.02], 12), // fiş kilidi eyleyicisi
    ];
    // Tip 2 ağzı: D biçimli çevre + taban
    const dOut = dShape(T2[0], T2[1], 0.033, 0.024);
    const dIn = dShape(T2[0], T2[1], 0.029, 0.02);
    pl.push(S.xf(S.extrudeProfile(dOut, 0.02, { bevel: 0.0015, holes: [dIn], curveSegments: 4 }), { p: [0, 0, -0.04] }));
    pl.push(S.xf(S.extrudeProfile(dIn, 0.004, { bevel: 0 }), { p: [0, 0, -0.032] }));
    // DC bölümü: stadyum çevre + taban
    const sOut = stadium(DCP[0], DCP[1], 0.09, 0.042);
    const sIn = stadium(DCP[0], DCP[1], 0.082, 0.034);
    pl.push(S.xf(S.extrudeProfile(sOut, 0.02, { bevel: 0.0015, holes: [sIn], curveSegments: 4 }), { p: [0, 0, -0.04] }));
    pl.push(S.xf(S.extrudeProfile(sIn, 0.004, { bevel: 0 }), { p: [0, 0, -0.032] }));
    // pinler: PP, CP (küçük); L1, PE, N; L3, L2 (büyük); DC+ ve DC− (en büyük)
    const pins = [];
    const t2 = [
      [-0.011, 0.014, 0.0022],
      [0.011, 0.014, 0.0022],
      [-0.019, 0.0, 0.0042],
      [0, 0.0, 0.0042],
      [0.019, 0.0, 0.0042],
      [-0.011, -0.016, 0.0042],
      [0.011, -0.016, 0.0042],
    ];
    for (const [x, y, r] of t2) {
      pl.push(cylZ(r + 0.0032, 0.012, [T2[0] + x, T2[1] + y, -0.036], 14));
      pins.push(cylZ(r, 0.016, [T2[0] + x, T2[1] + y, -0.038], 10));
    }
    for (const x of [-0.022, 0.022]) {
      pl.push(cylZ(0.0115, 0.014, [DCP[0] + x, DCP[1], -0.037], 20));
      pins.push(cylZ(0.0055, 0.016, [DCP[0] + x, DCP[1], -0.038], 12));
    }
    part({
      id: 'sarj-soketi',
      system: 'ev',
      variants: EV,
      at: SOKET,
      meshes: [mesh(S.merge(pl), M.plastik), mesh(S.merge(pins), M.pirinc)],
      detach: [0, 0, -0.35],
      explode: [0, 0, -0.3],
    });
  }

  // ---------------------------------------------------------------- Yüksek gerilim kabloları
  {
    const KC = DAGITIM_KUTUSU;
    const w = W(KC);
    const orange = [];
    const conn = (p, size = [0.03, 0.035, 0.035]) => orange.push(rbx(size[0], size[1], size[2], 0.004, w(p)));
    // paket önü → dağıtım kutusu (DC+, DC−)
    for (const z of [-0.08, -0.01]) {
      conn([1.015, 0.19, z]);
      orange.push(tubeW([[1.03, 0.19, z], [1.07, 0.205, z], [1.1, 0.27, z], [1.1, 0.42, z], [1.1, 0.49, z]], KC, 0.012, 24, 6));
    }
    // dağıtım kutusu → invertör
    for (const z of INV_DC_Z) orange.push(tubeW([[1.215, 0.57, z], [1.222, 0.64, z], [1.268, 0.7, z]], KC, 0.012, 20));
    // invertör → motor (3 faz)
    for (const z of FAZ_Z) orange.push(tubeW([[FAZ_X, 0.652, z], [FAZ_X, 0.6, z], [FAZ_X, KLEMENS_UST, z]], KC, 0.01, 6, 6));
    // dağıtım kutusu → OBC (DC çıkışı), → DC-DC, → klima kompresörü
    orange.push(tubeW([[1.2, 0.57, -0.12], [1.205, 0.65, -0.17], [1.2, 0.705, -0.2], OBC_DC], KC, 0.008, 20));
    orange.push(tubeW([[DCDC_HV[0], 0.57, 0.02], [DCDC_HV[0], 0.62, 0.1], [DCDC_HV[0], DCDC_HV[1] + 0.005, DCDC_HV[2]]], KC, 0.008, 16));
    orange.push(tubeW([[1.235, 0.5, -0.125], [1.3, 0.47, -0.22], [1.45, 0.43, -0.25], [1.552, 0.39, -0.25]], KC, 0.008, 24));
    // şarj soketi → paket arkası (DC+, DC−): sağ arka çamurluk içinden aşağı, taban altından pakete
    for (const [k, x0] of [[0, -0.022], [1, 0.022]].map(([k, x]) => [k, SOKET[0] + x])) {
      const dz = k * 0.04;
      const pts = [
        [x0, SOKET[1] + DCP[1], SOKET[2] + 0.04],
        [x0 - 0.03, 0.78, -0.68 + dz],
        [-1.6, 0.62, -0.58 + dz],
        [-1.6, 0.36, -0.5 + dz],
        [-1.48, 0.2, -0.46 + dz],
        [-1.2, 0.185, -0.44 + dz],
        [-1.08, 0.185, -0.44 + dz],
      ];
      orange.push(tubeW(pts, KC, 0.012, 32, 6));
      conn([-1.065, 0.185, -0.44 + dz]);
    }
    // şarj soketi → OBC (AC hattı): paketin sağ yanı boyunca öne
    orange.push(
      tubeW(
        [
          [SOKET[0], SOKET[1] + T2[1], SOKET[2] + 0.04],
          [-1.57, 0.8, -0.68],
          [-1.64, 0.62, -0.6],
          [-1.63, 0.36, -0.53],
          [-1.5, 0.2, -0.52],
          [-1.2, 0.19, -0.52],
          [-1.0, 0.2, -0.64],
          [-0.88, 0.2, -0.705],
          [0.88, 0.2, -0.705],
          [1.0, 0.22, -0.69],
          [1.04, 0.32, -0.62],
          [1.06, 0.5, -0.5],
          [1.08, 0.6, -0.22],
          [OBC_AC[0], 0.68, -0.195],
          [OBC_AC[0], 0.712, -0.21],
          OBC_AC,
        ],
        KC,
        0.007,
        72,
        6,
      ),
    );
    // dağıtım kutusu (sigortalar ve bağlantı baraları içeride) + yangın duvarına taşıyıcı
    const box = [rbx(0.18, 0.09, 0.18, 0.008, [0, 0, 0]), rbx(0.17, 0.008, 0.17, 0.003, [0, 0.047, 0])];
    for (const x of [-0.075, 0.075]) for (const z of [-0.075, 0.075]) box.push(hexY(0.005, 0.005, [x, 0.053, z]));
    box.push(bx(0.11, 0.012, 0.04, [-0.145, 0, 0]), bx(0.006, 0.06, 0.06, [-0.197, 0, 0]));
    part({
      id: 'yuksek-gerilim-kablolari',
      system: 'ev',
      variants: EV,
      at: KC,
      meshes: [mesh(S.merge(orange), M.yuksekGerilim), mesh(S.merge(box), M.aluminyum)],
      detach: [0, 0.35, 0],
      explode: [0, 0.15, 0],
    });
  }

  // ================================================================ Termal yönetim
  // ---------------------------------------------------------------- Elektrikli klima kompresörü
  const KOMP_PORT = [[KOMPRESOR[0] + 0.02, 0.41, KOMPRESOR[2] - 0.07], [KOMPRESOR[0] - 0.025, 0.41, KOMPRESOR[2] - 0.07]];
  {
    const al = [
      S.xf(
        S.lathe(
          [[0, -0.11], [0.055, -0.11], [0.06, -0.1], [0.06, -0.012], [0.064, -0.006], [0.064, 0.006], [0.056, 0.012], [0.056, 0.1], [0.05, 0.11], [0, 0.11]],
          32,
        ),
        { r: [HALF, 0, 0] },
      ),
    ];
    // entegre invertör kutusu
    al.push(rbx(0.09, 0.04, 0.09, 0.005, [-0.01, 0.065, 0.05]));
    // emme ve basma rakorları + bağlantı bloğu
    for (const [x, , z] of KOMP_PORT.map((q) => sub(q, KOMPRESOR))) al.push(cylY(0.011, 0.04, [x, 0.07, z], 14));
    al.push(bx(0.07, 0.016, 0.03, [0, 0.055, -0.07]));
    // bağlantı kulakları (alt şasiye)
    for (const z of [-0.07, 0.07]) al.push(bx(0.03, 0.025, 0.03, [-0.07, -0.03, z]), cylZ(0.009, 0.034, [-0.075, -0.03, z], 10));
    part({
      id: 'elektrikli-klima-kompresoru',
      system: 'klima',
      variants: EV,
      at: KOMPRESOR,
      meshes: [mesh(S.merge(al), M.aluminyum), mesh(rbx(0.03, 0.03, 0.04, 0.004, [-0.07, 0.07, 0.05]), M.yuksekGerilim)],
      detach: [0.2, 0.4, -0.1],
      explode: [0.15, 0.2, -0.1],
    });
  }

  // ---------------------------------------------------------------- Isı pompası valf modülü
  const SOG_REF = [SOGUTUCU[0] + 0.02, 0.578, SOGUTUCU[2] - 0.08]; // soğutucu genleşme valfi girişi
  {
    const HC = ISI_POMPASI;
    const al = [
      rbx(0.08, 0.09, 0.16, 0.006, [0, 0, 0]),
      cylZ(0.018, 0.12, [0, 0.063, 0], 20), // dört yollu yön değiştirme valfi
      cylY(0.009, 0.03, [-0.025, 0.06, -0.05], 10),
      cylY(0.009, 0.03, [-0.025, 0.06, 0.05], 10),
    ];
    // soğutucu akışkan hatları: kompresöre (basma/emme), soğutucuya ve kabin klima kutusuna
    al.push(tubeW([[1.75, 0.6, -0.3], [1.74, 0.5, -0.33], [1.68, 0.44, -0.36], [KOMP_PORT[0][0], 0.405, KOMP_PORT[0][2]]], HC, 0.0055, 24, 6));
    al.push(tubeW([[1.73, 0.6, -0.32], [1.7, 0.52, -0.4], [1.63, 0.46, -0.4], [KOMP_PORT[1][0], 0.405, KOMP_PORT[1][2]]], HC, 0.0055, 24, 6));
    al.push(tubeW([[1.76, 0.64, -0.17], [1.765, 0.66, 0.0], [1.745, 0.62, 0.17], SOG_REF], HC, 0.0055, 28, 6));
    al.push(tubeW([[1.72, 0.665, -0.25], [1.6, 0.82, -0.21], [1.3, 0.845, -0.18], [0.97, 0.85, -0.12]], HC, 0.0055, 36, 6));
    const coils = [];
    for (const z of [-0.05, 0.0, 0.05]) coils.push(bx(0.03, 0.035, 0.03, [0.055, 0, z]), bx(0.012, 0.01, 0.012, [0.074, 0.01, z]));
    part({
      id: 'isi-pompasi',
      system: 'klima',
      variants: EV,
      at: HC,
      meshes: [mesh(S.merge(al), M.aluminyum), mesh(S.merge(coils), M.plastik)],
      detach: [0.1, 0.45, 0],
      explode: [0.2, 0.35, 0],
    });
  }

  // ---------------------------------------------------------------- Batarya soğutucusu (chiller)
  const SOG_GIRIS = [SOGUTUCU[0] - 0.035, 0.48, SOGUTUCU[2] + 0.04];
  const SOG_CIKIS = [SOGUTUCU[0] + 0.035, 0.48, SOGUTUCU[2] - 0.03];
  {
    const al = [rbx(0.1, 0.09, 0.12, 0.004, [0, 0, 0])];
    for (let k = 0; k < 9; k++) al.push(bx(0.104, 0.002, 0.124, [0, -0.036 + k * 0.009, 0])); // plaka katmanları
    for (const q of [SOG_GIRIS, SOG_CIKIS]) al.push(cylY(0.011, 0.025, [q[0] - SOGUTUCU[0], -0.0575, q[2] - SOGUTUCU[2]], 14));
    al.push(bx(0.06, 0.035, 0.025, [0, 0.025, -0.0725])); // elektronik genleşme valfi bloğu
    al.push(cylY(0.008, 0.02, [-0.02, 0.05, -0.075], 10));
    part({
      id: 'batarya-sogutucusu',
      system: 'sogutma',
      variants: EV,
      at: SOGUTUCU,
      meshes: [mesh(S.merge(al), M.aluminyum)],
      detach: [0.1, 0.45, 0.1],
      explode: [0.15, 0.3, 0.1],
    });
  }

  // ---------------------------------------------------------------- Elektrikli su pompaları
  const pumpGeo = (outletUp) => {
    const pl = [
      cylX(0.042, 0.035, [0.02, 0, 0], 28),
      cylX(0.011, 0.03, [0.05, 0, 0], 14),
      cylX(0.014, 0.006, [0.062, 0, 0], 14),
      bx(0.03, 0.02, 0.025, [-0.03, 0.04, 0]),
    ];
    pl.push(outletUp ? cylY(0.011, 0.05, [0.02, 0.055, 0], 14) : cylY(0.011, 0.05, [0.02, -0.055, -0.03], 14));
    const al = [cylX(0.032, 0.065, [-0.03, 0, 0], 24), cylX(0.026, 0.008, [-0.066, 0, 0], 24)];
    return [S.merge(pl), S.merge(al)];
  };
  const PUMPS = [
    ['elektrikli-su-pompasi', POMPA_BATARYA, false, 1],
    ['elektrikli-su-pompasi-2', POMPA_MOTOR, true, -1],
  ];
  for (const [id, at, up, side] of PUMPS) {
    const [pl, al] = pumpGeo(up);
    part({
      id,
      info: 'elektrikli-su-pompasi',
      system: 'sogutma',
      variants: EV,
      at,
      meshes: [mesh(pl, M.plastik), mesh(al, M.aluminyum)],
      detach: [0.15, 0.4, side * 0.1],
      explode: [0.15, 0.2, side * 0.05],
    });
  }
  const P1_IN = [POMPA_BATARYA[0] + 0.065, POMPA_BATARYA[1], POMPA_BATARYA[2]];
  const P1_OUT = [POMPA_BATARYA[0] + 0.02, POMPA_BATARYA[1] - 0.08, POMPA_BATARYA[2] - 0.03];
  const P2_IN = [POMPA_MOTOR[0] + 0.065, POMPA_MOTOR[1], POMPA_MOTOR[2]];
  const P2_OUT = [POMPA_MOTOR[0] + 0.02, POMPA_MOTOR[1] + 0.08, POMPA_MOTOR[2]];

  // ---------------------------------------------------------------- Soğutma hatları
  {
    const LC = [1.45, 0.35, 0];
    const hoses = [];
    const clamps = [];
    const hose = (pts, r) => {
      hoses.push(tubeW(pts, LC, r, Math.max(12, pts.length * 5), 6));
      const n = pts.length;
      clamps.push(clamp(pts[0], sub(pts[1], pts[0]), LC, r + 0.002));
      clamps.push(clamp(pts[n - 1], sub(pts[n - 1], pts[n - 2]), LC, r + 0.002));
    };
    // batarya devresi: pompa → soğutma plakası → soğutucu (chiller) → pompa
    hose([[COLD_PORTS[0][0] + 0.004, 0.17, 0.3], [1.06, 0.19, 0.32], [1.2, 0.205, 0.36], [1.5, 0.215, 0.36], [1.62, 0.235, 0.33], [1.69, 0.27, 0.29], P1_OUT], 0.013);
    hose([[COLD_PORTS[1][0] + 0.004, 0.17, 0.42], [1.06, 0.19, 0.46], [1.4, 0.21, 0.47], [1.57, 0.3, 0.45], [1.64, 0.42, 0.38], [SOG_GIRIS[0], SOG_GIRIS[1] - 0.005, SOG_GIRIS[2]]], 0.013);
    hose([[SOG_CIKIS[0], SOG_CIKIS[1] - 0.005, SOG_CIKIS[2]], [1.775, 0.455, 0.285], [1.775, 0.405, 0.3], P1_IN], 0.011);
    // motor/invertör devresi: radyatör → pompa → invertör → motor → radyatör
    hose([RADYATOR_ALT, [1.88, 0.37, -0.3], [1.8, 0.44, -0.16], P2_IN], 0.016);
    hose([P2_OUT, [1.72, 0.62, -0.11], [1.68, 0.7, -0.1], INV_ON_PORT], 0.013);
    hose([INV_YAN_PORT, [1.455, 0.62, -0.215], [1.45, 0.575, -0.13], MOTOR_GIRIS], 0.012);
    hose([MOTOR_CIKIS, [1.56, 0.56, -0.17], [1.66, 0.565, -0.3], [1.8, 0.585, -0.41], [1.92, 0.63, -0.4], RADYATOR_UST], 0.016);
    part({
      id: 'sogutma-hatlari-ev',
      system: 'sogutma',
      variants: EV,
      at: LC,
      meshes: [mesh(S.merge(hoses), M.kaucuk), mesh(S.merge(clamps), M.celik)],
      detach: [0, 0.35, 0],
      explode: [0, 0.12, 0],
    });
  }
}
