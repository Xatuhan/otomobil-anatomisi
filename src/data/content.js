/**
 * Parça metinleri: src/data/parts/<modül>.json dosyalarından derlenir (modelleyici başına bir dosya).
 * Biçim: { "system": "<varsayılan sistem>", "parts": { "<bilgi-kimliği>": { ad, kisa, gorev, nasil,
 *          belirtiler[], bakim, teknik, system? } } }
 * Kayıt düzeyindeki `system` dosyanınkini geçersiz kılar.
 */
const files = import.meta.glob('./parts/*.json', { eager: true, import: 'default' });

export const FIELDS = ['ad', 'kisa', 'gorev', 'nasil', 'belirtiler', 'bakim', 'teknik'];

function compile() {
  const out = new Map();
  for (const [path, file] of Object.entries(files)) {
    for (const [id, entry] of Object.entries(file.parts ?? {})) {
      if (out.has(id)) throw new Error(`Yinelenen metin kaydı "${id}" (${path})`);
      // Kayıt kendi sistemini belirtebilir (ör. diesel.json içindeki "dpf" → "egzoz").
      out.set(id, Object.freeze({ ...entry, id, system: entry.system ?? file.system, file: path }));
    }
  }
  return out;
}

export const CONTENT = compile();

export function contentOf(info) {
  return CONTENT.get(info) ?? null;
}
