/**
 * Parça metinleri: src/data/parts/<modül>.json dosyalarından derlenir (modelleyici başına bir dosya).
 * Biçim: { "system": "<varsayılan sistem>", "parts": { "<bilgi-kimliği>": { ad, kisa, gorev, nasil,
 *          belirtiler[], bakim, teknik, system? } } }
 * Kayıt düzeyindeki `system` dosyanınkini geçersiz kılar.
 */
export const FIELDS = ['ad', 'kisa', 'gorev', 'nasil', 'belirtiler', 'bakim', 'teknik'];

export const CONTENT = new Map();

let loaded = false;
let loading = null;

export function isContentLoaded() {
  return loaded;
}

export async function loadContent() {
  if (loaded) return CONTENT;
  if (loading) return loading;
  loading = (async () => {
    try {
      const { default: files } = await import('./parts-bundle.js');
      if (!loaded) {
        for (const [path, file] of Object.entries(files)) {
          for (const [id, entry] of Object.entries(file.parts ?? {})) {
            if (CONTENT.has(id)) throw new Error(`Yinelenen metin kaydı "${id}" (${path})`);
            // Kayıt kendi sistemini belirtebilir (ör. diesel.json içindeki "dpf" → "egzoz").
            CONTENT.set(id, Object.freeze({ ...entry, id, system: entry.system ?? file.system, file: path }));
          }
        }
        loaded = true;
      }
      return CONTENT;
    } catch (err) {
      CONTENT.clear();
      throw err;
    } finally {
      loading = null;
    }
  })();
  return loading;
}

export function contentOf(info) {
  return CONTENT.get(info) ?? null;
}
