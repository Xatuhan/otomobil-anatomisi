/**
 * Jenerik C segmenti sedan ölçüleri (metre). Koordinatlar: +X ileri, +Y yukarı,
 * +Z sol (sürücü tarafı, soldan direksiyonlu), zemin y=0, aks mesafesinin ortası x=0.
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
  yerdenYukseklik: 0.15, // taban altı
  tabanY: 0.18,
  belCizgisiY: 0.98, // cam alt kenarı
  tavanY: 1.46,
  kaputY: 0.92,
  // motor bölmesi (içten yanmalı): enine motor, sağda motor solda şanzıman
  motorX: 1.5,
  motorY: 0.6,
  motorZ: -0.12,
  sanzimanZ: 0.33,
  // kabin
  onKoltukX: -0.05,
  arkaKoltukX: -0.9,
  surucuZ: 0.37,
});
