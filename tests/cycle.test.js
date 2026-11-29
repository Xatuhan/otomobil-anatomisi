import { describe, it, expect } from 'vitest';
import {
  CRANK_OFFSETS,
  FIRING_ORDER,
  STROKE_LABELS,
  pistonHeight,
  strokeOf,
  valveLift,
  sparkActive,
  injectionActive,
  crankPinAngle,
  cycleAngle,
  effectsAt,
} from '../src/workshop/cycle.js';

const R = 0.04;
const L = 0.14;
const rad = (d) => (d * Math.PI) / 180;
const h = (cyl, th) => pistonHeight(rad(crankPinAngle(cyl, th)), R, L);
const CYLS = [1, 2, 3, 4];

describe('dört zamanlı çevrim', () => {
  it('sabitler', () => {
    expect(CRANK_OFFSETS).toEqual([0, 180, 180, 0]);
    expect(FIRING_ORDER).toEqual([1, 3, 4, 2]);
    expect(Object.values(STROKE_LABELS)).toEqual(['Emme', 'Sıkıştırma', 'Ateşleme (iş)', 'Egzoz']);
  });

  it("θ=0'da silindir 1 iş zamanına başlıyor ve piston ÜÖN'de (en yüksekte)", () => {
    expect(strokeOf(1, 0)).toBe('ates');
    expect(strokeOf(1, 719.9)).toBe('sikistirma');
    const top = h(1, 0);
    expect(top).toBeCloseTo(R + L, 12);
    for (let t = 1; t < 720; t++) {
      if (t === 360) expect(h(1, t)).toBeCloseTo(top, 12); // egzoz/emme ÜÖN: piston yine en üstte
      else expect(h(1, t)).toBeLessThan(top);
    }
    expect(h(1, 180)).toBeCloseTo(L - R, 12); // AÖN
  });

  it('ateşleme anları 1-3-4-2 sırasında ve 180° arayla', () => {
    const fires = [];
    for (let t = 0; t < 720; t++) {
      for (const c of CYLS) {
        if (strokeOf(c, t) === 'ates' && strokeOf(c, t - 1) === 'sikistirma') fires.push({ c, t });
      }
    }
    expect(fires.map((f) => f.c)).toEqual([1, 3, 4, 2]);
    expect(fires.map((f) => f.t)).toEqual([0, 180, 360, 540]);
    // ateşleme anında o silindirin pistonu ÜÖN'de
    for (const f of fires) expect(h(f.c, f.t)).toBeCloseTo(R + L, 12);
  });

  it("her silindir 720°'de dört zamanı birer kez, doğru sırayla geçer", () => {
    for (const c of CYLS) {
      const seq = [];
      for (let t = 0; t < 720; t += 0.5) {
        const s = strokeOf(c, t);
        if (seq[seq.length - 1] !== s) seq.push(s);
      }
      if (seq.length === 5 && seq[0] === seq[4]) seq.pop(); // pencere bir zamanın ortasında başladıysa
      expect(seq.length).toBe(4);
      expect(new Set(seq).size).toBe(4);
      const i = seq.indexOf('emme');
      const rot = [...seq.slice(i), ...seq.slice(0, i)];
      expect(rot).toEqual(['emme', 'sikistirma', 'ates', 'egzoz']);
    }
  });

  it('bindirmede (egzoz ÜÖN çevresi) iki supap da açık', () => {
    for (const c of CYLS) {
      for (let d = -10; d <= 10; d += 2) {
        const t = cycleToTheta(c, 360 + d);
        expect(valveLift(c, 'emme', t), `s${c} ${d}`).toBeGreaterThan(0);
        expect(valveLift(c, 'egzoz', t), `s${c} ${d}`).toBeGreaterThan(0);
      }
    }
  });

  it('sıkıştırma ve iş zamanlarının gövdesinde iki supap da kapalı', () => {
    // Gerçekçi zamanlamada emme supabı sıkıştırmanın ilk ~45°'sinde, egzoz supabı işin son ~45°'sinde
    // hâlâ/erkenden açıktır; bu yüzden ÜÖN çevresindeki 600°…720°…130° aralığı denetlenir.
    for (const c of CYLS) {
      for (let phi = 590; phi < 850; phi += 1) {
        const t = cycleToTheta(c, phi % 720);
        expect(valveLift(c, 'emme', t), `s${c} φ${phi}`).toBe(0);
        expect(valveLift(c, 'egzoz', t), `s${c} φ${phi}`).toBe(0);
      }
    }
  });

  it('supap kalkışı 0..1 aralığında ve her supap çevrimde bir kez tam açılıyor', () => {
    for (const c of CYLS) {
      for (const k of ['emme', 'egzoz']) {
        let max = 0;
        for (let t = 0; t < 720; t += 0.5) {
          const v = valveLift(c, k, t);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
          max = Math.max(max, v);
        }
        expect(max).toBeGreaterThan(0.999);
      }
    }
  });

  it('1 ile 4 birlikte, 2 ile 3 ters yönde hareket eder', () => {
    for (let t = 0; t < 720; t += 3) {
      expect(h(1, t)).toBeCloseTo(h(4, t), 12);
      expect(h(2, t)).toBeCloseTo(h(3, t), 12);
      const v1 = h(1, t + 0.5) - h(1, t - 0.5);
      const v2 = h(2, t + 0.5) - h(2, t - 0.5);
      if (Math.abs(v1) > 1e-6) expect(Math.sign(v1)).toBe(-Math.sign(v2));
    }
    expect(h(2, 0)).toBeCloseTo(L - R, 12);
  });

  it("kıvılcım sıkıştırma sonunda, ÜÖN'den hemen önce", () => {
    for (const c of CYLS) {
      const on = [];
      for (let t = 0; t < 720; t++) if (sparkActive(c, t)) on.push(t);
      expect(on.length).toBeGreaterThan(5);
      expect(on.length).toBeLessThan(30);
      for (const t of on) {
        expect(strokeOf(c, t)).toBe('sikistirma');
        expect(cycleAngle(c, t)).toBeGreaterThan(690);
      }
    }
  });

  it('benzinde püskürtme emme zamanında, dizelde ÜÖN çevresinde', () => {
    for (const c of CYLS) {
      for (let t = 0; t < 720; t++) {
        if (injectionActive(c, t, 'benzin')) expect(strokeOf(c, t)).toBe('emme');
        if (injectionActive(c, t, 'dizel')) {
          const phi = cycleAngle(c, t);
          expect(phi > 690 || phi < 10).toBe(true);
        }
        expect(injectionActive(c, t, 'ev')).toBe(false);
      }
    }
    expect(effectsAt(705, 'dizel').some((e) => e.kind === 'kivilcim')).toBe(false);
    expect(effectsAt(705, 'benzin')).toContainEqual({ cyl: 1, kind: 'kivilcim' });
  });
});

/** Silindirin φ çevrim açısına karşılık gelen krank açısı. */
function cycleToTheta(cyl, phi) {
  const fire = FIRING_ORDER.indexOf(cyl) * 180;
  return (phi + fire) % 720;
}
