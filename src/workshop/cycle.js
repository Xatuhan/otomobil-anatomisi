/**
 * Dört zamanlı, sıra 4 silindirli motorun çevrim matematiği. Saf JS: three ya da DOM yok.
 *
 * Açı kuralları
 *  - θ (theta): krank açısı, derece. θ = 0'da silindir 1 ateşleme ÜÖN'ündedir (iş zamanı başlar).
 *  - Çevrim 720°: krank iki tur döner, eksantrik milleri bir tur.
 *  - φ (phi, "çevrim açısı"): bir silindirin kendi çevrimindeki yeri. φ = 0 o silindirin ateşleme
 *    ÜÖN'üdür; 0–180 iş, 180–360 egzoz, 360–540 emme, 540–720 sıkıştırma.
 *  - ÜÖN: üst ölü nokta (piston en üstte), AÖN: alt ölü nokta.
 */

/** Krank muylularının açısı (derece), silindir 1..4. 1 ile 4, 2 ile 3 aynı yönde. */
export const CRANK_OFFSETS = Object.freeze([0, 180, 180, 0]);

/** Ateşleme sırası; ardışık iki ateşleme arasında 180° krank açısı vardır. */
export const FIRING_ORDER = Object.freeze([1, 3, 4, 2]);

/** Zamanların φ sırasıyla dizisi. */
export const STROKES = Object.freeze(['ates', 'egzoz', 'emme', 'sikistirma']);

export const STROKE_LABELS = Object.freeze({
  emme: 'Emme',
  sikistirma: 'Sıkıştırma',
  ates: 'Ateşleme (iş)',
  egzoz: 'Egzoz',
});

/**
 * Supap zamanlaması (φ cinsinden, derece). Tipik bir benzinli motor değeri:
 *  emme 15° ÜÖN önce açılır, 45° AÖN sonra kapanır; egzoz 45° AÖN önce açılır, 15° ÜÖN sonra kapanır.
 *  Egzoz ÜÖN'ü (φ = 360) çevresinde 30°'lik bindirme (iki supabın birlikte açık olduğu aralık) oluşur.
 */
export const VALVE_TIMING = Object.freeze({
  emme: Object.freeze({ open: 345, close: 585 }),
  egzoz: Object.freeze({ open: 135, close: 375 }),
});

/** Kıvılcım penceresi (φ): ÜÖN'den yaklaşık 20°–2° önce. */
export const SPARK_WINDOW = Object.freeze([700, 718]);

const mod = (a, n) => ((a % n) + n) % n;
const inWin = (phi, a, b) => (a <= b ? phi >= a && phi < b : phi >= a || phi < b);

/** Silindirin ateşleme ÜÖN'üne geldiği krank açısı (0, 180, 360, 540). */
export function fireAngle(cyl) {
  const i = FIRING_ORDER.indexOf(cyl);
  if (i < 0) throw new Error(`Geçersiz silindir: ${cyl}`);
  return i * 180;
}

/** Silindirin çevrim açısı φ ∈ [0, 720). */
export function cycleAngle(cyl, thetaDeg) {
  return mod(thetaDeg - fireAngle(cyl), 720);
}

/** Silindirin krank muylusu açısı (derece, 0 = muylu en üstte → piston ÜÖN'de). */
export function crankPinAngle(cyl, thetaDeg) {
  return thetaDeg + CRANK_OFFSETS[cyl - 1];
}

/**
 * Krank-biyel kinematiği: piston pimi merkezinin krank ekseninden yüksekliği.
 * r: krank yarıçapı (strok/2), l: biyel boyu (merkezden merkeze). θ = 0'da (ÜÖN) en büyük: r + l.
 */
export function pistonHeight(thetaRad, r, l) {
  const s = r * Math.sin(thetaRad);
  return r * Math.cos(thetaRad) + Math.sqrt(l * l - s * s);
}

export function strokeOf(cyl, thetaDeg) {
  return STROKES[Math.floor(cycleAngle(cyl, thetaDeg) / 180)];
}

/**
 * Kalkış eğrisi: açılıştan kapanışa u ∈ [0,1] boyunca 0 → 1 → 0. sin^1.5 biçimi, eksantrik
 * profillerinin başta ve sonda yumuşak (rampa) ortada dolgun eğrisine yakındır.
 */
export function liftCurve(u) {
  if (!(u > 0 && u < 1)) return 0;
  return Math.pow(Math.sin(Math.PI * u), 1.5);
}

/** Supap kalkışı 0..1 (1 = en yüksek kalkış). kind: 'emme' | 'egzoz'. */
export function valveLift(cyl, kind, thetaDeg) {
  const t = VALVE_TIMING[kind];
  if (!t) throw new Error(`Geçersiz supap türü: ${kind}`);
  const d = mod(cycleAngle(cyl, thetaDeg) - t.open, 720);
  return liftCurve(d / (t.close - t.open));
}

/** Supabın en çok açık olduğu krank açısı (derece, 0..720). Eksantrik lobu bu açıya göre fazlanır. */
export function valvePeakAngle(cyl, kind) {
  const t = VALVE_TIMING[kind];
  return mod(fireAngle(cyl) + (t.open + t.close) / 2, 720);
}

/** Buji kıvılcımı: sıkıştırma sonunda, ÜÖN'den kısa süre önce. */
export function sparkActive(cyl, thetaDeg) {
  return inWin(cycleAngle(cyl, thetaDeg), SPARK_WINDOW[0], SPARK_WINDOW[1]);
}

/**
 * Yakıt püskürtme. 'benzin' / 'lpg': emme kanalına (port) püskürtme, emme zamanında.
 * 'dizel': silindire doğrudan püskürtme, ÜÖN'den hemen önce başlar, ÜÖN'ü az geçince biter.
 */
export function injectionActive(cyl, thetaDeg, variant = 'benzin') {
  const phi = cycleAngle(cyl, thetaDeg);
  if (variant === 'dizel') return inWin(phi, 702, 6);
  if (variant === 'benzin' || variant === 'lpg') return inWin(phi, 370, 460);
  return false;
}

/** Yanma: benzinde kıvılcımdan sonra alev cephesi, dizelde kısa tutuşma gecikmesinden sonra. */
export function combustionActive(cyl, thetaDeg, variant = 'benzin') {
  const phi = cycleAngle(cyl, thetaDeg);
  if (variant === 'dizel') return inWin(phi, 710, 70);
  if (variant === 'benzin' || variant === 'lpg') return inWin(phi, 712, 70);
  return false;
}

/** Bir krank açısındaki görsel olaylar: [{ cyl, kind: 'kivilcim'|'enjeksiyon'|'yanma' }]. */
export function effectsAt(thetaDeg, variant = 'benzin') {
  const out = [];
  for (let c = 1; c <= 4; c++) {
    if (variant !== 'dizel' && sparkActive(c, thetaDeg)) out.push({ cyl: c, kind: 'kivilcim' });
    if (injectionActive(c, thetaDeg, variant)) out.push({ cyl: c, kind: 'enjeksiyon' });
    if (combustionActive(c, thetaDeg, variant)) out.push({ cyl: c, kind: 'yanma' });
  }
  return out;
}
