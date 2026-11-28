# Kaldığımız yer (2026-11-28)

## Bitti ve commitlendi
- İskele, CSP/başlıklar, çekirdek (kayıt defteri, montaj, görüntüleyici, seçim, yönlendirici, arama),
  şekil kitaplığı, arayüz kabuğu, tekerlek modeli.
- Modeller + metinler + testler: elektrikli (ev), dizel, LPG, soğutma, elektrik, egzoz, klima.
- Gemini mimari incelemesinin 1–4, 6–8. maddelerinin düzeltmeleri (mod kapları, azaltılmış hareket,
  kenar önbelleği, kare süresiyle kalite, seçimde çoklu dokunma, titreşim/montaj çakışması, CSP meta,
  ARIA, lamba yanıp sönme hızı).

## Ajanlarda sürüyordu (Sonnet; görev tanımı `ajan-gorevleri.md`)
- A kaporta + iç mekân, B şasi/direksiyon/fren, C1 motor/benzin/şanzıman (ice.js, petrol.js yarım),
  F arıza benzetimi (state.js, catalog.js var; sim.js + testler + çelişen arızalar), G atölye modelleri
  (cycle.js var; engine-model.js yarım). Diskte ne varsa oradan devam edilir.

## Sırada
1. Ajan çıktılarını oku, `npx vitest run` tamamı yeşil, tarayıcıda dört türü ve modları kontrol et.
2. `ctx.THREE` kullanımını kaldır (ağaç sallama; Gemini madde 3), sözleşme testine çizgi sayısını ekle.
3. Arıza kataloğundaki parça kimlikleri için sözleşme testi (Gemini madde 5).
4. İçerik çapraz okuması (Antigravity/Gemini, salt okunur, `--settings '{"permissions":{"deny":["command(*)"]}}'`).
5. Performans/güvenlik ölçümü, proje CLAUDE.md, Obsidian FAZ notu.

## Tuzak
- Windows'ta `aux`, `con`, `nul`, `prn` dosya adı olamaz (git açamaz): `aux.test.js` → `yardimci-sistemler.test.js`.
