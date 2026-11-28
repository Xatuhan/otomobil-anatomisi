import { describe, it, expect } from 'vitest';
import { parseHash, formatHash } from '../src/core/router.js';

const known = (id) => ['buji', 'batarya-paketi'].includes(id);
const DEF = { mode: 'arac', variant: 'benzin', partId: null };

describe('yönlendirici', () => {
  it('geçerli bağlantıyı çözer', () => {
    expect(parseHash('#/arac/ev/buji', known)).toEqual({ mode: 'arac', variant: 'ev', partId: 'buji' });
    expect(parseHash('#/atolye/dizel', known)).toEqual({ mode: 'atolye', variant: 'dizel', partId: null });
  });
  it('bilinmeyen parça, mod ve türü varsayılana düşürür', () => {
    expect(parseHash('#/arac/benzin/yok-boyle', known)).toEqual(DEF);
    expect(parseHash('#/<script>/x', known)).toEqual(DEF);
    expect(parseHash('#/arac/hidrojen/buji', known)).toEqual({ ...DEF, partId: 'buji' });
    expect(parseHash('', known)).toEqual(DEF);
    expect(parseHash(undefined, known)).toEqual(DEF);
  });
  it('bozuk kodlamada hata atmaz', () => {
    expect(() => parseHash('#/arac/%E0%A4%A/buji', known)).not.toThrow();
    expect(parseHash('#/arac/%E0/%zz', known).partId).toBe(null);
  });
  it('aşırı uzun girdiyi işlemez', () => {
    expect(parseHash('#/arac/benzin/' + 'a'.repeat(5000), known)).toEqual(DEF);
  });
  it('formatHash ile gidiş-dönüş', () => {
    const s = { mode: 'ariza', variant: 'lpg', partId: 'buji' };
    expect(parseHash(formatHash(s), known)).toEqual(s);
    expect(formatHash({ mode: 'arac', variant: 'ev', partId: null })).toBe('#/arac/ev');
  });
});
