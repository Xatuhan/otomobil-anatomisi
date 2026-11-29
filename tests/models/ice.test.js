import { describe, it, expect } from 'vitest';
import { Box3, Vector3 } from 'three';
import { createRegistry } from '../../src/core/registry.js';
import { buildVehicle } from '../../src/models/index.js';
import { CONTENT, loadContent } from '../../src/data/content.js';
import { D } from '../../src/models/dims.js';

await loadContent();

const registry = createRegistry();
const root = buildVehicle(registry, { only: ['ice', 'petrol', 'drivetrain'] });
root.updateMatrixWorld(true);

const EXPECTED_PARTS = [
  // ice.js
  'motor-blogu', 'silindir-kapagi', 'kulbutor-kapagi', 'karter',
  'triger-kayisi', 'triger-kapagi', 'v-kayisi', 'krank-kasnagi',
  'emme-manifoldu', 'gaz-kelebegi', 'hava-filtresi-kutusu', 'emme-kanali',
  'egzoz-manifoldu', 'yag-filtresi', 'yag-cubugu',
  'motor-takozu-sag', 'motor-takozu-sol', 'motor-takozu-arka',
  'volan', 'alternator', 'mars-motoru',
  // petrol.js
  'buji-1', 'buji-2', 'buji-3', 'buji-4',
  'atesleme-bobini-1', 'atesleme-bobini-2', 'atesleme-bobini-3', 'atesleme-bobini-4',
  'yakit-rampasi',
  'benzin-enjektoru-1', 'benzin-enjektoru-2', 'benzin-enjektoru-3', 'benzin-enjektoru-4',
  'yakit-deposu', 'yakit-pompasi', 'yakit-hatti', 'benzin-filtresi', 'dolum-boynu', 'kanister',
  // drivetrain.js
  'sanziman', 'debriyaj', 'diferansiyel', 'aks-mili-sol', 'aks-mili-sag', 'vites-halatlari',
];

const PETROL_ONLY_PARTS = [
  'buji-1', 'buji-2', 'buji-3', 'buji-4',
  'atesleme-bobini-1', 'atesleme-bobini-2', 'atesleme-bobini-3', 'atesleme-bobini-4',
  'gaz-kelebegi',
  'benzin-enjektoru-1', 'benzin-enjektoru-2', 'benzin-enjektoru-3', 'benzin-enjektoru-4',
  'yakit-rampasi', 'benzin-filtresi', 'kanister',
];

const ICE_NOT_EV_PARTS = ['motor-blogu', 'sanziman', 'yakit-deposu'];

const ALL_VARIANT_PARTS = ['aks-mili-sol', 'aks-mili-sag'];

const OWN_FILES = new Set(['./parts/ice.json', './parts/petrol.json', './parts/drivetrain.json']);

describe('ice, petrol ve drivetrain modülleri', () => {
  it('beklenen tüm parça kimlikleri kayıtlı', () => {
    for (const id of EXPECTED_PARTS) {
      expect(registry.has(id), id).toBe(true);
    }
    expect(registry.all().length).toBe(EXPECTED_PARTS.length);
  });

  it('her bilgi kimliğinin metni var, sistemler eşleşiyor ve sahipsiz metin yok', () => {
    const usedInfo = registry.infoKeys();
    for (const p of registry.all()) {
      const entry = CONTENT.get(p.info);
      expect(entry, `metin eksik: ${p.info}`).toBeTruthy();
      expect(entry.system, `sistem uyuşmuyor: ${p.id}`).toBe(p.system);
    }

    const ownEntries = [...CONTENT.values()].filter((c) => OWN_FILES.has(c.file));
    const orphan = ownEntries.filter((c) => !usedInfo.has(c.id)).map((c) => c.id);
    expect(orphan).toEqual([]);
    expect(ownEntries.length).toBe(usedInfo.size);
  });

  it('tür kısıtları doğru (benzin, lpg, dizel, ev)', () => {
    const byVariant = {
      benzin: new Set(registry.forVariant('benzin').map((p) => p.id)),
      lpg: new Set(registry.forVariant('lpg').map((p) => p.id)),
      dizel: new Set(registry.forVariant('dizel').map((p) => p.id)),
      ev: new Set(registry.forVariant('ev').map((p) => p.id)),
    };

    for (const id of PETROL_ONLY_PARTS) {
      expect(byVariant.benzin.has(id), `${id} benzin`).toBe(true);
      expect(byVariant.lpg.has(id), `${id} lpg`).toBe(true);
      expect(byVariant.dizel.has(id), `${id} dizel`).toBe(false);
      expect(byVariant.ev.has(id), `${id} ev`).toBe(false);
    }

    for (const id of ICE_NOT_EV_PARTS) {
      expect(byVariant.benzin.has(id), `${id} benzin`).toBe(true);
      expect(byVariant.dizel.has(id), `${id} dizel`).toBe(true);
      expect(byVariant.lpg.has(id), `${id} lpg`).toBe(true);
      expect(byVariant.ev.has(id), `${id} ev`).toBe(false);
    }

    for (const id of ALL_VARIANT_PARTS) {
      for (const v of ['benzin', 'dizel', 'lpg', 'ev']) {
        expect(byVariant[v].has(id), `${id} ${v}`).toBe(true);
      }
    }
  });

  it('toplam mesh sayısı bütçe içinde (<= 90)', () => {
    let n = 0;
    root.traverse((o) => o.isMesh && n++);
    expect(n).toBeLessThanOrEqual(90);
  });

  it('kasnak merkezleri dims koordinatlarına 1 cm içinde', () => {
    const checkPulley = (partId, target) => {
      const part = registry.get(partId);
      const pulley = part.object.getObjectByName('kasnak');
      expect(pulley, `${partId} kasnak mesh`).toBeTruthy();
      const center = new Box3().setFromObject(pulley).getCenter(new Vector3());
      expect(center.distanceTo(new Vector3(...target)), partId).toBeLessThan(0.01);
    };

    checkPulley('krank-kasnagi', D.krankKasnagi);
    checkPulley('alternator', D.alternatorKasnagi);
    checkPulley('v-kayisi', D.gerdiriciKasnagi);
  });
});
