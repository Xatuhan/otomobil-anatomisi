import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import { buildEngine } from '../src/workshop/engine-model.js';
import { buildMotor } from '../src/workshop/motor-model.js';
import workshopData from '../src/data/workshop.json';

const FIELDS = ['ad', 'kisa', 'gorev', 'nasil', 'belirtiler', 'bakim', 'teknik'];

function countMeshes(root) {
  let n = 0;
  root.traverse((o) => {
    if (o.isMesh) n++;
  });
  return n;
}

function findNaNMeshes(root) {
  const bad = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry?.getAttribute('position');
    if (!pos || pos.count === 0) {
      bad.push(o.name || o.userData.partId || 'adsiz-bos');
      return;
    }
    const arr = pos.array;
    for (let i = 0; i < arr.length; i++) {
      if (!Number.isFinite(arr[i])) {
        bad.push(o.name || o.userData.partId || 'adsiz-nan');
        return;
      }
    }
  });
  return bad;
}

function pistonWorldY(engine, id) {
  engine.root.updateMatrixWorld(true);
  const part = engine.registry.get(id);
  const mover = part.object.children[0];
  return new Vector3().setFromMatrixPosition(mover.matrixWorld).y;
}

describe('Motor Atölyesi modelleri ve içerik sözleşmesi', () => {
  const benzin = buildEngine({ variant: 'benzin' });
  const lpg = buildEngine({ variant: 'lpg' });
  const dizel = buildEngine({ variant: 'dizel' });
  const motor = buildMotor();
  const allModels = [
    ['benzin', benzin],
    ['lpg', lpg],
    ['dizel', dizel],
    ['ev', motor],
  ];

  it('tüm modeller WebGL olmadan kurulur ve beklenen API\'yi döndürür', () => {
    for (const [name, m] of allModels) {
      expect(m.root?.isObject3D, name).toBe(true);
      expect(m.registry, name).toBeTruthy();
      expect(Array.isArray(m.parts) && m.parts.length > 0, name).toBe(true);
    }
    expect(typeof benzin.setCrank).toBe('function');
    expect(typeof dizel.setCrank).toBe('function');
    expect(typeof motor.setAngle).toBe('function');
  });

  it('workshop.json ile modeller arasında bire bir bilgi eşleşmesi vardır', () => {
    const usedInfo = new Set();
    const systemMismatches = [];

    for (const [name, m] of allModels) {
      for (const p of m.parts) {
        usedInfo.add(p.info);
        const entry = workshopData.parts[p.info];
        if (entry && entry.system !== p.system) {
          systemMismatches.push(`${name}:${p.id} (${p.system} !== ${entry.system})`);
        }
      }
    }

    const jsonKeys = new Set(Object.keys(workshopData.parts));
    const missing = [...usedInfo].filter((k) => !jsonKeys.has(k));
    const orphaned = [...jsonKeys].filter((k) => !usedInfo.has(k));

    expect(missing).toEqual([]);
    expect(orphaned).toEqual([]);
    expect(systemMismatches).toEqual([]);
  });

  it('workshop.json içindeki tüm zorunlu metin alanları eksiksiz ve kurallara uygundur', () => {
    const badFields = [];
    const badBakim = [];

    for (const [id, entry] of Object.entries(workshopData.parts)) {
      for (const f of FIELDS) {
        const v = entry[f];
        const ok =
          f === 'belirtiler'
            ? Array.isArray(v) && v.length >= 2 && v.every((s) => typeof s === 'string' && s.trim().length > 5)
            : typeof v === 'string' && v.trim().length > (f === 'ad' ? 1 : 15);
        if (!ok) badFields.push(`${id}.${f}`);
      }
      if (!/üretici/i.test(entry.bakim) || !entry.bakim.includes('Üreticinin bakım kitapçığı esastır.')) {
        badBakim.push(id);
      }
    }

    expect(badFields).toEqual([]);
    expect(badBakim).toEqual([]);
  });

  it('dizel motorda kızdırma bujileri ve dizel enjektörleri var, benzinli ateşleme parçaları yok', () => {
    for (let c = 1; c <= 4; c++) {
      expect(dizel.registry.has(`kizdirma-bujisi-${c}`)).toBe(true);
      expect(dizel.registry.has(`dizel-enjektoru-${c}`)).toBe(true);
      expect(dizel.registry.has(`buji-${c}`)).toBe(false);
      expect(dizel.registry.has(`benzin-enjektoru-${c}`)).toBe(false);
    }
    expect(dizel.registry.has('atesleme-bobini')).toBe(false);
  });

  it('benzin ve LPG motorlarda buji, ateşleme bobini ve benzin enjektörleri var, dizel parçaları yok', () => {
    for (const eng of [benzin, lpg]) {
      for (let c = 1; c <= 4; c++) {
        expect(eng.registry.has(`buji-${c}`)).toBe(true);
        expect(eng.registry.has(`benzin-enjektoru-${c}`)).toBe(true);
        expect(eng.registry.has(`kizdirma-bujisi-${c}`)).toBe(false);
        expect(eng.registry.has(`dizel-enjektoru-${c}`)).toBe(false);
      }
      expect(eng.registry.has('atesleme-bobini')).toBe(true);
    }
  });

  it('setCrank(0) ile piston-1 ÜÖN\'de, piston-2 AÖN\'de; setCrank(180) bunları tersine çevirir', () => {
    benzin.setCrank(0);
    const y1At0 = pistonWorldY(benzin, 'piston-1');
    const y2At0 = pistonWorldY(benzin, 'piston-2');
    const y3At0 = pistonWorldY(benzin, 'piston-3');
    const y4At0 = pistonWorldY(benzin, 'piston-4');

    expect(y1At0).toBeCloseTo(0.18, 5);
    expect(y2At0).toBeCloseTo(0.1, 5);
    expect(y1At0).toBeGreaterThan(y2At0);
    expect(y4At0).toBeCloseTo(y1At0, 5);
    expect(y3At0).toBeCloseTo(y2At0, 5);

    benzin.setCrank(180);
    const y1At180 = pistonWorldY(benzin, 'piston-1');
    const y2At180 = pistonWorldY(benzin, 'piston-2');

    expect(y1At180).toBeCloseTo(0.1, 5);
    expect(y2At180).toBeCloseTo(0.18, 5);
    expect(y2At180).toBeGreaterThan(y1At180);

    // Başlangıç durumuna geri al
    benzin.setCrank(0);
  });

  it('elektrik motoru beklenen tüm parçalara sahiptir ve setAngle(π/2) rotoru temiz döndürür', () => {
    const expectedIds = [
      'motor-govdesi',
      'stator',
      'stator-sargilari',
      'rotor',
      'motor-mili',
      'rulman-on',
      'rulman-arka',
      'resolver',
      'on-kapak',
      'arka-kapak',
    ];
    for (const id of expectedIds) expect(motor.registry.has(id), id).toBe(true);

    const rotorPart = motor.registry.get('rotor');
    const shaftPart = motor.registry.get('motor-mili');
    const resolverPart = motor.registry.get('resolver');
    const fieldArrow = motor.root.getObjectByName('manyetik-alan-oku');
    expect(fieldArrow).toBeTruthy();

    motor.setAngle(0);
    const arrowAt0 = fieldArrow.rotation.x;
    expect(rotorPart.object.children[0].rotation.x).toBeCloseTo(0, 10);
    expect(shaftPart.object.children[0].rotation.x).toBeCloseTo(0, 10);

    motor.setAngle(Math.PI / 2);
    expect(rotorPart.object.children[0].rotation.x).toBeCloseTo(Math.PI / 2, 10);
    expect(shaftPart.object.children[0].rotation.x).toBeCloseTo(Math.PI / 2, 10);
    expect(resolverPart.object.children[0].rotation.x).toBeCloseTo(Math.PI / 2, 10);
    expect(fieldArrow.rotation.x - arrowAt0).toBeCloseTo(Math.PI / 2, 10);
    // Parça kökü söküm/patlatma ile çakışmaması için yerinde kalmalı
    expect(rotorPart.object.rotation.x).toBe(0);

    motor.setAngle(0);
  });

  it('her modelde mesh sayısı bütçe içinde (≤ 140; elektrik motoru ≤ 30) ve geometrilerde NaN yok', () => {
    for (const [name, m] of allModels) {
      const count = countMeshes(m.root);
      expect(count, `${name} mesh`).toBeGreaterThan(0);
      expect(count, `${name} mesh`).toBeLessThanOrEqual(name === 'ev' ? 30 : 140);
      expect(findNaNMeshes(m.root), `${name} NaN`).toEqual([]);
    }
  });
});
