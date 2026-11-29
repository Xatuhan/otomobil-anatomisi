import { describe, it, expect } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import { createRegistry } from '../../src/core/registry.js';
import { buildVehicle, loadModelModules } from '../../src/models/index.js';
import { CONTENT, loadContent } from '../../src/data/content.js';
import { D } from '../../src/models/dims.js';

await Promise.all([loadModelModules(['diesel', 'lpg']), loadContent()]);

const registry = createRegistry();
const root = buildVehicle(registry, { only: ['diesel', 'lpg'] });
root.updateMatrixWorld(true);
const parts = registry.all();
const byId = (id) => parts.find((p) => p.id === id);

const DIESEL_IDS = [
  'yuksek-basinc-pompasi', 'common-rail', 'dizel-enjektoru-1', 'dizel-enjektoru-2', 'dizel-enjektoru-3',
  'dizel-enjektoru-4', 'kizdirma-bujisi-1', 'kizdirma-bujisi-2', 'kizdirma-bujisi-3', 'kizdirma-bujisi-4',
  'turbosarj', 'intercooler', 'egr-valfi', 'egr-sogutucusu', 'vakum-pompasi', 'dizel-yakit-filtresi',
  'dizel-oksidasyon-katalizoru', 'dpf', 'scr-katalizoru', 'adblue-deposu', 'adblue-dozaj-unitesi',
  'nox-sensoru-on', 'nox-sensoru-arka',
];
const LPG_IDS = [
  'lpg-tanki', 'multivalf', 'lpg-dolum-agzi', 'lpg-hatti', 'lpg-reduktoru', 'gaz-faz-filtresi',
  'lpg-enjektor-rampasi', 'map-sensoru', 'lpg-beyni', 'yakit-secim-anahtari',
];

describe('dizel ve LPG modelleri', () => {
  it('beklenen tüm parça kimlikleri var, fazlası yok', () => {
    expect(parts.map((p) => p.id).sort()).toEqual([...DIESEL_IDS, ...LPG_IDS].sort());
  });

  it('dizel parçaları yalnızca dizelde, LPG parçaları yalnızca lpg türünde', () => {
    for (const id of DIESEL_IDS) expect(byId(id).variants, id).toEqual(['dizel']);
    for (const id of LPG_IDS) expect(byId(id).variants, id).toEqual(['lpg']);
  });

  it('sistemler: arıtma parçaları egzoz, dizel yakıt dizel, LPG lpg', () => {
    const egzoz = ['dizel-oksidasyon-katalizoru', 'dpf', 'scr-katalizoru', 'adblue-deposu', 'adblue-dozaj-unitesi', 'nox-sensoru-on', 'nox-sensoru-arka'];
    for (const id of DIESEL_IDS) expect(byId(id).system, id).toBe(egzoz.includes(id) ? 'egzoz' : 'dizel');
    for (const id of LPG_IDS) expect(byId(id).system, id).toBe('lpg');
  });

  it('her parçanın metni var ve metin sistemi parçayla aynı', () => {
    for (const p of parts) {
      const c = CONTENT.get(p.info);
      expect(c, p.info).toBeTruthy();
      expect(c.system, p.info).toBe(p.system);
    }
  });

  it('dizel ve lpg JSON dosyalarındaki her kayıt bir parçaya ait', () => {
    const infos = new Set(parts.map((p) => p.info));
    const mine = [...CONTENT.values()].filter((c) => /diesel\.json|lpg\.json/.test(c.file));
    expect(mine.length).toBeGreaterThan(20);
    for (const c of mine) expect(infos.has(c.id), c.id).toBe(true);
  });

  it('mesh bütçesi ≤ 55', () => {
    let n = 0;
    root.traverse((o) => { if (o instanceof Mesh) n++; });
    expect(n).toBeLessThanOrEqual(55);
  });

  it('turboşarj merkezi egzoz manifoldu çıkışına 0.15 m içinde', () => {
    const box = new Box3().setFromObject(byId('turbosarj').object);
    expect(box.getCenter(new Vector3()).distanceTo(new Vector3(...D.egzozManifoldCikisi))).toBeLessThan(0.15);
  });
});
