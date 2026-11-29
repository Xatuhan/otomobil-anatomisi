import { describe, it, expect } from 'vitest';
import {
  createSim,
  runScenario,
  CONDITIONS,
  CONDITION_LABELS,
  FAULTS,
  faultsFor,
} from '../src/faults/sim.js';
import { ARAC, KONTAK_ANI, MARS_ANI } from '../src/faults/state.js';

const FAULT_EVENT_KINDS = new Set(['lamba', 'gosterge', 'hasar', 'durma', 'calismaz', 'tehlike']);

describe('Arıza benzetimi — sabit senaryolar', () => {
  it('dışa aktarılan temel sabitler ve arayüz mevcut', () => {
    expect(CONDITIONS).toEqual(['kapali', 'kontak', 'rolanti', 'sehir', 'otoyol']);
    for (const c of CONDITIONS) {
      expect(typeof CONDITION_LABELS[c]).toBe('string');
      expect(CONDITION_LABELS[c].length).toBeGreaterThan(0);
    }
    expect(FAULTS.length).toBeGreaterThanOrEqual(35);
    expect(faultsFor('ev').every((f) => f.variants.includes('ev'))).toBe(true);
    expect(faultsFor('benzin').some((f) => f.id === 'dpf-tikali')).toBe(false);
  });

  it('v-kayisi-koptu + rolanti (benzin): ≤1 s içinde şarj lambası, ≤600 s içinde hararet lambası, akü SoC azalır', () => {
    const { events, state } = runScenario(
      { variant: 'benzin', condition: 'rolanti', faults: [{ id: 'v-kayisi-koptu', at: 0 }] },
      { maxT: 1200, dt: 0.5 },
    );

    const sarj = events.find((e) => e.kind === 'lamba' && e.id === 'sarj');
    expect(sarj).toBeDefined();
    expect(sarj.t).toBeLessThanOrEqual(1);

    const hararet = events.find((e) => e.kind === 'lamba' && e.id === 'hararet');
    expect(hararet).toBeDefined();
    expect(hararet.t).toBeLessThanOrEqual(600);

    expect(state.baglar.vKayisi).toBe(false);
    expect(state.akuSoC).toBeLessThan(ARAC.aku.baslangicSoC);
  });

  it('v-kayisi-koptu + kapali (benzin): çalıştırma denemesinden önce arıza olayı yok, çalıştıktan sonra şarj ve hararet zinciri tetiklenir', () => {
    const { events, state } = runScenario(
      { variant: 'benzin', condition: 'kapali', faults: [{ id: 'v-kayisi-koptu', at: 0 }] },
      { maxT: 1800, dt: 0.5 },
    );

    const beforeKey = events.filter((e) => e.t < KONTAK_ANI);
    expect(beforeKey.filter((e) => FAULT_EVENT_KINDS.has(e.kind))).toHaveLength(0);

    const started = events.find((e) => e.kind === 'bilgi' && e.id === 'motor-calisti');
    expect(started).toBeDefined();
    expect(started.t).toBeGreaterThanOrEqual(MARS_ANI);

    const sarj = events.find((e) => e.kind === 'lamba' && e.id === 'sarj');
    expect(sarj).toBeDefined();
    expect(sarj.t).toBeGreaterThanOrEqual(started.t);

    const hararet = events.find((e) => e.kind === 'lamba' && e.id === 'hararet');
    expect(hararet).toBeDefined();
    expect(hararet.t).toBeGreaterThan(sarj.t);

    expect(state.akuSoC).toBeLessThan(ARAC.aku.baslangicSoC);
  });

  it('triger-kayisi-koptu + rolanti (benzin): ≤1 s içinde durma ve supap hasarı', () => {
    const { events, state } = runScenario(
      { variant: 'benzin', condition: 'rolanti', faults: [{ id: 'triger-kayisi-koptu', at: 0 }] },
      { maxT: 300, dt: 0.5 },
    );

    const stop = events.find((e) => e.kind === 'durma');
    expect(stop).toBeDefined();
    expect(stop.t).toBeLessThanOrEqual(1);

    const supap = events.find((e) => e.kind === 'hasar' && e.id === 'supap');
    expect(supap).toBeDefined();
    expect(state.hasarlar.has('supap')).toBe(true);
    expect(state.motorCalisiyor).toBe(false);
  });

  it('triger-kayisi-koptu + kapali (benzin): marş sonrası calismaz olayı ve supap hasarı yok', () => {
    const { events, state } = runScenario(
      { variant: 'benzin', condition: 'kapali', faults: [{ id: 'triger-kayisi-koptu', at: 0 }] },
      { maxT: 300, dt: 0.5 },
    );

    const noStart = events.find((e) => e.kind === 'calismaz');
    expect(noStart).toBeDefined();
    expect(noStart.t).toBeGreaterThanOrEqual(MARS_ANI);

    expect(state.hasarlar.has('supap')).toBe(false);
    expect(state.hasarlar.size).toBe(0);
    expect(state.motorCalisiyor).toBe(false);
  });

  it('motora-su-girdi + sehir (benzin): durma ve biyel hasarı', () => {
    const { events, state } = runScenario(
      { variant: 'benzin', condition: 'sehir', faults: [{ id: 'motora-su-girdi', at: 0 }] },
      { maxT: 300, dt: 0.5 },
    );

    const stop = events.find((e) => e.kind === 'durma' && e.id === 'hidrolik-kilit');
    expect(stop).toBeDefined();
    expect(stop.t).toBeLessThanOrEqual(1);

    const biyel = events.find((e) => e.kind === 'hasar' && e.id === 'biyel');
    expect(biyel).toBeDefined();
    expect(state.hasarlar.has('biyel')).toBe(true);
    expect(state.baglar.krankSerbest).toBe(false);
  });

  it('motora-su-girdi + kapali (benzin): calismaz olayı ve biyel hasarı yok', () => {
    const { events, state } = runScenario(
      { variant: 'benzin', condition: 'kapali', faults: [{ id: 'motora-su-girdi', at: 0 }] },
      { maxT: 300, dt: 0.5 },
    );

    const noStart = events.find((e) => e.kind === 'calismaz' && e.id === 'calismaz-hidrolik-kilit');
    expect(noStart).toBeDefined();
    expect(noStart.t).toBeGreaterThanOrEqual(MARS_ANI);

    expect(state.hasarlar.has('biyel')).toBe(false);
    expect(state.motorCalisiyor).toBe(false);
  });

  it('atesleme-hatasi-tek-silindir + rolanti (benzin): yanıp sönen motor arıza lambası ve katalizör riski/hasarı', () => {
    const { events, state } = runScenario(
      { variant: 'benzin', condition: 'rolanti', faults: [{ id: 'atesleme-hatasi-tek-silindir', at: 0 }] },
      { maxT: 3600, dt: 0.5 },
    );

    const flashingMil = events.find((e) => e.kind === 'lamba' && e.id === 'motor-ariza-yanip-sonen');
    expect(flashingMil).toBeDefined();
    expect(state.lambalar.has('motor-ariza-yanip-sonen')).toBe(true);

    const katRisk = events.find((e) => e.kind === 'tehlike' && e.id === 'katalizor-riski');
    expect(katRisk).toBeDefined();

    const katHasar = events.find((e) => e.kind === 'hasar' && e.id === 'katalizor');
    expect(katHasar).toBeDefined();
    expect(state.hasarlar.has('katalizor')).toBe(true);
  });

  it('aku-bitti + kapali (ev): calismaz olayı ve yüksek gerilim hiçbir zaman devreye girmez', () => {
    const sim = createSim({ variant: 'ev', condition: 'kapali', faults: [{ id: 'aku-bitti', at: 0 }] });
    const events = [];
    let hvEverReady = false;

    while (!sim.done && sim.state.t < 300) {
      for (const e of sim.step(0.5)) events.push(e);
      if (sim.state.hvHazir) hvEverReady = true;
    }

    const noStart = events.find((e) => e.kind === 'calismaz' && e.id === 'calismaz-aku');
    expect(noStart).toBeDefined();
    expect(noStart.t).toBeGreaterThanOrEqual(MARS_ANI);
    expect(hvEverReady).toBe(false);
    expect(sim.state.hvHazir).toBe(false);
  });

  it('termostat-kapali-kaldi + sehir (benzin): hararet yükselir ve hararet lambası yanar', () => {
    const { events, state } = runScenario(
      { variant: 'benzin', condition: 'sehir', faults: [{ id: 'termostat-kapali-kaldi', at: 0 }] },
      { maxT: 600, dt: 0.5 },
    );

    const rising = events.find((e) => e.kind === 'gosterge' && e.id === 'hararet-yukseliyor');
    const lamp = events.find((e) => e.kind === 'lamba' && e.id === 'hararet');
    expect(rising).toBeDefined();
    expect(lamp).toBeDefined();
    expect(lamp.t).toBeLessThanOrEqual(300);
    expect(state.motorSicakligi).toBeGreaterThanOrEqual(ARAC.sogutma.lamba);
  });

  it('turbo-arizasi + otoyol (dizel): yağ yakma, kontrolsüz devirlenme tehlikesi ve motor hasarı', () => {
    const sim = createSim({ variant: 'dizel', condition: 'otoyol', faults: [{ id: 'turbo-arizasi', at: 0 }] });
    const events = [];
    let sawBlueSmoke = false;

    while (!sim.done && sim.state.t < 600) {
      for (const e of sim.step(0.5)) events.push(e);
      if (sim.state.duman === 'mavi') sawBlueSmoke = true;
    }

    expect(sawBlueSmoke).toBe(true);
    expect(events.some((e) => e.kind === 'tehlike' && e.id === 'kontrolsuz-devir')).toBe(true);
    expect(events.some((e) => e.kind === 'hasar' && e.id === 'biyel')).toBe(true);
    expect(events.some((e) => e.kind === 'durma' && e.id === 'motor-parcalandi')).toBe(true);
    expect(sim.state.motorCalisiyor).toBe(false);
  });

  it('lpg-gaz-kacagi + rolanti (lpg): anında tehlike olayı ve acil sürücü uyarısı', () => {
    const { events, state } = runScenario(
      { variant: 'lpg', condition: 'rolanti', faults: [{ id: 'lpg-gaz-kacagi', at: 0 }] },
      { maxT: 120, dt: 0.5 },
    );

    const leak = events.find((e) => e.kind === 'tehlike' && e.id === 'gaz-kacagi');
    expect(leak).toBeDefined();
    expect(leak.t).toBe(0);
    expect(state.surucuUyarisi).toContain('112');
  });

  it('batarya-asiri-isinma + sehir (ev): tehlike, yüksek gerilim kesilmesi, termal kaçak ve modül hasarı', () => {
    const { events, state } = runScenario(
      { variant: 'ev', condition: 'sehir', faults: [{ id: 'batarya-asiri-isinma', at: 0 }] },
      { maxT: 3600, dt: 1 },
    );

    expect(events.some((e) => e.kind === 'tehlike' && e.id === 'batarya-asiri-isinma-uyarisi')).toBe(true);
    expect(events.some((e) => e.kind === 'durma' && e.id === 'hv-kesildi')).toBe(true);

    const runawayEvents = events.filter((e) => e.kind === 'tehlike' && e.id === 'termal-kacak');
    expect(runawayEvents).toHaveLength(1);

    expect(state.hvHazir).toBe(false);
    expect(state.hasarlar.has('batarya-modulu')).toBe(true);
    expect(state.duman).toBe('beyaz');
  });

  it('adblue-bitti + kapali (dizel): AdBlue lambası yanar ve araç yeniden çalışmaz', () => {
    const { events, state } = runScenario(
      { variant: 'dizel', condition: 'kapali', faults: [{ id: 'adblue-bitti', at: 0 }] },
      { maxT: 300, dt: 0.5 },
    );

    expect(events.some((e) => e.kind === 'lamba' && e.id === 'adblue')).toBe(true);
    expect(events.some((e) => e.kind === 'calismaz' && e.id === 'calismaz-adblue')).toBe(true);
    expect(state.motorCalisiyor).toBe(false);
  });

  it('step(0), negatif adım ve done sonrasında güvenli biçimde boş dizi döndürür', () => {
    const sim = createSim({ variant: 'benzin', condition: 'rolanti', faults: [{ id: 'triger-kayisi-koptu', at: 0 }] });
    expect(sim.step(0)).toEqual([]);
    expect(sim.step(-5)).toEqual([]);
    while (!sim.done && sim.state.t < 300) sim.step(1);
    expect(sim.done).toBe(true);
    expect(sim.step(1)).toEqual([]);
  });
});

describe('Arıza benzetimi — girdi doğrulama ve çelişki denetimi', () => {
  it('araç türüne uymayan arıza açık hata fırlatır', () => {
    expect(() =>
      createSim({ variant: 'ev', condition: 'rolanti', faults: [{ id: 'buji-bobin-arizasi', at: 0 }] }),
    ).toThrow(/uygulanamaz/);

    expect(() =>
      createSim({ variant: 'benzin', condition: 'sehir', faults: [{ id: 'dpf-tikali', at: 0 }] }),
    ).toThrow(/uygulanamaz/);

    expect(() =>
      createSim({ variant: 'dizel', condition: 'sehir', faults: [{ id: 'batarya-sogutma-pompasi-arizasi', at: 0 }] }),
    ).toThrow(/uygulanamaz/);

    expect(() =>
      createSim({ variant: 'benzin', condition: 'rolanti', faults: [{ id: 'reduktor-donmasi', at: 0 }] }),
    ).toThrow(/uygulanamaz/);
  });

  it('çelişen arıza çiftleri açık hata fırlatır', () => {
    expect(() =>
      createSim({
        variant: 'benzin',
        condition: 'sehir',
        faults: [
          { id: 'termostat-kapali-kaldi', at: 0 },
          { id: 'termostat-acik-kaldi', at: 0 },
        ],
      }),
    ).toThrow(/çeliştiği/);

    expect(() =>
      createSim({
        variant: 'benzin',
        condition: 'rolanti',
        faults: [
          { id: 'atesleme-hatasi-tek-silindir', at: 0 },
          { id: 'buji-bobin-arizasi', at: 10 },
        ],
      }),
    ).toThrow(/çeliştiği/);
  });

  it('yinelenen arıza açık hata fırlatır', () => {
    expect(() =>
      createSim({
        variant: 'benzin',
        condition: 'rolanti',
        faults: [
          { id: 'v-kayisi-koptu', at: 0 },
          { id: 'v-kayisi-koptu', at: 10 },
        ],
      }),
    ).toThrow(/iki kez/);
  });

  it('3\'ten fazla arıza RangeError fırlatır', () => {
    expect(() =>
      createSim({
        variant: 'benzin',
        condition: 'sehir',
        faults: [
          { id: 'v-kayisi-koptu', at: 0 },
          { id: 'termostat-kapali-kaldi', at: 0 },
          { id: 'yag-eksik', at: 0 },
          { id: 'abs-sensoru-arizasi', at: 0 },
        ],
      }),
    ).toThrow(RangeError);
  });

  it('bilinmeyen arıza, tür, koşul ve geçersiz parametreler hata fırlatır', () => {
    expect(() =>
      createSim({ variant: 'benzin', condition: 'rolanti', faults: [{ id: 'olmayan-ariza', at: 0 }] }),
    ).toThrow(/Bilinmeyen arıza/);

    expect(() =>
      createSim({ variant: 'hidrojen', condition: 'rolanti', faults: [] }),
    ).toThrow(/Bilinmeyen araç türü/);

    expect(() =>
      createSim({ variant: 'benzin', condition: 'ucus', faults: [] }),
    ).toThrow(/Bilinmeyen koşul/);

    expect(() =>
      createSim({ variant: 'benzin', condition: 'rolanti', faults: [{ id: 'v-kayisi-koptu', at: -5 }] }),
    ).toThrow(RangeError);

    expect(() =>
      createSim({ variant: 'benzin', condition: 'rolanti', faults: 'v-kayisi-koptu' }),
    ).toThrow(TypeError);
  });
});
