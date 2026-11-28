import { isVariant, DEFAULT_VARIANT } from './variants.js';

export const MODES = Object.freeze(['arac', 'atolye', 'ariza']);
const MAX_HASH = 200;
const SEG_RE = /^[a-z0-9-]{1,64}$/;

function decode(seg) {
  try {
    return decodeURIComponent(seg);
  } catch {
    return '';
  }
}

/**
 * `#/<mod>/<tür>/<parça?>` biçimindeki adres parçasını çözer.
 * Her bölüm beyaz listeyle doğrulanır; geçersiz bölüm varsayılana düşer.
 */
export function parseHash(hash, isKnownPart) {
  const out = { mode: 'arac', variant: DEFAULT_VARIANT, partId: null };
  if (typeof hash !== 'string' || hash.length > MAX_HASH) return out;
  const segs = hash.replace(/^#\/?/, '').split('/').map(decode);
  const [mode, variant, part] = segs;
  if (!MODES.includes(mode)) return out;
  out.mode = mode;
  if (isVariant(variant)) out.variant = variant;
  if (part && SEG_RE.test(part) && typeof isKnownPart === 'function' && isKnownPart(part)) {
    out.partId = part;
  }
  return out;
}

export function formatHash({ mode = 'arac', variant = DEFAULT_VARIANT, partId = null }) {
  return `#/${mode}/${variant}` + (partId ? `/${partId}` : '');
}
