/**
 * İç mekân: ön ve arka koltuklar, emniyet kemerleri, hava yastıkları (sürücü, yolcu, yan perde),
 * gösterge paneli ve tablosu, orta konsol, pedallar, vites kolu/seçicisi ve el freni.
 * Direksiyon simidi steering.js içinde modellenir; burada yer almaz.
 */
import { Vector3 } from 'three';

function toLocal(geo, at) {
  geo.translate(-at[0], -at[1], -at[2]);
  return geo;
}

function beamBetween(S, p0, p1, w, h) {
  const a = new Vector3(...p0);
  const b = new Vector3(...p1);
  const dir = new Vector3().subVectors(b, a);
  const len = dir.length();
  const mid = new Vector3().addVectors(a, b).multiplyScalar(0.5);
  const g = S.box(w, len, h);
  const yaw = Math.atan2(dir.x, dir.z);
  const horiz = Math.hypot(dir.x, dir.z);
  const pitch = Math.atan2(horiz, dir.y);
  S.xf(g, { r: [pitch, 0, 0] });
  S.xf(g, { r: [0, yaw, 0], p: [mid.x, mid.y, mid.z] });
  return g;
}

/** Ergonomik ön koltuk: yan destekli minder, eğimli sırtlık, koltuk başlığı + çelik kızak rayları. */
function buildFrontSeat(S) {
  const fabric = [];
  // Oturma minderi (ön kenar hafif kalkık)
  fabric.push(S.xf(S.roundedBox(0.47, 0.105, 0.35, 0.032, 3), { r: [0, 0, 0.08], p: [0.02, -0.04, 0] }));
  // Yan uyluk destek yastıkları (bolsters)
  for (const s of [1, -1]) {
    fabric.push(
      S.xf(S.roundedBox(0.44, 0.12, 0.086, 0.03, 3), {
        r: [s * -0.18, 0, 0.11],
        p: [0.01, -0.015, s * 0.188],
      }),
    );
  }

  // Sırtlık (~16° arkaya yatık: +Z ekseni etrafında +0.28 rad)
  fabric.push(S.xf(S.roundedBox(0.11, 0.56, 0.34, 0.035, 3), { r: [0, 0, 0.28], p: [-0.24, 0.25, 0] }));
  // Bel desteği kabartması
  fabric.push(S.xf(S.roundedBox(0.055, 0.18, 0.28, 0.024, 2), { r: [0, 0, 0.24], p: [-0.185, 0.15, 0] }));
  // Yan gövde destek yastıkları (omuz/sırt bolsters)
  for (const s of [1, -1]) {
    fabric.push(
      S.xf(S.roundedBox(0.14, 0.48, 0.086, 0.03, 3), {
        r: [s * -0.14, s * 0.22, 0.28],
        p: [-0.215, 0.25, s * 0.185],
      }),
    );
  }
  // Koltuk başlığı (y toplam ~0.52 + 0.72 = 1.24, tavan altı ferah)
  fabric.push(S.xf(S.roundedBox(0.105, 0.185, 0.23, 0.036, 3), { r: [0, 0, 0.18], p: [-0.33, 0.65, 0] }));

  // Metal alt kızak rayları (taban sacı y=0.275'e oturur -> yerel y = -0.245) + başlık milleri
  const metal = [];
  for (const s of [1, -1]) {
    // Alt kızak rayı
    metal.push(S.xf(S.roundedBox(0.46, 0.034, 0.036, 0.005, 2), { p: [0.0, -0.225, s * 0.175] }));
    // Kızak → minder bağlantı ayakları
    metal.push(beamBetween(S, [0.16, -0.21, s * 0.175], [0.14, -0.09, s * 0.175], 0.028, 0.028));
    metal.push(beamBetween(S, [-0.16, -0.21, s * 0.175], [-0.15, -0.10, s * 0.175], 0.028, 0.028));
    // Başlık krom/çelik milleri
    metal.push(S.xf(S.cyl(0.007, 0.007, 0.12, 10), { r: [0, 0, 0.24], p: [-0.32, 0.54, s * 0.068] }));
  }
  // Alt enine bağlantı borusu + sırtlık menteşe mekanizması
  metal.push(S.xf(S.cyl(0.015, 0.015, 0.36, 12), { r: [Math.PI / 2, 0, 0], p: [0.02, -0.13, 0] }));
  metal.push(S.xf(S.cyl(0.022, 0.022, 0.42, 12), { r: [Math.PI / 2, 0, 0], p: [-0.18, -0.02, 0] }));

  return { fabricGeo: S.merge(fabric), metalGeo: S.merge(metal) };
}

/** 60/40 katlanabilir arka koltuk sırası + 3 başlık. */
function buildRearSeat(S) {
  const parts = [];
  // Oturma minderi (arka yükselti y=0.45 üstüne oturur)
  parts.push(S.xf(S.roundedBox(0.49, 0.125, 1.30, 0.038, 3), { r: [0, 0, 0.07], p: [0.02, -0.03, 0] }));
  // Sol ve sağ yan oturma destek yastıkları
  for (const s of [1, -1]) {
    parts.push(S.xf(S.roundedBox(0.46, 0.08, 0.11, 0.028, 2), { r: [0, 0, 0.08], p: [0.02, 0.02, s * 0.59] }));
  }
  // Arka sırtlık (~18° yatık)
  parts.push(S.xf(S.roundedBox(0.12, 0.53, 1.28, 0.036, 3), { r: [0, 0, 0.31], p: [-0.26, 0.24, 0] }));
  // Dış yan omuz destekleri
  for (const s of [1, -1]) {
    parts.push(S.xf(S.roundedBox(0.14, 0.46, 0.11, 0.03, 2), { r: [0, 0, 0.31], p: [-0.23, 0.24, s * 0.58] }));
  }
  // 3 adet başlık (sağ, orta, sol)
  for (const [hz, hh] of [
    [-0.43, 0.175],
    [0, 0.145],
    [0.43, 0.175],
  ]) {
    parts.push(S.xf(S.roundedBox(0.095, hh, 0.21, 0.032, 3), { r: [0, 0, 0.22], p: [-0.36, 0.58, hz] }));
  }
  return S.merge(parts);
}

/** Üç noktalı gergili emniyet kemeri (B direği makarası, üst D-halkası, şeritler ve kilit tokası). */
function buildSeatbelt(S, side) {
  const parts = [];
  // Alt B direği sarma makarası + piroteknik ön gergi silindiri
  parts.push(S.xf(S.cyl(0.044, 0.044, 0.055, 16), { r: [Math.PI / 2, 0, 0], p: [-0.15, 0.37, side * 0.725] }));
  parts.push(S.xf(S.cyl(0.016, 0.016, 0.19, 10), { p: [-0.15, 0.50, side * 0.735] }));
  // Üst D-halkası askı braketi (B direği üst)
  parts.push(S.xf(S.roundedBox(0.045, 0.075, 0.026, 0.008, 2), { p: [-0.155, 1.15, side * 0.675] }));
  // Dikey şerit (makaradan üst D-halkasına)
  parts.push(beamBetween(S, [-0.15, 0.39, side * 0.72], [-0.155, 1.14, side * 0.68], 0.044, 0.006));
  // Çapraz göğüs şeridi (D-halkasından orta konsol yanındaki tokaya)
  parts.push(
    S.tube(
      [
        [-0.155, 1.14, side * 0.67],
        [-0.12, 0.92, side * 0.52],
        [-0.08, 0.71, side * 0.34],
        [-0.11, 0.52, side * 0.155],
      ],
      0.014,
      { segments: 18, radial: 6 },
    ),
  );
  // Bel şeridi (dış eşik ankrajından tokaya)
  parts.push(
    S.tube(
      [
        [-0.14, 0.34, side * 0.68],
        [-0.06, 0.50, side * 0.44],
        [-0.11, 0.52, side * 0.155],
      ],
      0.013,
      { segments: 12, radial: 6 },
    ),
  );
  // Kilit tokası + esnek sap (orta konsol yanında)
  parts.push(S.xf(S.roundedBox(0.058, 0.078, 0.032, 0.006, 2), { r: [0, 0, -0.35], p: [-0.11, 0.51, side * 0.15] }));
  parts.push(beamBetween(S, [-0.14, 0.34, side * 0.15], [-0.11, 0.48, side * 0.15], 0.018, 0.012));

  return S.merge(parts);
}

/** Tam genişlik gösterge paneli (torpido üstü, havalandırma ızgaraları, torpido gözü, ekran çerçevesi). */
function buildDashboard(S) {
  const parts = [];
  // Ana üst gövde (ön cam altına doğru eğimli)
  parts.push(S.xf(S.roundedBox(0.3, 0.11, 1.44, 0.032, 3), { r: [0, 0, -0.10], p: [0.7, 0.945, 0] }));
  // Orta göğüs alın bandı (kabin tarafına bakan yumuşak yüzey)
  parts.push(S.xf(S.roundedBox(0.18, 0.17, 1.44, 0.028, 3), { p: [0.64, 0.85, 0] }));
  // Sürücü gösterge siperliği (gosterge-tablosu'nu çevreleyen kavisli başlık)
  parts.push(S.xf(S.roundedBox(0.19, 0.135, 0.42, 0.038, 3), { p: [0.632, 1.012, 0.37] }));
  // Yolcu tarafı alt torpido gözü gövdesi (HVAC ve yolcu hava yastığı boşluğu korunur)
  parts.push(S.xf(S.roundedBox(0.20, 0.19, 0.54, 0.022, 2), { r: [0, 0, 0.18], p: [0.68, 0.70, -0.39] }));
  // Sürücü diz altı kaplama paneli (direksiyon kolonu yanları)
  parts.push(S.xf(S.roundedBox(0.14, 0.14, 0.42, 0.018, 2), { r: [0, 0, 0.2], p: [0.67, 0.70, 0.44] }));
  // Orta multimedya ekran çerçevesi (modern üst yerleşimli ekran)
  parts.push(S.xf(S.roundedBox(0.032, 0.145, 0.245, 0.01, 2), { r: [0, 0, -0.15], p: [0.60, 1.005, 0] }));
  // 4 adet havalandırma menfezi çerçevesi
  for (const vz of [-0.60, -0.10, 0.10, 0.62]) {
    parts.push(S.xf(S.roundedBox(0.045, 0.052, 0.115, 0.008, 2), { p: [0.56, 0.865, vz] }));
  }
  return S.merge(parts);
}

/** Gösterge tablosu (sürücü önünde iki dairesel kadran halkası + orta bilgi ekranı). */
function buildInstrumentCluster(S) {
  const parts = [];
  // Arka muhafaza kutusu
  parts.push(S.xf(S.roundedBox(0.075, 0.125, 0.34, 0.016, 2), { r: [0, 0, -0.22], p: [0.02, 0, 0] }));
  // Hız ve devir saati kadran çerçeve halkaları (torus, sürücüye -X bakar)
  for (const dz of [-0.095, 0.095]) {
    parts.push(S.xf(S.torus(0.046, 0.007, 8, 24), { r: [0, Math.PI / 2, 0], p: [-0.022, 0.002, dz] }));
  }
  // Orta dijital yol bilgisayarı ekranı
  parts.push(S.xf(S.roundedBox(0.016, 0.078, 0.076, 0.005, 2), { r: [0, 0, -0.22], p: [-0.02, 0, 0] }));
  return S.merge(parts);
}

/** Orta konsol (şelale klima kontrol paneli, vites tablası, bardaklıklar, kol dayama). */
function buildCenterConsole(S) {
  const parts = [];
  // Alt tünel gövdesi (y = 0.36 tünel üstünden 0.51'e)
  parts.push(S.xf(S.roundedBox(0.92, 0.145, 0.25, 0.025, 3), { p: [0.12, 0.44, 0] }));
  // Ön şelale klima kontrol sütunu (konsoldan gösterge paneline yükselen eğimli kısım)
  parts.push(S.xf(S.roundedBox(0.16, 0.34, 0.24, 0.024, 3), { r: [0, 0, -0.42], p: [0.53, 0.65, 0] }));
  // 3 adet klima çevirme düğmesi
  for (const kz of [-0.068, 0, 0.068]) {
    parts.push(S.xf(S.cyl(0.018, 0.02, 0.018, 16), { r: [0, 0, Math.PI / 2 - 0.42], p: [0.46, 0.68, kz] }));
  }
  // Vites/seçici çevre çerçevesi (x = 0.36 etrafında)
  parts.push(S.xf(S.roundedBox(0.22, 0.032, 0.19, 0.01, 2), { p: [0.36, 0.51, 0] }));
  // İki adet bardaklık halkası
  for (const cx of [0.16, 0.05]) {
    parts.push(S.xf(S.torus(0.038, 0.009, 8, 20), { r: [Math.PI / 2, 0, 0], p: [cx, 0.515, -0.02] }));
  }
  // Kapaklı orta kol dayama ve eşya gözü
  parts.push(S.xf(S.roundedBox(0.36, 0.14, 0.22, 0.028, 3), { p: [-0.18, 0.56, 0] }));
  parts.push(S.xf(S.roundedBox(0.37, 0.048, 0.23, 0.022, 3), { p: [-0.18, 0.64, 0] }));
  return S.merge(parts);
}

/** Pedal (askı braketi + kavisli kol + kaburgalı basma pedi). */
function buildPedal(S, { padW, padH, offsetX = 0, tall = false }) {
  const parts = [];
  // Üst pedal kutusu menteşesi
  parts.push(S.xf(S.cyl(0.012, 0.012, 0.038, 12), { r: [Math.PI / 2, 0, 0], p: [0.07, 0.19, 0] }));
  // Kavisli çelik kol
  parts.push(
    S.tube(
      [
        [0.07, 0.19, 0],
        [0.055, 0.10, 0],
        [offsetX + 0.015, 0.015, 0],
        [offsetX, -0.02, 0],
      ],
      0.0085,
      { segments: 12, radial: 8 },
    ),
  );
  // Basma pedi (sürücü ayağına uygun ~32° eğimli)
  const tilt = tall ? -0.45 : -0.52;
  parts.push(S.xf(S.roundedBox(0.016, padH, padW, 0.004, 2), { r: [0, 0, tilt], p: [offsetX - 0.01, -0.025, 0] }));
  return S.merge(parts);
}

export function build(ctx) {
  const { S, M, D, V, mesh, part } = ctx;

  // 1–2. Ön koltuklar (sol sürücü / sağ yolcu, 2 mesh her biri)
  const seat = buildFrontSeat(S);
  for (const [tag, z, side] of [
    ['sol', D.surucuZ, 1],
    ['sag', D.yolcuZ, -1],
  ]) {
    part({
      id: `on-koltuk-${tag}`,
      info: 'on-koltuk',
      system: 'ic',
      variants: V.ALL,
      at: [D.onKoltukX, D.koltukOturmaY, z],
      meshes: [mesh(seat.fabricGeo, M.kumas), mesh(seat.metalGeo, M.celikKoyu)],
      detach: [0, 0.55, side * 0.35],
      explode: [0.02, 0.38, side * 0.25],
    });
  }

  // 3. Arka koltuk — 1 mesh
  part({
    id: 'arka-koltuk',
    info: 'arka-koltuk',
    system: 'ic',
    variants: V.ALL,
    at: [D.arkaKoltukX, 0.54, 0],
    meshes: [mesh(buildRearSeat(S), M.kumas)],
    detach: [0, 0.55, 0],
    explode: [-0.18, 0.38, 0],
  });

  // 4–5. Emniyet kemerleri (sol / sağ, 1 mesh her biri)
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'sol' : 'sag';
    const bAt = [-0.14, 0.74, side * 0.48];
    part({
      id: `emniyet-kemeri-${tag}`,
      info: 'emniyet-kemeri',
      system: 'ic',
      variants: V.ALL,
      at: bAt,
      meshes: [mesh(toLocal(buildSeatbelt(S, side), bAt), M.plastik)],
      detach: [0, 0.22, side * 0.45],
      explode: [0, 0.3, side * 0.42],
    });
  }

  // 6. Sürücü hava yastığı (direksiyon simidi göbeğinde, D.direksiyonMerkez, ~22° sürücüye eğik)
  const driverAbGeo = S.merge([
    // Göbek kapağı (sürücüye bakan yumuşak yastık kapağı)
    S.xf(S.roundedBox(0.048, 0.125, 0.145, 0.022, 3), { p: [-0.01, 0, 0] }),
    // Piroteknik şişirici (inflator) silindiri (direksiyon mili tarafı)
    S.xf(S.cyl(0.036, 0.036, 0.038, 16), { r: [0, 0, Math.PI / 2], p: [0.028, 0, 0] }),
  ]);
  part({
    id: 'hava-yastigi-surucu',
    info: 'hava-yastigi',
    system: 'ic',
    variants: V.ALL,
    at: [...D.direksiyonMerkez],
    rot: [0, 0, -0.38],
    meshes: [mesh(driverAbGeo, M.deri)],
    detach: [-0.36, 0.16, 0],
    explode: [-0.16, 0.34, 0.18],
  });

  // 7. Yolcu hava yastığı (ön panel içi üst modül + gaz tüpü)
  const passAbGeo = S.merge([
    S.xf(S.roundedBox(0.115, 0.095, 0.28, 0.016, 2), { r: [0, 0, -0.18], p: [0, 0.01, 0] }),
    S.xf(S.cyl(0.028, 0.028, 0.22, 14), { r: [Math.PI / 2, 0, 0], p: [0.04, -0.045, 0] }),
  ]);
  part({
    id: 'hava-yastigi-yolcu',
    info: 'hava-yastigi',
    system: 'ic',
    variants: V.ALL,
    at: [0.72, 0.90, D.yolcuZ],
    meshes: [mesh(passAbGeo, M.plastikAcik)],
    detach: [-0.3, 0.28, 0],
    explode: [0.1, 0.44, -0.18],
  });

  // 8. Yan perde hava yastıkları (sol ve sağ tavan rayı boyunca katlı tüpler + C direği şişiricileri)
  const curtainAt = [-0.36, 1.35, 0];
  const curtainParts = [];
  for (const side of [1, -1]) {
    curtainParts.push(
      S.tube(
        [
          [0.24, 1.22, side * 0.605],
          [0.02, 1.32, side * 0.565],
          [-0.36, 1.355, side * 0.55],
          [-0.82, 1.31, side * 0.585],
          [-1.08, 1.21, side * 0.64],
        ],
        0.024,
        { segments: 20, radial: 8 },
      ),
    );
    // Soğuk gaz tüpü (C direği civarı)
    curtainParts.push(
      S.xf(S.cyl(0.018, 0.018, 0.22, 12), {
        r: [0, 0, -1.2],
        p: [-0.98, 1.215, side * 0.62],
      }),
    );
  }
  part({
    id: 'hava-yastigi-perde',
    info: 'hava-yastigi',
    system: 'ic',
    variants: V.ALL,
    at: curtainAt,
    meshes: [mesh(toLocal(S.merge(curtainParts), curtainAt), M.plastikAcik)],
    detach: [0, 0.46, 0],
    explode: [0, 0.56, 0],
  });

  // 9. Gösterge paneli (torpido) — 1 mesh
  const dashAt = [0.68, 0.86, 0];
  part({
    id: 'gosterge-paneli',
    info: 'gosterge-paneli',
    system: 'ic',
    variants: V.ALL,
    at: dashAt,
    meshes: [mesh(toLocal(buildDashboard(S), dashAt), M.plastik)],
    detach: [-0.1, 0.55, 0],
    explode: [0.12, 0.36, 0],
  });

  // 10. Gösterge tablosu (kadranlar) — 1 mesh
  part({
    id: 'gosterge-tablosu',
    info: 'gosterge-tablosu',
    system: 'ic',
    variants: V.ALL,
    at: [0.60, 0.99, D.surucuZ],
    meshes: [mesh(buildInstrumentCluster(S), M.plastikAcik)],
    detach: [-0.36, 0.22, 0],
    explode: [0.06, 0.46, 0.14],
  });

  // 11. Orta konsol — 1 mesh
  const consAt = [0.15, 0.50, 0];
  part({
    id: 'orta-konsol',
    info: 'orta-konsol',
    system: 'ic',
    variants: V.ALL,
    at: consAt,
    meshes: [mesh(toLocal(buildCenterConsole(S), consAt), M.plastik)],
    detach: [0, 0.46, 0],
    explode: [0, 0.24, 0],
  });

  // 12–14. Pedallar (gaz, fren: ALL; debriyaj: V.ICE) — 1 mesh her biri
  part({
    id: 'gaz-pedali',
    info: 'gaz-pedali',
    system: 'ic',
    variants: V.ALL,
    at: [0.80, 0.42, 0.22],
    meshes: [mesh(buildPedal(S, { padW: 0.044, padH: 0.125, offsetX: 0.015, tall: true }), M.celikKoyu)],
    detach: [-0.35, -0.04, 0],
    explode: [0.15, 0.2, 0.12],
  });

  part({
    id: 'fren-pedali',
    info: 'fren-pedali',
    system: 'ic',
    variants: V.ALL,
    at: [0.78, 0.44, 0.34],
    meshes: [mesh(buildPedal(S, { padW: 0.088, padH: 0.058, offsetX: -0.01 }), M.celikKoyu)],
    detach: [-0.35, -0.04, 0],
    explode: [0.15, 0.2, 0.14],
  });

  part({
    id: 'debriyaj-pedali',
    info: 'debriyaj-pedali',
    system: 'ic',
    variants: V.ICE,
    at: [0.78, 0.44, 0.46],
    meshes: [mesh(buildPedal(S, { padW: 0.062, padH: 0.058, offsetX: -0.01 }), M.celikKoyu)],
    detach: [-0.35, -0.04, 0],
    explode: [0.15, 0.2, 0.16],
  });

  // 15. Vites kolu (yalnızca V.ICE, tabanı [0.36, 0.38, 0.0] aktarma halatlarıyla buluşur)
  const shifterGeo = S.merge([
    // Alt mafsal yuvası (halat bağlantı noktası)
    S.xf(S.roundedBox(0.10, 0.06, 0.085, 0.01, 2), { p: [0, 0.02, 0] }),
    // Körük (konsol tablasından yukarı daralan deri körük)
    S.xf(S.cyl(0.024, 0.058, 0.13, 14), { p: [0, 0.16, 0] }),
    // Vites çubuğu
    S.xf(S.cyl(0.009, 0.01, 0.14, 12), { r: [0, 0, 0.12], p: [-0.01, 0.24, 0] }),
    // Ergonomik vites topuzu
    S.xf(S.sphere(0.028, 16, 12), { s: [1.05, 1.15, 0.95], p: [-0.022, 0.31, 0] }),
  ]);
  part({
    id: 'vites-kolu',
    info: 'vites-kolu',
    system: 'ic',
    variants: V.ICE,
    at: [0.36, 0.38, 0.0],
    meshes: [mesh(shifterGeo, M.deri)],
    detach: [0, 0.46, 0],
    explode: [0.06, 0.36, 0],
  });

  // 16. Elektronik vites seçici (yalnızca EV: döner P-R-N-D seçici)
  const selectorParts = [
    S.xf(S.cyl(0.052, 0.058, 0.018, 24), { p: [0, 0.01, 0] }),
    S.xf(S.ribbedCylinder({ r: 0.036, h: 0.034, ribs: 12, depth: 0.0025 }), { p: [0, 0.036, 0] }),
    S.xf(S.cyl(0.024, 0.024, 0.008, 20), { p: [0, 0.055, 0] }),
  ];
  part({
    id: 'vites-secici',
    info: 'vites-secici',
    system: 'ic',
    variants: ['ev'],
    at: [0.36, 0.51, 0.0],
    meshes: [mesh(S.merge(selectorParts), M.aluminyum)],
    detach: [0, 0.46, 0],
    explode: [0.06, 0.36, 0],
  });

  // 17. El freni (orta konsol sol yanında çekme kolu + kilit düğmesi)
  const handbrakeGeo = S.merge([
    S.xf(S.roundedBox(0.09, 0.055, 0.034, 0.008, 2), { p: [-0.04, 0, 0] }),
    S.xf(S.roundedBox(0.24, 0.036, 0.032, 0.012, 2), { r: [0, 0, 0.36], p: [0.08, 0.055, 0] }),
    // Uçtaki serbest bırakma düğmesi
    S.xf(S.cyl(0.01, 0.01, 0.022, 10), { r: [0, 0, Math.PI / 2 - 0.36], p: [0.195, 0.098, 0] }),
  ]);
  part({
    id: 'el-freni',
    info: 'el-freni',
    system: 'ic',
    variants: V.ALL,
    at: [0.06, 0.48, 0.138],
    meshes: [mesh(handbrakeGeo, M.deri)],
    detach: [0, 0.42, 0.16],
    explode: [0, 0.32, 0.12],
  });
}
