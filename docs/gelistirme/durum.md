# Kaldığımız yer (2026-12-28)

Ayrıntılı rapor: Obsidian `Otomobil\FAZ 1.md` ve `FAZ 2.md`; ertelenenler: `Otomobil\Ertelenen Isler.md`.

## Görsellik ve gerçekçilik (2026-12-28)
- Kaporta tek sürekli yüzeyden yeniden kuruldu; vernikli boya, stüdyo yansımaları, gerçek gölge, seramik bantlı
  camlar, mercekli farlar, yeni jant ve lastik kabartması. Kenar çizgileri varsayılan kapalı.
- 131 test, ilk JS 208 KB gzip. Intel UHD 1280×800: 10–14 ms/kare, 291 çizim çağrısı (önce 549).
- Checkpoint (görsel iş öncesi): `9206dde`.

## Bitti ve commitlendi (HEAD `34eedfd`)
- Tüm modeller (dört tür), metinler, Motor Atölyesi, Arıza Laboratuvarı, tembel yükleme.
- Gemini mimari incelemesi düzeltmeleri; Intel UHD performansı (saydam kaporta 23,9 → ~5 ms);
  fare takılması (OrbitControls damping kapalı); `?perf` ölçüm paneli.
- Türkçe metin çapraz okuması (Hydrogen tarama + Neon hakemliği, 71 satır, elle doğrulandı).
- Çakışma testleri: kaput, yolcu tabanı, darbe kirişleri (`tests/clearance.test.js`).

## Ek olarak bitti (2026-11-29 öğleden sonra)
- Arıza kataloğu ↔ model sözleşme testi; mobil dokunma hedefleri ≥ 40 px; sökme yönü düzeltmeleri;
  üretim önizlemesinde CSP ihlali ve konsol hatası 0. `npm run preview` için .claude/launch.json → 4273.

## Sırada (çoğu kullanıcı kararı ister)
1. İnsan uzman içerik incelemesi (yayın öncesi zorunlu).
2. Ekran okuyucu testi; Lighthouse (kurulu değil — kurulum onayı).
3. Barındırma, alan adı, og:image.
4. Ayrıntılı görsel QA (parça parça yakın inceleme).

## Tuzaklar
- Windows'ta `aux`, `con`, `nul`, `prn` dosya adı olamaz.
- Arka planda dosya düzenlenirken `npm run dev` sayfayı yeniler (HMR); test için `npm run preview`.
- Antigravity işleri yalnızca `antigravity-delegate` skill'iyle.
