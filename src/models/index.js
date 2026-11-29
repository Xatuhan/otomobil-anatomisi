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

const BASE_MODULES = {
  body, interior, chassis, steering, brakes, wheels, ice, petrol, drivetrain,
  cooling, electrical, exhaust, climate,
};

const LAZY_LOADERS = {
  diesel: () => import('./diesel.js'),
  lpg: () => import('./lpg.js'),
  ev: () => import('./ev.js'),
};

const VARIANT_MODULE = { dizel: 'diesel', lpg: 'lpg', ev: 'ev' };

const loadedMods = new Map();
const inflightMods = new Map();
const builtByRegistry = new WeakMap();

function trackerOf(registry) {
  let t = builtByRegistry.get(registry);
  if (!t) {
    t = { built: new Set(), inflight: new Map() };
    builtByRegistry.set(registry, t);
  }
  return t;
}

/**
 * Türe özgü tembel modülleri yükler ve önbelleğe alır.
 * Hata durumunda bekleyen kayıt temizlenir, yeniden deneme çalışır.
 */
export async function loadModelModules(names = Object.keys(LAZY_LOADERS)) {
  await Promise.all(
    names.map(async (name) => {
      if (BASE_MODULES[name] || loadedMods.has(name)) return;
      const loader = LAZY_LOADERS[name];
      if (!loader) throw new Error(`Bilinmeyen model modülü: ${name}`);
      let p = inflightMods.get(name);
      if (!p) {
        p = loader()
          .then((mod) => {
            loadedMods.set(name, mod);
            return mod;
          })
          .finally(() => {
            inflightMods.delete(name);
          });
        inflightMods.set(name, p);
      }
      await p;
    }),
  );
}

/**
 * Verilen türün özel modülü henüz bu kayıt defterinde kurulmadıysa kurar.
 * Yeni kurulan gruplar ilk başta `visible = false` olarak eklenir; böylece geç çözümlenen
 * istekler başka bir türün üzerine hayalet parça çıkaramaz.
 */
export async function ensureVariant(variant, registry, root) {
  const modName = VARIANT_MODULE[variant];
  if (!modName) return [];
  const t = trackerOf(registry);
  if (t.built.has(modName)) return [];
  let p = t.inflight.get(modName);
  if (!p) {
    p = (async () => {
      await loadModelModules([modName]);
      if (t.built.has(modName)) return [];
      const stage = new Group();
      loadedMods.get(modName).build(createContext(registry, stage));
      const added = [...stage.children];
      for (const o of added) {
        o.visible = false;
        root.add(o);
      }
      t.built.add(modName);
      return added;
    })().finally(() => {
      t.inflight.delete(modName);
    });
    t.inflight.set(modName, p);
  }
  return p;
}

/**
 * Aracı modül modül kurar ve her modülden sonra ana iş parçacığını bırakır,
 * böylece yükleme sırasında sayfa donmaz ve ilerleme gösterilebilir.
 */
export async function buildVehicleAsync(registry, onProgress = () => {}, { variant = null } = {}) {
  const root = new Group();
  root.name = 'arac';
  const ctx = createContext(registry, root);
  const t = trackerOf(registry);

  const baseNames = Object.keys(BASE_MODULES);
  const lazyNames =
    variant === null
      ? Object.keys(LAZY_LOADERS)
      : VARIANT_MODULE[variant]
        ? [VARIANT_MODULE[variant]]
        : [];

  if (lazyNames.length) await loadModelModules(lazyNames);

  const names = [...baseNames, ...lazyNames];
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    const mod = BASE_MODULES[name] ?? loadedMods.get(name);
    mod.build(ctx);
    t.built.add(name);
    onProgress((i + 1) / names.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  return root;
}

/**
 * Tüm aracı kurar ve kayıt defterine ekler. `only` verilirse yalnızca o modüller kurulur
 * (geliştirmede tek sistem incelemek için).
 */
export function buildVehicle(registry, { only = null } = {}) {
  const root = new Group();
  root.name = 'arac';
  const ctx = createContext(registry, root);
  const t = trackerOf(registry);
  const names = only ?? [...Object.keys(BASE_MODULES), ...Object.keys(LAZY_LOADERS)];
  for (const name of names) {
    const mod = BASE_MODULES[name] ?? loadedMods.get(name);
    if (!mod) {
      const msg = LAZY_LOADERS[name]
        ? `Modül henüz yüklenmedi: ${name}; önce loadModelModules() çağırın.`
        : `Bilinmeyen model modülü: ${name}`;
      throw new Error(msg);
    }
    mod.build(ctx);
    t.built.add(name);
  }
  return root;
}
