import { describe, it, expect } from 'vitest';
import { normalizeTr, searchParts } from '../src/core/search.js';

const E = [
  { id: 'kizdirma-bujisi', ad: 'Kızdırma bujisi', kisa: 'Dizel motoru soğukta ısıtır.' },
  { id: 'isi-pompasi', ad: 'Isı pompası', kisa: 'Elektrikli araçta kabini ısıtır.' },
  { id: 'invertor', ad: 'İnvertör', kisa: 'Doğru akımı alternatif akıma çevirir.' },
];

describe('Türkçe arama', () => {
  it('aksansız ve büyük/küçük harften bağımsız eşleşir', () => {
    expect(searchParts('kizdirma', E).map((e) => e.id)).toEqual(['kizdirma-bujisi']);
    expect(searchParts('KIZDIRMA', E).map((e) => e.id)).toEqual(['kizdirma-bujisi']);
    expect(searchParts('invertor', E).map((e) => e.id)).toEqual(['invertor']);
    expect(searchParts('İNVERTÖR', E).map((e) => e.id)).toEqual(['invertor']);
    expect(searchParts('ısı', E).map((e) => e.id)).toContain('isi-pompasi');
  });
  it('ada uyanlar açıklamaya uyanlardan önce gelir', () => {
    const r = searchParts('isi', E).map((e) => e.id);
    expect(r[0]).toBe('isi-pompasi');
    expect(r).toContain('kizdirma-bujisi'); // "ısıtır"
  });
  it('boş sorgu tümünü döndürür', () => {
    expect(searchParts('  ', E)).toHaveLength(3);
  });
  it('normalizeTr', () => {
    expect(normalizeTr('Şanzıman ÇĞÜÖİI')).toBe('sanziman cguoii');
  });
});
