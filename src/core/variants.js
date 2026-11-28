export const VARIANTS = Object.freeze(['benzin', 'dizel', 'lpg', 'ev']);

export const VARIANT_LABELS = Object.freeze({
  benzin: 'Benzinli',
  dizel: 'Dizel',
  lpg: 'LPG',
  ev: 'Elektrikli',
});

/** İçten yanmalı motorlu türler. */
export const ICE = Object.freeze(['benzin', 'dizel', 'lpg']);
/** Benzin motoru olan türler (LPG = benzin + LPG kiti). */
export const PETROL = Object.freeze(['benzin', 'lpg']);
export const ALL = VARIANTS;

export const DEFAULT_VARIANT = 'benzin';

export function isVariant(v) {
  return typeof v === 'string' && VARIANTS.includes(v);
}
