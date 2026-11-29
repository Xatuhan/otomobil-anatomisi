import { describe, it, expect } from 'vitest';
import {
  createSim,
  runScenario,
  CONDITIONS,
  FAULTS,
  faultsFor,
  conflictsWith,
} from '../src/faults/sim.js';

const VARIANTS = ['benzin', 'dizel', 'lpg', 'ev'];
const VALID_KINDS = new Set(['lamba', 'gosterge', 'hasar', 'durma', 'calismaz', 'bilgi', 'tehlike']);
const AT_OPTIONS = [0, 10, 60];

/** Sabit tohumlu belirlenimci PRNG (Mulberry32). */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** State nesnesindeki tüm sayısal alanların (ic dahil) sonlu ve NaN'sız olduğunu özyinelemeli denetler. */
function assertAllNumbersFinite(value, label, path = 'state') {
  if (typeof value === 'number') {
    expect(Number.isFinite(value), `${label}: ${path}=${value}`).toBe(true);
    return;
  }
  if (value === null || typeof value !== 'object') return;
  if (value instanceof Set) {
    let i = 0;
    for (const item of value) assertAllNumbersFinite(item, label, `${path}[set:${i++}]`);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertAllNumbersFinite(value[i], label, `${path}[${i}]`);
    }
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    assertAllNumbersFinite(v, label, `${path}.${k}`);
  }
}

/** Olay listesinin biçimini ve zaman sıralamasını denetler. */
function assertEventsValid(events, label) {
  let prevT = -Infinity;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    expect(VALID_KINDS.has(e.kind), `${label}: geçersiz olay türü "${e.kind}"`).toBe(true);
    expect(typeof e.t === 'number' && Number.isFinite(e.t) && e.t >= 0, `${label}: olay[${i}].t=${e.t}`).toBe(true);
    expect(e.t, `${label}: olay[${i}].t (${e.t}) < önceki (${prevT})`).toBeGreaterThanOrEqual(prevT);
    expect(typeof e.id === 'string' && e.id.length > 0, `${label}: boş olay kimliği`).toBe(true);
    expect(typeof e.text === 'string' && e.text.trim().length > 0, `${label}: boş olay metni`).toBe(true);
    expect(Array.isArray(e.parts), `${label}: parts dizi olmalı`).toBe(true);
    prevT = e.t;
  }
}

/** Karşılaştırma için state ve events anlık görüntüsü (Set alanları sıralı diziye çevrilir). */
function snapshot({ events, state }) {
  const serialize = (val) => {
    if (val instanceof Set) return [...val].sort();
    if (Array.isArray(val)) return val.map(serialize);
    if (val && typeof val === 'object') {
      const out = {};
      for (const k of Object.keys(val).sort()) out[k] = serialize(val[k]);
      return out;
    }
    return val;
  };
  return { events, state: serialize(state) };
}

/** Verilen tür için çelişmeyen 3 farklı arıza seçer. */
function pickValidTriple(rng, variant) {
  const pool = faultsFor(variant);
  const picked = [];
  for (let attempt = 0; attempt < 200 && picked.length < 3; attempt++) {
    const candidate = pool[Math.floor(rng() * pool.length)];
    if (picked.some((p) => p.id === candidate.id)) continue;
    const conflicts = conflictsWith(candidate.id);
    if (picked.some((p) => conflicts.includes(p.id) || conflictsWith(p.id).includes(candidate.id))) continue;
    picked.push(candidate);
  }
  if (picked.length !== 3) {
    throw new Error(`${variant} için 3 çelişkisiz arıza seçilemedi.`);
  }
  return picked.map((f) => ({
    id: f.id,
    at: AT_OPTIONS[Math.floor(rng() * AT_OPTIONS.length)],
  }));
}

describe('Arıza benzetimi — kapsamlı matris ve değişmezler', () => {
  it('sağlıklı araç (0 arıza) × tüm türler × tüm koşullar temiz sonlanır ve NaN üretmez', () => {
    for (const variant of VARIANTS) {
      for (const condition of CONDITIONS) {
        const label = `saglikli/${variant}/${condition}`;
        const { events, state } = runScenario({ variant, condition, faults: [] }, { maxT: 3600, dt: 1 });
        expect(state.t, `${label}: t üst sınırı`).toBeLessThanOrEqual(3600);
        expect(state.t, `${label}: t ilerlemedi`).toBeGreaterThan(0);
        assertAllNumbersFinite(state, label);
        assertEventsValid(events, label);
      }
    }
  });

  it('her arıza × her geçerli tür × her koşul temiz sonlanır, NaN üretmez ve sıralı olaylar verir', () => {
    let totalRuns = 0;
    for (const fault of FAULTS) {
      for (const variant of fault.variants) {
        for (const condition of CONDITIONS) {
          const label = `${fault.id}/${variant}/${condition}`;
          const sim = createSim({ variant, condition, faults: [{ id: fault.id, at: 0 }] });
          const events = [];
          while (!sim.done && sim.state.t < 3600) {
            for (const e of sim.step(1)) events.push(e);
          }
          expect(sim.done || sim.state.t <= 3600, `${label}: sonlanmadı`).toBe(true);
          expect(sim.state.t, `${label}: t <= 3600`).toBeLessThanOrEqual(3600);
          assertAllNumbersFinite(sim.state, label);
          assertEventsValid(events, label);
          totalRuns++;
        }
      }
    }
    expect(totalRuns).toBeGreaterThan(400);
  }, 60_000); // tüm arıza × tür × koşul matrisi bilerek ağırdır

  it('belirlenimcilik: özdeş girdiler birebir aynı olay ve son durum üretir', () => {
    const cases = [
      {
        variant: 'benzin',
        condition: 'sehir',
        faults: [
          { id: 'v-kayisi-koptu', at: 0 },
          { id: 'atesleme-hatasi-tek-silindir', at: 10 },
          { id: 'fren-hidrolik-kacagi', at: 60 },
        ],
      },
      {
        variant: 'dizel',
        condition: 'otoyol',
        faults: [
          { id: 'turbo-arizasi', at: 0 },
          { id: 'dpf-tikali', at: 0 },
          { id: 'yakit-filtresinde-su', at: 10 },
        ],
      },
      {
        variant: 'lpg',
        condition: 'kapali',
        faults: [
          { id: 'reduktor-donmasi', at: 0 },
          { id: 'lpg-gaz-kacagi', at: 60 },
        ],
      },
      {
        variant: 'ev',
        condition: 'sehir',
        faults: [
          { id: 'batarya-asiri-isinma', at: 0 },
          { id: 'yuksek-gerilim-izolasyon-hatasi', at: 10 },
        ],
      },
    ];

    for (const cfg of cases) {
      const a = snapshot(runScenario(cfg, { maxT: 3600, dt: 1 }));
      const b = snapshot(runScenario(cfg, { maxT: 3600, dt: 1 }));
      expect(a).toEqual(b);
    }
  });

  it('sıra değişmezliği: [A, B] ile [B, A] (ve üçlü permütasyonlar) birebir aynı sonucu verir', () => {
    const pairs = [
      ['benzin', 'sehir', 'v-kayisi-koptu', 'yag-eksik'],
      ['dizel', 'otoyol', 'turbo-arizasi', 'egr-takili-kaldi'],
      ['lpg', 'rolanti', 'multivalf-arizasi', 'lpg-enjektor-kirli'],
      ['ev', 'sehir', 'batarya-sogutma-pompasi-arizasi', 'yuksek-gerilim-izolasyon-hatasi'],
    ];

    for (const [variant, condition, a, b] of pairs) {
      const r1 = snapshot(
        runScenario({ variant, condition, faults: [{ id: a, at: 0 }, { id: b, at: 0 }] }, { maxT: 3600, dt: 1 }),
      );
      const r2 = snapshot(
        runScenario({ variant, condition, faults: [{ id: b, at: 0 }, { id: a, at: 0 }] }, { maxT: 3600, dt: 1 }),
      );
      expect(r1, `${variant}/${condition}: ${a} vs ${b}`).toEqual(r2);
    }

    const f1 = { id: 'termostat-kapali-kaldi', at: 0 };
    const f2 = { id: 'alternator-arizasi', at: 0 };
    const f3 = { id: 'fren-balatasi-bitti', at: 60 };
    const base = snapshot(runScenario({ variant: 'benzin', condition: 'sehir', faults: [f1, f2, f3] }, { maxT: 3600, dt: 1 }));
    const perms = [
      [f1, f3, f2],
      [f2, f1, f3],
      [f2, f3, f1],
      [f3, f1, f2],
      [f3, f2, f1],
    ];
    for (const faults of perms) {
      const cur = snapshot(runScenario({ variant: 'benzin', condition: 'sehir', faults }, { maxT: 3600, dt: 1 }));
      expect(cur).toEqual(base);
    }
  });

  it('300 tohumlu rastgele çelişkisiz üçlü birleşim temiz sonlanır, NaN üretmez ve olaylar sıralıdır', () => {
    const rng = mulberry32(20261128);
    const seenVariants = new Set();
    const seenConditions = new Set();

    for (let i = 0; i < 300; i++) {
      const variant = VARIANTS[i % VARIANTS.length];
      const condition = CONDITIONS[Math.floor(i / VARIANTS.length) % CONDITIONS.length];
      seenVariants.add(variant);
      seenConditions.add(condition);

      const faults = pickValidTriple(rng, variant);
      const label = `triple#${i}(${variant}/${condition}:${faults.map((f) => `${f.id}@${f.at}`).join('+')})`;
      const { events, state } = runScenario({ variant, condition, faults }, { maxT: 3600, dt: 1 });

      expect(state.t, `${label}: t üst sınırı`).toBeLessThanOrEqual(3600);
      expect(state.t, `${label}: t ilerlemedi`).toBeGreaterThan(0);
      assertAllNumbersFinite(state, label);
      assertEventsValid(events, label);
    }

    expect(seenVariants.size).toBe(VARIANTS.length);
    expect(seenConditions.size).toBe(CONDITIONS.length);
  });
});
