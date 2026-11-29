/**
 * Arıza kataloğu ↔ araç modeli sözleşmesi: arızaların ve benzetim olaylarının işaret ettiği
 * parça kimlikleri, ilgili türün 3D modelinde bulunmalı (yoksa sahnede tonlanacak parça olmaz).
 */
import { describe, it, expect } from 'vitest';
import { createRegistry } from '../src/core/registry.js';
import { buildVehicleAsync } from '../src/models/index.js';
import { FAULTS, CONDITIONS, runScenario } from '../src/faults/sim.js';

const registry = createRegistry();
await buildVehicleAsync(registry);
const infosOf = (variant) => new Set(registry.forVariant(variant).map((p) => p.info));

describe('arıza kataloğu sözleşmesi', () => {
  it('her arızanın parçaları, arızanın geçtiği her türde modelde var', () => {
    const bad = [];
    for (const f of FAULTS) {
      for (const v of f.variants) {
        const have = infosOf(v);
        for (const p of f.parts ?? []) if (!have.has(p)) bad.push(`${f.id} [${v}] → ${p}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('benzetim olaylarının parçaları modelde var', () => {
    const bad = new Set();
    for (const f of FAULTS) {
      for (const v of f.variants) {
        const have = infosOf(v);
        for (const condition of CONDITIONS) {
          const { events } = runScenario({ variant: v, condition, faults: [{ id: f.id, at: 0 }] }, { maxT: 900, dt: 1 });
          for (const e of events) for (const p of e.parts ?? []) if (!have.has(p)) bad.add(`${f.id} [${v}/${condition}] ${e.id} → ${p}`);
        }
      }
    }
    expect([...bad]).toEqual([]);
  }, 120_000);
});
