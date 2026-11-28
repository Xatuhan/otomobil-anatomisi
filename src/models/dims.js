/**
 * Jenerik C segmenti sedan ölçüleri ve sistemler arası bağlantı noktaları (metre).
 * Koordinatlar: +X ileri, +Y yukarı, +Z sol (sürücü tarafı, soldan direksiyonlu),
 * zemin y=0, aks mesafesinin ortası x=0.
 * Bir modelleyici başka sistemle buluşan bir noktaya (egzoz çıkışı, kasnak, aks…) ihtiyaç
 * duyarsa sayıyı kendisi uydurmaz, buradan alır.
 */
export const D = Object.freeze({
  uzunluk: 4.55,
  genislik: 1.78,
  yukseklik: 1.46,
  aksMesafesi: 2.64,
  onIz: 1.54,
  arkaIz: 1.52,
  tekerYaricap: 0.316, // 205/55 R16
  jantYaricap: 0.203, // 16 inç
  lastikGenislik: 0.205,
  onAksX: 1.32,
  arkaAksX: -1.32,
  onCikinti: 0.92,
  arkaCikinti: 0.99,
  onUcX: 2.24,
  arkaUcX: -2.31,
  yariGenislik: 0.89,
  davlumbazYaricap: 0.37, // çamurluk kemer yarıçapı

  // Gövde
  tabanY: 0.26, // taban sacının alt yüzü (yolcu bölümü)
  tunelYukseklik: 0.36, // orta tünel tepe (egzoz/kablo geçişi), z ±0.12
  belCizgisiY: 0.98, // yan cam alt kenarı
  tavanY: 1.46,
  kaputY: 0.92, // kaputun arka kenarı
  onCamAltX: 0.98, // ön cam alt kenarı x
  onCamUstX: 0.05,
  arkaCamUstX: -0.85,
  arkaCamAltX: -1.55,
  bagajUstY: 1.02,
  torpidoX: 0.95, // motor bölmesi / kabin ayrımı (yangın duvarı)

  // Kabin
  onKoltukX: -0.05,
  arkaKoltukX: -0.9,
  surucuZ: 0.37,
  yolcuZ: -0.37,
  koltukOturmaY: 0.52,
  direksiyonMerkez: [0.42, 0.98, 0.37],

  // İçten yanmalı motor (enine; sağda motor, solda şanzıman)
  krankY: 0.42,
  krankX: 1.48,
  silindirZ: [-0.24, -0.15, -0.06, 0.03], // 1 → 4, silindir aralığı 90 mm
  blokUstY: 0.66,
  kapakUstY: 0.84,
  kayisDuzlemiZ: -0.36, // V kayışı ve triger tarafı (sağ uç)
  krankKasnagi: [1.48, 0.42, -0.36],
  alternatorKasnagi: [1.62, 0.70, -0.36],
  klimaKasnagi: [1.66, 0.30, -0.36],
  suPompasiKasnagi: [1.40, 0.58, -0.36],
  gerdiriciKasnagi: [1.54, 0.58, -0.36],
  emmeTarafiX: 1.68, // emme manifoldu öne bakar
  egzozManifoldCikisi: [1.27, 0.52, -0.1], // arkaya (yangın duvarına) bakar
  sanzimanMerkez: [1.36, 0.40, 0.30],
  diferansiyel: [1.32, 0.316, 0.16], // ön aks hizasında
  volanZ: 0.1,

  // Ön bölge
  radyator: [2.02, 0.50, 0], // 0.64 genişlik (z), 0.42 yükseklik
  akuYeri: [1.16, 0.70, 0.52], // 12 V akü, sol arka köşe
  havaFiltresi: [1.62, 0.84, 0.40],
  genlesmeKabi: [1.20, 0.78, -0.56],
  sigortaKutusu: [1.38, 0.80, 0.62],
  frenMerkezi: [1.02, 0.82, 0.42], // ana merkez + servo, sürücü tarafı yangın duvarı

  // Şasi
  onGozlerUst: [1.32, 0.86], // McPherson kule tepesi x, y (z = ±0.58)
  kremayerY: 0.34,
  kremayerX: 1.18,
  arkaKirisPivotX: -0.98,

  // Egzoz hattı (içten yanmalı)
  egzozTunelY: 0.22,
  ortaSusturucu: [-0.25, 0.20, 0.0],
  arkaSusturucu: [-1.95, 0.28, -0.30],
  egzozUcu: [-2.28, 0.27, -0.52],

  // Yakıt
  yakitDeposu: [-0.88, 0.30, 0.0], // arka koltuk altında, ~50 L
  dolumKapagi: [-1.52, 0.86, -0.87], // sağ arka çamurluk
  stepneYuvasi: [-1.88, 0.34, 0.0], // LPG toroidal tank burada

  // Elektrikli
  bataryaPaketi: { xMin: -1.05, xMax: 1.0, yMin: 0.12, yMax: 0.25, zYari: 0.68 },
  elektrikMotoru: [1.40, 0.40, 0.02],
  invertor: [1.45, 0.72, 0.0],
  sarjSoketi: [-1.52, 0.86, -0.87], // dolum kapağının yerinde
});
