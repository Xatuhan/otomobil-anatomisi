# Otomobil Anatomisi

Bir otomobilin kaportasını, iskeletini, motorunu ve tüm aksamını etkileşimli 3D olarak anlatan,
öğretme amaçlı bir web sitesi. Arayüz ve bütün metinler Türkçedir.

Model jenerik bir C segmenti sedandır (belirli bir marka değildir) ve dört güç aktarma türüyle
gösterilir: **benzinli, dizel, LPG'li ve tam elektrikli**. Her türün kendine özgü bileşenleri
(ör. dizelde common rail, kızdırma bujisi, DPF ve AdBlue; LPG'de toroidal tank, multivalf ve
redüktör; elektriklide batarya paketi, invertör, araç üstü şarj cihazı ve turuncu yüksek gerilim
kabloları) ayrıca modellenmiş ve anlatılmıştır.

## Özellikler

- **Araç:** 90–126 parça (türe göre). Her parçaya tıklayın: ne işe yaradığı, nasıl çalıştığı,
  arıza belirtileri, bakımı ve açılır teknik ayrıntı. Parçaları tek tek ya da takım halinde
  söküp takın, aracı kaydırıcıyla katman katman parçalayın, kaportayı saydamlaştırın, sistemleri
  gizleyin. Her parçanın paylaşılabilir bağlantısı vardır (`#/arac/dizel/turbosarj`).
- **Motor Atölyesi:** motor sehpada; krank, biyeller, pistonlar, eksantrikler, supaplar ve triger
  kayışı tek tek sökülür. Dört zamanlı çevrim (ateşleme sırası 1-3-4-2, supap bindirmesi)
  yavaş çekimde canlandırılır; benzinde kıvılcım, dizelde sıkıştırmayla ateşleme. Elektrikli
  türde stator, rotor ve dönen manyetik alanıyla elektrik motoru açılır.
- **Arıza Laboratuvarı:** aracın durumunu (kapalı, kontak açık, rölanti, şehir içi, otoyol) ve en
  fazla üç arızayı seçin; sonucu gösterge panelinde (devir, hız, hararet, uyarı lambaları), zaman
  damgalı olay akışında ve 3D sahnede (tonlanan parçalar, kopan kayış, motor titreşimi, duman
  rengi) izleyin. Yaklaşık 40 arıza; sonuçlar elle yazılmış senaryolardan değil, aracın
  neden-sonuç modelinden üretilir, bu yüzden her birleşim tutarlıdır.
- Mobil uyumlu, klavyeyle kullanılabilir, WebGL olmayan cihazda katalog ve metinler çalışır.

## Başlangıç

Gerekenler: Node.js 20 veya üstü.

```powershell
npm install
```

```powershell
npm run dev
```

Tarayıcıda `http://localhost:5173` adresini açın.

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusu (dosya değişince sayfa yenilenir) |
| `npm test` | Bütün testler (Vitest) |
| `npm run build` | Üretim derlemesi → `dist/` (tamamen statik) |
| `npm run preview` | Üretim derlemesini yerelde açar |

Performansı ölçmek için adrese `?perf` ekleyin (`http://localhost:5173/?perf`): sağ üstte GPU
adı, fps, kare süresi, piksel oranı ve çizim çağrısı görünür. Hiçbir veri gönderilmez.

## Proje yapısı

```
src/
  core/        görüntüleyici, parça kayıt defteri, montaj durumu, seçim, yönlendirici, arama
  models/      kodla modellenmiş parçalar (sistem başına bir modül) + dims.js (ortak ölçüler)
  data/        parça metinleri (parts/*.json), atölye metinleri, sistem listesi
  workshop/    Motor Atölyesi (çevrim kinematiği, motor ve elektrik motoru modelleri)
  faults/      Arıza Laboratuvarı (benzetim, arıza kataloğu, gösterge paneli, sahne etkileri)
  ui/          katalog, parça sayfası, araç bandı, ölçüm paneli
tests/         birim, sözleşme, çakışma ve benzetim testleri
docs/          tasarım belgesi, uygulama planı, modelleme rehberi, geliştirme notları
```

## Mimari

- Vite + sade JavaScript (ES modülleri). Çalışma zamanı bağımlılığı yalnızca `three`.
- Parçalar kodla modellenir; dış model dosyası ya da lisanslı varlık yoktur. Kurallar:
  [docs/modelleme-rehberi.md](docs/modelleme-rehberi.md).
- Her parça kimliği bir metin kaydıyla eşleşir; sözleşme testi iki yönlü denetler.
- Sahne yalnızca bir şey değişince çizilir (boşta GPU kullanılmaz); yavaş cihazda çözünürlük
  kademeli düşer. Atölye, laboratuvar, dizel/LPG/elektrikli modülleri ve metinler tembel yüklenir.
- Arıza benzetimi saf JavaScript'tir (DOM ve Three.js'ten bağımsız), belirlenimcidir ve her
  arıza × koşul × tür birleşimiyle test edilir.

Ayrıntı: [tasarım belgesi](docs/superpowers/specs/2026-11-28-otomobil-anatomisi-tasarim.md) ·
[uygulama planı](docs/superpowers/plans/2026-11-28-otomobil-anatomisi.md) ·
[güncel durum](docs/gelistirme/durum.md).

## Kalite

- 125 otomatik test: kayıt defteri, yönlendirici, Türkçe arama, şekil kitaplığı, montaj durumu,
  araç ve arıza kataloğu sözleşmeleri, kaporta/taban/darbe kirişi çakışmaları, çevrim
  kinematiği, arıza benzetimi senaryoları ve kapsamlı birleşim taraması.
- Lighthouse (masaüstü, üretim derlemesi): erişilebilirlik 100, en iyi uygulamalar 100, SEO 100.
- İlk yüklenen JavaScript ≈ 203 KB (gzip).

## Güvenlik

Site hiçbir üçüncü taraf kaynağa istek göndermez; analitik ve çerez kullanmaz. Sıkı İçerik
Güvenliği Politikası (CSP) derlemede sayfaya eklenir; barındırmada aynı politika başlık olarak
gönderilmelidir:

- **Netlify / Cloudflare Pages:** `public/_headers` derlemeyle birlikte gelir, ek iş gerekmez.
- **nginx:** sunucu bloğuna ekleyin:

```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;
add_header X-Frame-Options "DENY" always;
location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
```

## Dallar ve katkı akışı

- `master` — kararlı sürüm, **korumalı**: doğrudan gönderim, zorla gönderim ve silme kapalı;
  değişiklik yalnızca PR ile ve CI denetimi (testler + derleme + `npm audit`) geçince alınır.
- `development` — süren geliştirme; işler burada yapılır, sonra `development → master` PR'ı açılır.

Klonladıktan sonra yerel kancaları bir kez etkinleştirin:

```powershell
git config core.hooksPath .githooks
```

- `pre-commit`: eklenen satırlarda anahtar/token kalıbı ya da sır dosyası (`.env`, `.pem`…) varsa
  commit'i durdurur.
- `pre-push`: bu bilgisayardan `master`'a doğrudan gönderimi engeller.

Dependabot bağımlılık açıklarını uyarır, haftalık güncelleme PR'larını `development`'a açar.

## İçerik uyarısı

Metinler öğretme amaçlıdır ve henüz bir insan uzman (otomotiv öğretmeni/teknisyen) tarafından
incelenmemiştir; bu inceleme yayından önce planlanmıştır. Sayısal değerler tipik aralıklardır;
bir aracın bakımı ve onarımı için üreticinin bakım kitapçığı esastır.
