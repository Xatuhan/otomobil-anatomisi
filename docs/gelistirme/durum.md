# Kaldığımız yer (2026-11-29)

Ayrıntılı rapor: Obsidian `Otomobil\FAZ 1.md`; ertelenenler: `Otomobil\Ertelenen Isler.md`.

## Bitti ve commitlendi (HEAD `34eedfd`)
- Tüm modeller (dört tür), metinler, Motor Atölyesi, Arıza Laboratuvarı, tembel yükleme.
- Gemini mimari incelemesi düzeltmeleri; Intel UHD performansı (saydam kaporta 23,9 → ~5 ms);
  fare takılması (OrbitControls damping kapalı); `?perf` ölçüm paneli.
- Türkçe metin çapraz okuması (Hydrogen tarama + Neon hakemliği, 71 satır, elle doğrulandı).
- Çakışma testleri: kaput, yolcu tabanı, darbe kirişleri (`tests/clearance.test.js`).

## Sırada
1. Tam görsel QA (sök/tak yönleri, patlatma, tür bazında motor bölmesi).
2. Mobil 375 px, ekran okuyucu, Lighthouse.
3. Arıza kataloğu parça kimlikleri için sözleşme testi.
4. İnsan uzman içerik incelemesi (yayın öncesi zorunlu).

## Tuzaklar
- Windows'ta `aux`, `con`, `nul`, `prn` dosya adı olamaz.
- Arka planda dosya düzenlenirken `npm run dev` sayfayı yeniler (HMR); test için `npm run preview`.
- Antigravity işleri yalnızca `antigravity-delegate` skill'iyle.
