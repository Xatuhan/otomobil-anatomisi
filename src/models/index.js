import { Group } from 'three';
import { createContext } from './context.js';
import * as body from './body.js';
import * as interior from './interior.js';
import * as chassis from './chassis.js';
import * as steering from './steering.js';
import * as brakes from './brakes.js';
import * as wheels from './wheels.js';
import * as ice from './ice.js';
import * as petrol from './petrol.js';
import * as drivetrain from './drivetrain.js';
import * as cooling from './cooling.js';
import * as electrical from './electrical.js';
import * as exhaust from './exhaust.js';
import * as climate from './climate.js';
import * as diesel from './diesel.js';
import * as lpg from './lpg.js';
import * as ev from './ev.js';

export const MODULES = {
  body, interior, chassis, steering, brakes, wheels, ice, petrol, drivetrain,
  cooling, electrical, exhaust, climate, diesel, lpg, ev,
};

/**
 * Tüm aracı kurar ve kayıt defterine ekler. `only` verilirse yalnızca o modüller kurulur
 * (geliştirmede tek sistem incelemek için).
 */
export function buildVehicle(registry, { only = null } = {}) {
  const root = new Group();
  root.name = 'arac';
  const ctx = createContext(registry, root);
  for (const [name, mod] of Object.entries(MODULES)) {
    if (only && !only.includes(name)) continue;
    mod.build(ctx);
  }
  return root;
}
