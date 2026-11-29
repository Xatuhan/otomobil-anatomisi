/**
 * Fren sistemi: önde havalandırmalı disk, yüzer tek pistonlu kaliper ve balatalar;
 * arkada soğutma kanatçıklı kampana ve pabuç mekanizması; ana merkez + hazne,
 * içten yanmalıda vakumlu servo / EV'de elektrikli fren servosu, ABS hidrolik ünitesi,
 * dört köşeye giden fren hatları, 4 teker hız sensörü ve el freni teli.
 */
/** Yerel bağlantı sabitleri (dims.js ve wheels.js ile uyumlu). */
const FRONT_DISC_OFFSET = 0.082; // teker merkezinden içe (göbek flanşının hemen arkası)
const REAR_DRUM_OFFSET = 0.082;
const ABS_UNIT_AT = [1.20, 0.64, -0.45]; // dims.genlesmeKabi [1.20, 0.78, -0.56]'dan belirgin açık
const MASTER_CYL_X = 1.065;
const BOOSTER_X = 0.988;

/** Yay biçimli 2B sektör çokgeni (fren balatası ve kampana pabucu için). */
function arcPolygon(rIn, rOut, a0, a1, steps = 10, cx = 0, cy = 0) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push([cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut]);
  }
  for (let i = steps; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push([cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn]);
  }
  return pts;
}

/** ~280 mm havalandırmalı ön fren diski + göbek şapkası (+Z teker dış yüzüne bakar). */
function buildFrontDiscGeo(S) {
  const rotor = S.disc({ outer: 0.140, inner: 0.072, thickness: 0.024, vents: true, segments: 40 });
  // Göbek şapkası (teker göbeği flanşıyla çakışmaması için dış yüz +0.015'te biter)
  const hat = S.xf(
    S.lathe(
      [
        [0.074, -0.012],
        [0.074, 0.008],
        [0.070, 0.015],
        [0.032, 0.015],
        [0.032, 0.007],
        [0.064, 0.007],
        [0.064, -0.012],
      ],
      32,
    ),
    { r: [Math.PI / 2, 0, 0] },
  );
  return S.merge([rotor, hat]);
}

/** Yüzer tek pistonlu ön fren kaliperi (diskin arka kenarını kavrar; yerel eksenler dünyaya paralel). */
function buildCaliperGeo(S, side) {
  const s = side;
  const parts = [
    // Dış köprü sırtı (disk dış kenarının hemen arkasında)
    S.xf(S.roundedBox(0.030, 0.104, 0.088, 0.006), { p: [-0.038, 0, -s * 0.010] }),
    // Dış parmaklar (dış balata sırtına basar)
    S.xf(S.roundedBox(0.056, 0.030, 0.014, 0.004), { p: [-0.002, 0.032, s * 0.033] }),
    S.xf(S.roundedBox(0.056, 0.030, 0.014, 0.004), { p: [-0.002, -0.032, s * 0.033] }),
    // İç piston silindiri (hidrolik basınçla iç balatayı iter)
    S.xf(S.cyl(0.029, 0.030, 0.046, 22), { r: [Math.PI / 2, 0, 0], p: [0.004, 0, -s * 0.048] }),
    // Piston arka kubbesi + hava alma nipeli + hidrolik banjo bağlantısı
    S.xf(S.cyl(0.005, 0.005, 0.016, 8), { p: [-0.006, 0.036, -s * 0.052] }),
    S.xf(S.cyl(0.010, 0.010, 0.014, 6), { r: [0, 0, Math.PI / 2], p: [-0.022, 0.024, -s * 0.052] }),
    // Taşıyıcı çerçeve (aks taşıyıcı kaliper kulaklarına bağlanır)
    S.xf(S.roundedBox(0.072, 0.022, 0.020, 0.004), { p: [0.006, 0.064, -s * 0.032] }),
    S.xf(S.roundedBox(0.072, 0.022, 0.020, 0.004), { p: [0.006, -0.064, -s * 0.032] }),
    // Kılavuz pim körükleri
    S.xf(S.cyl(0.009, 0.009, 0.034, 10), { r: [Math.PI / 2, 0, 0], p: [-0.014, 0.058, -s * 0.044] }),
    S.xf(S.cyl(0.009, 0.009, 0.034, 10), { r: [Math.PI / 2, 0, 0], p: [-0.014, -0.058, -s * 0.044] }),
  ];
  return S.merge(parts);
}

/** İç ve dış ön fren balataları + metal sırt plakaları (diskin iki yüzüne 1,5 mm boşlukla). */
function buildBrakePadsGeo(S) {
  const a0 = Math.PI - 0.42;
  const a1 = Math.PI + 0.42;
  // Disk merkezi yerel [+0.106, 0, 0] konumundadır
  const padPts = arcPolygon(0.088, 0.135, a0, a1, 10, 0.106, 0);
  const backPts = arcPolygon(0.084, 0.139, a0 - 0.05, a1 + 0.05, 10, 0.106, 0);

  const parts = [];
  for (const s of [1, -1]) {
    parts.push(S.xf(S.extrudeProfile(padPts, 0.010, { bevel: 0.0015 }), { p: [0, 0, s * 0.0185] }));
    parts.push(S.xf(S.extrudeProfile(backPts, 0.0035, { bevel: 0.0008 }), { p: [0, 0, s * 0.0245] }));
  }
  return S.merge(parts);
}

/** ~228 mm kanatçıklı arka fren kampanası (+Z dış yüz, -Z pabuçlara açık iç boşluk). */
function buildRearDrumGeo(S) {
  return S.xf(
    S.lathe(
      [
        [0.108, -0.036],
        [0.115, -0.036],
        [0.115, -0.028],
        [0.120, -0.025],
        [0.115, -0.021],
        [0.120, -0.015],
        [0.115, -0.011],
        [0.114, 0.010],
        [0.106, 0.014],
        [0.032, 0.014],
        [0.032, 0.006],
        [0.102, 0.006],
        [0.108, 0.0],
        [0.108, -0.036],
      ],
      36,
    ),
    { r: [Math.PI / 2, 0, 0] },
  );
}

/** Arka kampana içi pabuç takımı: fren tablası + iki kavisli pabuç + teker silindiri + yaylar. */
function buildRearShoesGeo(S) {
  const parts = [
    // Sac fren tablası (-Z'de torsiyon kirişi flanşına oturur)
    S.xf(S.disc({ outer: 0.116, inner: 0.028, thickness: 0.006, segments: 32 }), { p: [0, 0, -0.028] }),
    // Ön (birincil) ve arka (ikincil) kavisli fren pabuçları
    S.xf(S.extrudeProfile(arcPolygon(0.088, 0.103, -1.05, 1.05, 10), 0.030, { bevel: 0.0015 }), { p: [0, 0, -0.006] }),
    S.xf(S.extrudeProfile(arcPolygon(0.088, 0.103, Math.PI - 1.05, Math.PI + 1.05, 10), 0.030, { bevel: 0.0015 }), {
      p: [0, 0, -0.006],
    }),
    // Pabuç iç gövde destek sacları
    S.xf(S.extrudeProfile(arcPolygon(0.072, 0.090, -0.95, 0.95, 8), 0.006, { bevel: 0.001 }), { p: [0, 0, -0.008] }),
    S.xf(S.extrudeProfile(arcPolygon(0.072, 0.090, Math.PI - 0.95, Math.PI + 0.95, 8), 0.006, { bevel: 0.001 }), {
      p: [0, 0, -0.008],
    }),
    // Üst çift pistonlu teker fren silindiri
    S.xf(S.cyl(0.013, 0.013, 0.056, 16), { r: [0, 0, Math.PI / 2], p: [0, 0.074, -0.010] }),
    // Alt dayama pimi
    S.xf(S.roundedBox(0.032, 0.018, 0.024, 0.003), { p: [0, -0.078, -0.010] }),
    // Otomatik ayar çubuğu ve geri çekme yayları
    S.xf(S.cyl(0.005, 0.005, 0.132, 10), { r: [0, 0, Math.PI / 2], p: [0, 0.044, -0.008] }),
    S.xf(S.cyl(0.004, 0.004, 0.120, 8), { r: [0, 0, Math.PI / 2], p: [0, -0.048, -0.008] }),
  ];
  return S.merge(parts);
}

/** Tandem fren ana merkezi (alüminyum gövde + yarı saydam hidrolik haznesi). */
function buildMasterCylinderGeos(S) {
  const body = S.merge([
    // Tandem ana silindir borusu
    S.xf(S.cyl(0.018, 0.020, 0.125, 20), { r: [0, 0, Math.PI / 2], p: [0.022, 0, 0] }),
    // Servoya bağlantı flanşı (2 saplama kulağı)
    S.xf(S.roundedBox(0.014, 0.048, 0.092, 0.005), { p: [-0.038, 0, 0] }),
    // İki devreli (birincil/ikincil) yan hidrolik çıkış rakorları
    S.xf(S.cyl(0.007, 0.007, 0.022, 6), { r: [Math.PI / 2, 0, 0], p: [0.005, -0.004, -0.020] }),
    S.xf(S.cyl(0.007, 0.007, 0.022, 6), { r: [Math.PI / 2, 0, 0], p: [0.042, -0.004, -0.020] }),
  ]);

  const reservoir = S.merge([
    // İki besleme boğazı
    S.xf(S.cyl(0.009, 0.009, 0.018, 12), { p: [0.002, 0.020, 0] }),
    S.xf(S.cyl(0.009, 0.009, 0.018, 12), { p: [0.042, 0.020, 0] }),
    // Yarı saydam fren hidroliği haznesi
    S.xf(S.roundedBox(0.095, 0.048, 0.056, 0.008), { p: [0.022, 0.048, 0] }),
    // Dolum kapağı ve seviye sensörü çıkıntısı
    S.xf(S.cyl(0.019, 0.019, 0.016, 18), { p: [0.022, 0.078, 0] }),
    S.xf(S.roundedBox(0.022, 0.018, 0.018, 0.003), { p: [-0.030, 0.048, 0] }),
  ]);

  return { body, reservoir };
}

/** Vakumlu fren servosu (içten yanmalı türler: V.ICE). */
function buildVacuumBoosterGeo(S) {
  const drum = S.xf(
    S.lathe(
      [
        [0.0, -0.036],
        [0.092, -0.036],
        [0.108, -0.022],
        [0.114, -0.004],
        [0.118, 0.0],
        [0.114, 0.004],
        [0.108, 0.022],
        [0.092, 0.036],
        [0.0, 0.036],
      ],
      32,
    ),
    { r: [0, 0, -Math.PI / 2] },
  );
  // Vakum çekvalfi ve hortum ucu + arka pedal itme çubuğu körüğü
  const valve = S.xf(S.cyl(0.009, 0.011, 0.028, 12), { r: [0, 0, Math.PI / 2], p: [0.042, 0.056, -0.048] });
  const stub = S.xf(S.cyl(0.006, 0.006, 0.048, 10), { r: [Math.PI / 2, 0, 0], p: [0.052, 0.056, -0.072] });
  const rearCollar = S.xf(S.cyl(0.024, 0.028, 0.022, 16), { r: [0, 0, Math.PI / 2], p: [-0.042, 0, 0] });
  return S.merge([drum, valve, stub, rearCollar]);
}

/** Elektrikli fren servosu — iBooster (yalnızca EV). */
function buildElectricBoosterGeo(S) {
  const parts = [
    // Kompakt elektro-mekanik dişli kutusu gövdesi
    S.xf(S.roundedBox(0.072, 0.116, 0.112, 0.008), { p: [0, 0, 0] }),
    // Arka yangın duvarı bağlantı flanşı
    S.xf(S.cyl(0.026, 0.030, 0.024, 16), { r: [0, 0, Math.PI / 2], p: [-0.042, 0, 0] }),
    // Yan kanatçıklı fırçasız elektrik motoru
    S.xf(S.ribbedCylinder({ r: 0.035, h: 0.092, ribs: 8, depth: 0.0035 }), {
      r: [Math.PI / 2, 0, 0],
      p: [0.006, -0.010, -0.098],
    }),
    // Üst kontrol elektroniği kapağı ve soketi
    S.xf(S.roundedBox(0.064, 0.028, 0.088, 0.005), { p: [0, 0.068, -0.015] }),
    S.xf(S.roundedBox(0.022, 0.022, 0.026, 0.003), { p: [0.036, 0.068, -0.035] }),
  ];
  return S.merge(parts);
}

/** ABS / ESP hidrolik kontrol ünitesi (alüminyum valf bloğu + pompa motoru + siyah ECU). */
function buildAbsUnitGeos(S) {
  const hcuParts = [
    // İşlenmiş alüminyum hidrolik valf bloğu
    S.xf(S.roundedBox(0.084, 0.080, 0.064, 0.005), { p: [0, 0, -0.014] }),
    // Ön geri dönüş elektrik pompası silindiri
    S.xf(S.cyl(0.030, 0.031, 0.062, 22), { r: [0, 0, Math.PI / 2], p: [0.070, 0, -0.014] }),
    // Alt montaj braketi
    S.xf(S.roundedBox(0.092, 0.012, 0.090, 0.003), { p: [0, -0.046, 0] }),
  ];
  // Üstte 6 adet fren hattı rakor girişi (2 ana merkez + 4 teker)
  for (let i = 0; i < 6; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    hcuParts.push(
      S.xf(S.cyl(0.0065, 0.0065, 0.016, 6), {
        p: [-0.024 + col * 0.024, 0.046, -0.028 + row * 0.026],
      }),
    );
  }

  const ecuParts = [
    // Siyah elektronik kontrol modülü + solenoid bobin kapağı
    S.xf(S.roundedBox(0.084, 0.080, 0.034, 0.005), { p: [0, 0, 0.036] }),
    // Çok pinli kablo soketi
    S.xf(S.roundedBox(0.042, 0.024, 0.026, 0.004), { p: [-0.048, 0.012, 0.038] }),
  ];

  return {
    hcu: S.merge(hcuParts),
    ecu: S.merge(ecuParts),
  };
}

/** Ana merkezden ABS'ye ve ABS'den dört köşeye uzanan sert fren hatları (S.tube). */
function buildBrakeLinesGeo(S, D) {
  const at = [0, 0.45, 0];
  const loc = (pts) => pts.map(([x, y, z]) => [x - at[0], y - at[1], z - at[2]]);

  const [ax, ay, az] = ABS_UNIT_AT;
  const fz = D.onIz / 2 - FRONT_DISC_OFFSET; // 0.688
  const rz = D.arkaIz / 2 - REAR_DRUM_OFFSET; // 0.678

  const routes = [
    // 1. Ana merkez birincil devre → ABS
    [
      [MASTER_CYL_X + 0.005, D.frenMerkezi[1] - 0.004, D.frenMerkezi[2] - 0.022],
      [1.01, 0.80, 0.30],
      [0.975, 0.77, 0.04],
      [0.975, 0.74, -0.34],
      [1.12, 0.70, az + 0.01],
      [ax - 0.012, ay + 0.048, az - 0.02],
    ],
    // 2. Ana merkez ikincil devre → ABS
    [
      [MASTER_CYL_X + 0.042, D.frenMerkezi[1] - 0.004, D.frenMerkezi[2] - 0.022],
      [1.03, 0.785, 0.28],
      [0.985, 0.755, 0.04],
      [0.985, 0.725, -0.36],
      [1.14, 0.695, az - 0.01],
      [ax + 0.012, ay + 0.048, az - 0.02],
    ],
    // 3. ABS → Ön sağ kaliper
    [
      [ax + 0.024, ay + 0.048, az - 0.01],
      [1.24, 0.56, -0.52],
      [1.22, 0.42, -0.59],
      [D.onAksX - 0.125, D.tekerYaricap + 0.025, -(fz - 0.052)],
    ],
    // 4. ABS → Ön sol kaliper
    [
      [ax - 0.024, ay + 0.048, az + 0.005],
      [1.01, 0.66, -0.35],
      [0.99, 0.61, 0.0],
      [1.01, 0.54, 0.42],
      [1.14, 0.42, 0.58],
      [D.onAksX - 0.125, D.tekerYaricap + 0.025, fz - 0.052],
    ],
    // 5. ABS → Arka sağ kampana (taban üstünden y=0.275, EV bataryasından açık)
    [
      [ax + 0.012, ay + 0.048, az + 0.01],
      [1.04, 0.48, -0.38],
      [0.96, 0.282, -0.18],
      [0.15, 0.275, -0.15],
      [-0.95, 0.275, -0.18],
      [-1.16, 0.295, -0.48],
      [D.arkaAksX, D.tekerYaricap + 0.072, -(rz - 0.040)],
    ],
    // 6. ABS → Arka sol kampana
    [
      [ax - 0.012, ay + 0.048, az + 0.01],
      [1.02, 0.46, -0.36],
      [0.96, 0.282, -0.15],
      [0.15, 0.275, -0.13],
      [-0.95, 0.275, -0.14],
      [-1.12, 0.295, 0.16],
      [-1.16, 0.295, 0.48],
      [D.arkaAksX, D.tekerYaricap + 0.072, rz - 0.040],
    ],
  ];

  const geos = routes.map((pts, i) =>
    S.tube(loc(pts), 0.004, { segments: i >= 4 ? 26 : 20, radial: 6, tension: 0.3 }),
  );
  return { at, geo: S.merge(geos) };
}

/** Kompakt Hall etkili teker hız sensörü (ABS sensörü) + kısa kablo kuyruğu. */
function buildAbsSensorGeo(S, side) {
  const s = side;
  const parts = [
    // Manyetik okuyucu prob (göbek rulmanı yönüne bakar)
    S.xf(S.cyl(0.0055, 0.006, 0.026, 12), { p: [0, -0.010, 0] }),
    // Bağlantı kulağı ve sabitleme cıvatası
    S.xf(S.roundedBox(0.022, 0.010, 0.014, 0.002), { p: [0.008, 0.004, 0] }),
    S.xf(S.cyl(0.004, 0.004, 0.014, 6), { p: [0.014, 0.006, 0] }),
    // Kısa sensör kablosu kuyruğu
    S.tube(
      [
        [0, 0.004, 0],
        [-0.010, 0.022, -s * 0.012],
        [-0.028, 0.038, -s * 0.032],
      ],
      0.0028,
      { segments: 10, radial: 6 },
    ),
  ];
  return S.merge(parts);
}

/** El freni mekanik çelik halatları (dengeleme çubuğundan iki arka kampana tablasına). */
function buildHandbrakeCableGeo(S, D) {
  const at = [-0.65, 0.285, 0];
  const loc = (pts) => pts.map(([x, y, z]) => [x - at[0], y - at[1], z - at[2]]);
  const rz = D.arkaIz / 2 - REAR_DRUM_OFFSET - 0.040; // ~0.638

  const parts = [
    // El freni kolundan dengeleme çubuğuna ana çekme çubuğu (tünel içinde y=0.285 > EV bataryası 0.25)
    S.xf(S.cyl(0.0045, 0.0045, 0.24, 10), { r: [0, 0, Math.PI / 2], p: [0.60, 0, 0] }),
    // Eşitleyici (dengeleme) T çubuğu
    S.xf(S.roundedBox(0.018, 0.014, 0.092, 0.003), { p: [0.48, 0, 0] }),
  ];

  for (const side of [1, -1]) {
    const pts = [
      [-0.17, 0.285, side * 0.038],
      [-0.45, 0.282, side * 0.075],
      [-0.86, 0.282, side * 0.13],
      [-1.15, 0.278, side * 0.44],
      [D.arkaAksX, D.tekerYaricap - 0.038, side * rz],
    ];
    parts.push(S.tube(loc(pts), 0.0045, { segments: 20, radial: 6, tension: 0.35 }));
  }
  return { at, geo: S.merge(parts) };
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;

  const frontDiscGeo = buildFrontDiscGeo(S);
  const frontPadsGeo = buildBrakePadsGeo(S);
  const rearDrumGeo = buildRearDrumGeo(S);
  const rearShoesGeo = buildRearShoesGeo(S);

  const frontZ = D.onIz / 2 - FRONT_DISC_OFFSET;
  const rearZ = D.arkaIz / 2 - REAR_DRUM_OFFSET;

  // 1–5. Teker köşelerindeki disk, kaliper, balata, kampana ve pabuçlar (10 parça, 10 mesh)
  for (const [label, side] of [
    ['sol', 1],
    ['sag', -1],
  ]) {
    const symRot = side > 0 ? [0, 0, 0] : [0, Math.PI, 0];

    // Havalandırmalı ön fren diski (1 mesh)
    part({
      id: `on-fren-diski-${label}`,
      info: 'on-fren-diski',
      system: 'fren',
      variants: V.ALL,
      at: [D.onAksX, D.tekerYaricap, side * frontZ],
      rot: symRot,
      meshes: [mesh(frontDiscGeo, M.celik)],
      detach: [0, 0, side * 0.42],
      explode: [0.30, 0, side * 0.56],
    });

    // Yüzer ön kaliper (1 mesh)
    part({
      id: `on-kaliper-${label}`,
      info: 'on-kaliper',
      system: 'fren',
      variants: V.ALL,
      at: [D.onAksX - 0.118, D.tekerYaricap, side * frontZ],
      meshes: [mesh(buildCaliperGeo(S, side), M.dokum)],
      detach: [-0.15, 0.12, side * 0.45],
      explode: [0.22, 0.10, side * 0.62],
    });

    // Ön fren balataları (1 mesh)
    part({
      id: `fren-balatasi-${label}`,
      info: 'fren-balatasi',
      system: 'fren',
      variants: V.ALL,
      at: [D.onAksX - 0.106, D.tekerYaricap, side * frontZ],
      meshes: [mesh(frontPadsGeo, M.kaucuk)],
      detach: [-0.12, 0.18, side * 0.48],
      explode: [0.26, 0.15, side * 0.65],
    });

    // Arka fren kampanası (1 mesh)
    part({
      id: `arka-kampana-${label}`,
      info: 'arka-kampana',
      system: 'fren',
      variants: V.ALL,
      at: [D.arkaAksX, D.tekerYaricap, side * rearZ],
      rot: symRot,
      meshes: [mesh(rearDrumGeo, M.dokum)],
      detach: [0, 0, side * 0.42],
      explode: [-0.30, 0, side * 0.58],
    });

    // Arka fren pabuç takımı (1 mesh)
    part({
      id: `arka-fren-pabucu-${label}`,
      info: 'arka-fren-pabucu',
      system: 'fren',
      variants: V.ALL,
      at: [D.arkaAksX, D.tekerYaricap, side * (rearZ - 0.010)],
      rot: symRot,
      meshes: [mesh(rearShoesGeo, M.celikKoyu)],
      detach: [0, 0, side * 0.34],
      explode: [-0.28, 0, side * 0.46],
    });
  }

  // 6. Fren ana merkezi + hidrolik haznesi (2 mesh)
  const mcGeos = buildMasterCylinderGeos(S);
  part({
    id: 'fren-ana-merkezi',
    system: 'fren',
    variants: V.ALL,
    at: [MASTER_CYL_X, D.frenMerkezi[1], D.frenMerkezi[2]],
    meshes: [mesh(mcGeos.body, M.aluminyum), mesh(mcGeos.reservoir, M.plastikAcik)],
    detach: [0.28, 0.25, 0],
    explode: [0.18, 0.30, 0.18],
  });

  // 7. Vakumlu fren servosu — yalnızca içten yanmalı (1 mesh)
  part({
    id: 'fren-servosu',
    system: 'fren',
    variants: V.ICE,
    at: [BOOSTER_X, D.frenMerkezi[1], D.frenMerkezi[2]],
    meshes: [mesh(buildVacuumBoosterGeo(S), M.celikKoyu)],
    detach: [0.22, 0.25, 0],
    explode: [0.10, 0.26, 0.16],
  });

  // 8. Elektrikli fren servosu — yalnızca EV (1 mesh)
  part({
    id: 'elektrikli-fren-servosu',
    system: 'fren',
    variants: ['ev'],
    at: [BOOSTER_X, D.frenMerkezi[1], D.frenMerkezi[2]],
    meshes: [mesh(buildElectricBoosterGeo(S), M.aluminyum)],
    detach: [0.22, 0.25, 0],
    explode: [0.10, 0.26, 0.16],
  });

  // 9. ABS / ESP hidrolik ünitesi (2 mesh: alüminyum HCU + siyah ECU)
  const absGeos = buildAbsUnitGeos(S);
  part({
    id: 'abs-unitesi',
    system: 'fren',
    variants: V.ALL,
    at: ABS_UNIT_AT,
    meshes: [mesh(absGeos.hcu, M.aluminyum), mesh(absGeos.ecu, M.plastik)],
    detach: [0, 0.45, 0],
    explode: [0.18, 0.25, -0.25],
  });

  // 10. Fren hatları (1 mesh)
  const lines = buildBrakeLinesGeo(S, D);
  part({
    id: 'fren-hatlari',
    system: 'fren',
    variants: V.ALL,
    at: lines.at,
    meshes: [mesh(lines.geo, M.bakir)],
    detach: [0, -0.35, 0],
    explode: [0, -0.22, 0],
  });

  // 11. ABS teker hız sensörleri — 4 köşe (4 mesh)
  const sensorCorners = [
    ['on-sol', D.onAksX, 1, frontZ - 0.036],
    ['on-sag', D.onAksX, -1, frontZ - 0.036],
    ['arka-sol', D.arkaAksX, 1, rearZ - 0.044],
    ['arka-sag', D.arkaAksX, -1, rearZ - 0.044],
  ];
  for (const [name, x, side, absZ] of sensorCorners) {
    part({
      id: `abs-sensoru-${name}`,
      info: 'abs-sensoru',
      system: 'fren',
      variants: V.ALL,
      at: [x, D.tekerYaricap + 0.052, side * absZ],
      meshes: [mesh(buildAbsSensorGeo(S, side), M.plastik)],
      detach: [0, 0.22, side * 0.30],
      explode: [x > 0 ? 0.25 : -0.25, 0.16, side * 0.42],
    });
  }

  // 12. El freni teli (1 mesh)
  const handbrake = buildHandbrakeCableGeo(S, D);
  part({
    id: 'el-freni-teli',
    system: 'fren',
    variants: V.ALL,
    at: handbrake.at,
    meshes: [mesh(handbrake.geo, M.celikKoyu)],
    detach: [0, -0.35, 0],
    explode: [-0.15, -0.25, 0],
  });
}
