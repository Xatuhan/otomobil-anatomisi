const FOLD = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

/** Türkçe kurallı küçük harfe çevirir ve aksanları katlar ("İNVERTÖR" → "invertor"). */
export function normalizeTr(s) {
  return String(s ?? '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFC')
    .replace(/[çğıöşüâîû]/g, (c) => FOLD[c])
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * entries: { ad, kisa?, ... } dizisi. Sorgunun her kelimesi eşleşmelidir.
 * Sıralama: adın bir kelimesi sorguyla başlayanlar → adında geçenler → yalnızca açıklamada geçenler.
 */
export function searchParts(query, entries) {
  const q = normalizeTr(query);
  if (!q) return entries.slice();
  const words = q.split(' ');
  const scored = [];
  for (const e of entries) {
    const name = normalizeTr(e.ad);
    const text = name + ' ' + normalizeTr(e.kisa);
    if (!words.every((w) => text.includes(w))) continue;
    const nameWords = name.split(' ');
    let score = 2;
    if (words.every((w) => name.includes(w))) score = 1;
    if (words.every((w) => nameWords.some((nw) => nw.startsWith(w)))) score = 0;
    scored.push([score, e]);
  }
  return scored.sort((a, b) => a[0] - b[0]).map((s) => s[1]);
}
