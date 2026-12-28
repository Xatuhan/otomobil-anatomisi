# Otomobil Anatomisi — proje kuralları

Öğretme amaçlı, pazara hazır 3D otomobil sitesi: parçalar tıklanır, sökülür, okunur; dört güç
aktarma türü (benzin, dizel, LPG, elektrikli); Motor Atölyesi (dört zaman çevrimi, PMSM) ve
Arıza Laboratuvarı (neden-sonuç benzetimi). Arayüz ve metinler Türkçe.

- Tasarım: `docs/superpowers/specs/2026-11-28-otomobil-anatomisi-tasarim.md`
- Plan: `docs/superpowers/plans/2026-11-28-otomobil-anatomisi.md`
- Güncel durum ve sıradaki işler: `docs/gelistirme/durum.md`
- Modelleme kuralları: `docs/modelleme-rehberi.md`; alt ajan görev tanımları: `docs/gelistirme/ajan-gorevleri.md`

## Komutlar

```powershell
npm run dev      # http://localhost:5173 (Claude önizlemesi: .claude/launch.json → 5273)
npm test         # vitest run — tamamı yeşil olmadan commit yok
npm run build    # dist/ — ilk JS ≤ 250 KB gzip, Vite uyarısı 0
```

## Mimari kararlar (değiştirmeden önce düşün)

- Vite + sade ES modülleri. Çalışma zamanı bağımlılığı **yalnızca `three`**; geliştirme: `vite`,
  `vitest`. Yeni paket ekleme → aşağıdaki istisna günlüğüne tarih + gerekçe.
- Parçalar kodla modellenir (`src/models/*.js`, `build(ctx)`); dış model dosyası/lisanslı varlık yok.
  `ctx` yalnızca `mesh`, `part`, `M`, `S`, `D`, `V` verir (`ctx.THREE` bilerek kaldırıldı: ağaç sallama).
- Koordinatlar: +X ileri, +Y yukarı, +Z sol (sürücü), zemin y=0, aks ortası x=0, metre.
  Sistemler arası buluşma noktaları **yalnızca `src/models/dims.js`**'ten alınır.
- Parça kimliği kebab-case ASCII; tekrar eden parçalar ayrı `id`, ortak `info` (ör. `lastik-on-sol` → `lastik`).
  Metin `src/data/parts/<modül>.json` içinde `info` anahtarıyla; kayıt başka sistemdeyse `"system"` alanı.
- Türler: `benzin`, `dizel`, `lpg`, `ev`. LPG = benzin parçaları + LPG kiti. Dizel/LPG/EV modülleri ve
  metin paketi tembel yüklenir (`models/index.js` → `ensureVariant`, `data/content.js` → `loadContent`).
- Sahne isteğe bağlı çizilir (boşta rAF yok). Montaj durumu (`core/assembly.js`) tek gerçek kaynak:
  söküm, patlatma, hayalet, ton, geçici öteleme (titreşim) hep oradan; parçaların konumuna dışarıdan yazılmaz.
- Dış kabuk tek sürekli yüzeydir (`src/models/body-surface.js`: `shell`, `roof`, `rail`, `hoodY`, `deckY`).
  Kaporta paneli, cam, far ve stop bu yüzeyden `S.panel` ile kesilir; panele özel ayrı eğri yazılmaz (derzler kayar).
- Işık: `core/studio.js` ortamı bir kez pişirilir. Gölge haritası yalnızca sahne değişince, harekette en çok
  120 ms'de bir yenilenir: sahne değişince `requestRender()`; yalnızca kamera değişince viewer içindeki `redraw()`.
- Dokular tuvalde çizilir (`core/textures.js`); DOM yoksa `null` döner, malzeme dokusuz çalışmalıdır.
- Kenar çizgileri varsayılan kapalı ("Çizgiler" kutusu); hayalet parçanın çizgisi her zaman görünür.
- Modlar (`atolye`, `ariza`) dinamik `import()` ile yüklenir ve kendi kaplarına çizilir; araç bileşenlerinin
  kabı yalnızca gizlenir (`app.js` → `setMode`).
- Arıza benzetimi saf JS (`src/faults/sim.js`, DOM/three yok), belirlenimci; arızalar yalnızca bağ/sağlık
  bozar, sonuç kurallardan doğar. Çelişen arızalar `conflicts` ile reddedilir.

## Güvenlik ve performans kuralları

- Üçüncü taraf istek yok (CDN, yazı tipi, analitik, çerez). CSP: derlemede `<meta>` (frame-ancestors hariç,
  meta'da geçersiz) + `public/_headers` (tam politika). Satır içi betik/stil üretme.
- DOM'a dinamik veri yalnızca `textContent`/`createElement` (`ui/dom.js` → `el`). `append`'e dizi verme:
  yay (`...list`) — yoksa "[object HTMLDivElement]" yazar (iki kez yaşandı).
- Türkçe metinde `toUpperCase/toLowerCase` yok; gerekiyorsa `toLocale…('tr-TR')`. Başlıklar düz yazılır ("GÖREVİ").
- Bütçe: tür başına < 300 mesh, çizim çağrısı < 600, ilk JS ≤ 250 KB gzip.
- Kaputun altı dar: motor bölmesinde tepe yüksekliği x=1.47'de ≤ 0.875, x=1.76'da ≤ 0.825.
  `tests/clearance.test.js` kaputtan taşan parçayı yakalar.

## Bilinen tuzaklar

- Windows'ta `aux`, `con`, `nul`, `prn`, `com1` dosya adı olamaz; git açamaz (`aux.test.js` yaşandı).
- Bazı model dosyaları CRLF satır sonlu (`ice.js`, `petrol.js`); betikle düzenlerken satır sonunu koru.
- `tests/sim.exhaustive.test.js` ve araç kuran testler ağır; `testTimeout` 20 sn (vite.config.js).
- Gizli/arka plandaki tarayıcı panelinde rAF yavaşlar; atölye/benzetim yavaş akıyorsa hata sanma.

## Çalışma düzeni

- Alt ajanlar Sonnet ile çalışır, yalnızca işi yapıp kısa rapor verir; kontrol ve birleştirme ana oturumda.
- Mimari görüş: Fable 5.2 (salt okunur). Antigravity/Gemini işleri yalnızca kullanıcı düzeyindeki
  `antigravity-delegate` skill'i üzerinden (Hydrogen: eş zamanlı rutin işler; Argon/Neon: ayrıntılı iş ve inceleme).
- Belgeleme: Obsidian `Otomobil\FAZ N.md` + `Ertelenen Isler.md` (FAZ 1: 2026-11-29, FAZ 2: 2026-12-28).

## Git ve GitHub

- Uzak depo: `origin` = github.com/Xatuhan/otomobil-anatomisi (public). İş `development` dalında yapılır.
- `master` korumalı (kural seti `master-koruma`: PR zorunlu, zorla gönderim ve silme yok, CI geçmeli).
  `master`'a hiçbir zaman doğrudan gönderilmez; `development → master` PR'ı ve birleştirme
  kullanıcının açık onayıyla.
- Yerel kancalar `.githooks/` (`git config core.hooksPath .githooks`): sır taraması + master'a push engeli.
- CI: `.github/workflows/ci.yml` (npm ci, audit high, test, build); eylemler SHA ile sabit.

## Bağımlılık istisna günlüğü

- 2026-11-28 — `three`, `vite`, `vitest`: temel araç zinciri (tasarımda onaylı).
