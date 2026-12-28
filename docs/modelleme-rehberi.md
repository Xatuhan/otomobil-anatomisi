# Modelleme rehberi

Araç modellerini yazan herkes için (insan ya da ajan) ortak kurallar.

## Okunacak dosyalar

- `docs/superpowers/specs/2026-11-28-otomobil-anatomisi-tasarim.md` — tasarım (özellikle §4 başarısızlık sayılanlar, §7 performans, §10 içerik).
- `src/models/context.js` — `ctx.mesh`, `ctx.part` sözleşmesi.
- `src/models/dims.js` — ölçüler ve sistemler arası **bağlantı noktaları**. Başka bir sistemle buluşan bir noktayı uydurmayın; buradan alın.
- `src/models/wheels.js` + `src/data/parts/wheels.json` — **referans** modelleyici ve metin kalitesi.
- `src/core/shapes.js`, `src/core/materials.js` — şekil kitaplığı ve malzemeler.
- `tests/vehicle.contract.test.js` — her parçanın geçmesi gereken sözleşme.

## Koordinatlar

+X ileri, +Y yukarı, +Z sol (sürücü tarafı, soldan direksiyon), zemin y=0, aks mesafesi ortası x=0. Birim metre.

## Modelleme kalitesi

- Gerçek silüet: kutu yığını değil. Döküm parçada nervür ve flanş, borularda kıvrım, kayışta kasnak,
  yayda sarım, cıvata başlarında altıgen. Ölçüleri gerçek bir C segmenti araçtan türetin.
- Aynı malzemeyi paylaşan alt şekilleri `S.merge` ile **tek mesh**'e birleştirin. Bir parça çoğunlukla
  1–3 mesh'tir. Modül başına mesh bütçesi görevde yazar; tüm araç tür başına < 300 mesh.
- Dış yüzeye oturan her şey `body-surface.js` yüzeyinden `S.panel` ile kesilir: `us`/`vs` düğümleri kenar ve
  hatlarda sıklaştırılır, delikler `mask` ile açılır, `thickness: 0` cam içindir. Derzin arkasına siyah fitil (`seal`) konur.
- İç parça dış kabuğu delmemeli: `tests/models/panel.test.js` (tavan, camlar) ve `tests/clearance.test.js` (kaput) denetler.
- Üçgen sayısı makul: küçük parça birkaç yüz, büyük parça birkaç bin üçgen. `segments` değerlerini
  büyüklüğe göre seçin (küçük cıvata 6–12, jant 64).
- Çakışan eş düzlemli yüzey (z-fighting) bırakmayın; birbirine değen parçalar arasında 1–2 mm boşluk.
- Tekrar eden parçalar (4 buji, 2 ön kapı) ayrı `id` (`buji-1` … `buji-4`) ama ortak `info` (`buji`) ile eklenir.
- `variants` doğru olmalı: `V.ALL`, `V.ICE` (benzin, dizel, lpg), `V.PETROL` (benzin, lpg), `['dizel']`, `['ev']`, `['lpg']`.
- `detach`: parçanın gerçekte söküldüğü yön (motor bölmesinden yukarı, kapılar dışa, alt takım aşağı/yana),
  tipik 0.3–0.9 m. `explode`: patlatılmış görünümde sistemlerin katman katman ayrılacağı öteleme,
  tipik 0.1–0.8 m; gövde parçaları en çok, iç parçalar daha az açılır.
- Parça grup kökü (`at`) parçanın kendi merkezinde olsun; meshler köke göre yerleştirilir.

## Metin kuralları

- Sade Türkçe, açıklanmamış jargon yok; terim geçiyorsa ilk geçtiği yerde açıklanır.
- Alanlar: `ad`, `kisa` (1–2 cümle), `gorev`, `nasil`, `belirtiler` (2–5 madde), `bakim`, `teknik`.
- Sayılar "tipik/yaklaşık" aralık olarak; kesin değer gibi sunulmaz.
- `bakim` her zaman "Üreticinin bakım kitapçığı esastır." cümlesini içerir.
- Teknik doğruluk her şeyden önce gelir. Emin olmadığınız bir değeri yazmayın.
- Kod içinde Türkçe metni büyük/küçük harfe çevirmeyin.
- Dosya: `src/data/parts/<modül>.json`; kayıt başka sistemdeyse kayda `"system": "<id>"` ekleyin.

## Test

- Kendi testiniz: `tests/models/<modül>.test.js` — `buildVehicle(registry, { only: [...] })` ile yalnızca
  kendi modüllerinizi kurar; beklenen parçaların hangi türlerde olduğunu/olmadığını doğrular.
- Sözleşme testi: `npx vitest run tests/vehicle.contract.test.js`.
