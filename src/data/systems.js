/** Parça sistemleri, katalogdaki sırasıyla. */
export const SYSTEMS = Object.freeze([
  { id: 'govde', ad: 'Kaporta ve Gövde' },
  { id: 'ic', ad: 'İç Mekân' },
  { id: 'sasi', ad: 'Şasi ve Süspansiyon' },
  { id: 'direksiyon', ad: 'Direksiyon' },
  { id: 'fren', ad: 'Fren' },
  { id: 'tekerlek', ad: 'Tekerlek' },
  { id: 'motor', ad: 'Motor' },
  { id: 'yakit', ad: 'Yakıt ve Ateşleme' },
  { id: 'dizel', ad: 'Dizel Sistemleri' },
  { id: 'lpg', ad: 'LPG Kiti' },
  { id: 'ev', ad: 'Elektrikli Tahrik' },
  { id: 'aktarma', ad: 'Şanzıman ve Aktarma' },
  { id: 'sogutma', ad: 'Soğutma' },
  { id: 'elektrik', ad: 'Elektrik' },
  { id: 'egzoz', ad: 'Egzoz ve Emisyon' },
  { id: 'klima', ad: 'Klima' },
]);

export const SYSTEM_IDS = new Set(SYSTEMS.map((s) => s.id));

export function systemName(id) {
  return SYSTEMS.find((s) => s.id === id)?.ad ?? id;
}
