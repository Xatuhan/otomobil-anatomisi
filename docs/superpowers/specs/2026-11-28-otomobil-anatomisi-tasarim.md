# Otomobil Anatomisi — Tasarım Belgesi

Tarih: 2026-11-28 · Durum: onay bekliyor

## 1. Amaç ve neden

Standart bir binek otomobilin kaportasını, iskeletini, iç aksamını ve güç aktarma sistemini
etkileşimli 3D olarak gösteren, öğretme amaçlı bir web sitesi. Kullanıcı herhangi bir parçaya
tıklar, parçanın adını, ne işe yaradığını ve nasıl çalıştığını okur, parçayı yerinden söküp
inceler. Ürün pazara çıkmaya hazır olmalı: doğru bilgi, hızlı, güvenli, mobilde kullanılabilir.

Aynı gövde dört güç aktarma türüyle gösterilir: **benzinli, dizel, LPG'li (benzin + LPG kiti)
ve tam elektrikli**. Her türün kendine özgü bileşenleri eksiksiz modellenir ve anlatılır.

## 2. Hedefler

- Aracın tüm ana sistemlerini gerçekçi oran ve yerleşimle 3D göstermek.
- Her parça tıklanabilir; seçince bilgi paneli açılır.
- Her parça tek tek sökülüp takılabilir (animasyonlu); tüm araç bir kaydırıcıyla parçalarına
  ayrılır (patlatılmış görünüm).
- Güç aktarma türü seçici: Benzinli / Dizel / LPG / Elektrikli. Seçim sahneyi, kataloğu ve
  metinleri günceller.
- Ayrı "Motor Atölyesi" sahnesi: motorun iç parçaları tek tek sökülür, çalışma çevrimi
  canlandırılır (benzinde kıvılcımla, dizelde sıkıştırmayla ateşleme; elektrikli motorda
  stator/rotor ve dönen manyetik alan).
- "Arıza Laboratuvarı": arıza(lar) + araç durumu seçilir, etkisi 3D sahnede, gösterge
  panelinde ve zaman damgalı neden-sonuç akışında izlenir (bkz. §13).
- İki katmanlı Türkçe metin: herkesin anlayacağı kısa açıklama + açılır "Teknik ayrıntı".
- Performans ve güvenlik her kararda en üst öncelik (bkz. §7, §8).

## 3. Hedef olmayanlar

- Kullanıcı hesabı, sunucu tarafı, veritabanı, reklam, analitik, çerez.
- Fotogerçekçi doku/malzeme (PBR doku haritaları). Gerçekçilik oran, yerleşim, parça sayısı
  ve teknik doğruluk üzerinden sağlanır.
- Çok dillilik (v1 yalnızca Türkçe; metinler veri dosyalarında durduğu için ileride eklenebilir).
- Belirli bir marka/modelin kopyası. Araç jenerik bir C segmenti sedandır.

## 4. Başarısızlık sayılacaklar (anti-hedefler)

- Oyuncak/karikatür görünümü; yanlış yerde ya da yanlış sayıda parça (ör. 3 silindirli
  krank mili, dizelde buji).
- Teknik olarak yanlış bilgi.
- Ağır sayfa: ilk açılışta takılan, telefonu ısıtan, pil tüketen sahne.
- Arkasında gerçek işlev olmayan düğme ya da sahte özellik.
- "Yapay zekâ işi" arayüz: arka plan üstünde yuvarlak kart yığınları, pastel bento ızgara.

## 5. Yaklaşımlar

| Yaklaşım | Artı | Eksi | Karar |
|---|---|---|---|
| **A. Kodla modellenmiş 3D (Three.js)** | Lisans riski yok, her parça ayrı nesne, hafif, söküp takma doğal | Modelleme emeği yüksek | **Seçildi** |
| B. 2D SVG teknik çizimler | Çok hafif, baskı kalitesinde | Döndürme ve söküp takma hissi yok | Elendi |
| C. Hazır GLB/FBX modeller | Görsel olarak zengin | Ticari lisans riski, MB'larca boyut, parça parça ayrılmış model bulmak neredeyse imkânsız | Elendi |

Kullanıcı A'yı ve mimariyi onayladı.

## 6. Mimari

- **Araç zinciri:** Vite + sade JavaScript (ES modülleri). Çatı yok. Çalışma zamanı
  bağımlılığı yalnızca `three`. Geliştirme bağımlılığı: `vite`, `vitest`.
- **Çıktı:** statik dosyalar (`dist/`). Herhangi bir statik barındırmaya (Netlify,
  Cloudflare Pages, GitHub Pages, nginx) konabilir.
- **Klasör düzeni:**
  - `src/core/` — görüntüleyici (renderer, kamera, OrbitControls), parça kayıt defteri,
    ortak malzemeler, küçük ara-değer (tween) motoru, seçim (raycast), yönlendirici.
  - `src/models/` — sistem başına modelleyici: `body`, `interior`, `chassis`,
    `suspension`, `steering`, `brakes`, `wheels`, `drivetrain`, `cooling`, `electrical`,
    `fuel-exhaust`, `ice-common`, `petrol`, `diesel`, `lpg`, `ev`.
  - `src/workshop/` — Motor Atölyesi sahnesi; dinamik `import()` ile yalnızca açılınca yüklenir.
  - `src/data/` — parça metinleri (JSON), sistem tanımları.
  - `src/ui/` — katalog, bilgi paneli, araç çubuğu, arama.
  - `tests/` — Vitest.
- **Parça sözleşmesi:** her modelleyici parçaları kayıt defterine şu bilgiyle ekler:
  `id` (kebab-case, kalıcı), `system`, `variants` (`benzin|dizel|lpg|ev` alt kümesi),
  `object` (Three.js grubu), söküm yönü/mesafesi, patlatma vektörü, isteğe bağlı `parent`.
  Metin `src/data/parts/<sistem>.json` içinde aynı `id` ile durur.
- **Tür seçici:** LPG = benzinli + LPG kiti parçaları. Elektrikli: motor bölmesi, yakıt deposu,
  egzoz, şanzıman yok; yerlerinde batarya paketi, elektrik motoru, invertör, redüktör vb.
- **Yönlendirme:** `#/<tür>/<parça-id>` biçiminde paylaşılabilir bağlantı. Girdi kayıt
  defterindeki kimliklerle beyaz listeden doğrulanır.
- **Yedek:** WebGL yoksa ya da bağlam kaybolursa katalog + metinler çalışmaya devam eder,
  görünür bir uyarıyla.

## 7. Performans kuralları

- **İsteğe bağlı çizim:** sahne yalnızca kamera, seçim ya da animasyon değişince çizilir;
  boşta GPU/pil kullanımı sıfır.
- Piksel oranı en fazla 2; düşük güçlü cihazda (ilk karelerde ölçülen kare süresiyle) 1,5'e iner.
- Ortak malzeme ve geometri örnekleri; tekrar eden parçalar (bijon, supap, piston, hücre modülü)
  `InstancedMesh` ya da paylaşılan geometriyle.
- Motor Atölyesi ayrı parça (chunk) olarak tembel yüklenir; kapanınca kaynakları `dispose` edilir.
- Hover seçimi `pointermove` ile değil rAF'a bağlı tek ışın atışıyla; seçim için sınır kutusu
  ön elemesi.
- Hedef bütçe: ilk JS ≤ 250 KB gzip; çizim çağrısı < 600; orta sınıf telefonda 60 fps,
  boşta 0 fps.
- Sınırsız büyüyen dizi/önbellek yok; olay dinleyicileri ve animasyonlar temizlenir.

## 8. Güvenlik kuralları

- Hiçbir üçüncü taraf isteği yok: yazı tipi, betik, görsel hepsi kendi alan adından ya da
  sistem yazı tipi. Analitik ve çerez yok, dolayısıyla onay bandı da yok.
- Sıkı İçerik Güvenliği Politikası (CSP): `default-src 'self'`, satır içi betik yok,
  `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`.
- Barındırma başlık dosyası (`public/_headers`): CSP, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `Permissions-Policy` (kamera/mikrofon/konum kapalı),
  HSTS, `Cross-Origin-Opener-Policy`.
- DOM'a veri yalnızca `textContent` ve öğe oluşturmayla yazılır; `innerHTML` ile dinamik veri
  yazılmaz. URL parçası beyaz listeden doğrulanır.
- Bağımlılık sayısı en az; `npm audit` derleme kontrol listesinde.

## 9. Görsel dil

- Servis el kitabı / teknik resim: kâğıt beyazı zemin, mürekkep rengi ince çizgiler,
  parça numaralı katalog, ince ayraçlar, tam genişlik bantlar. Kart yığını yok.
- 3D: nötr, mat malzemeler (çelik, döküm, alüminyum, kauçuk, plastik, cam, bakır); keskin
  kenarlara ince çizgi (açı eşiğiyle). Seçili parça sinyal turuncusu. Yüksek gerilim
  kabloları gerçekteki gibi turuncu.
- Tipografi: sistem yazı tipi yığını + rakamlar için eşit genişlikli rakam.
- Tüm etiketler sade Türkçe; Türkçe metinde programatik büyük/küçük harf dönüşümü yok.
- Koyu tema: sistem tercihine uyar.

## 10. İçerik

Her parça için: `ad`, `kisa` (1–2 cümle), `gorev` (ne işe yarar), `nasil` (nasıl çalışır),
`belirtiler` (arıza belirtileri listesi), `bakim` (bakım/değişim aralığı, "üreticiye göre
değişir" uyarısıyla), `teknik` (açılır ayrıntı), `variants`. Sayısal değerler tipik aralık
olarak verilir, kesin değer gibi sunulmaz.

### Parça kapsamı (özet; tam liste plana girer)

- **Kaporta ve gövde:** kaporta kabuğu (monokok), kaput, bagaj kapağı, 4 kapı, çamurluklar,
  tamponlar ve darbe kirişleri, ön cam, arka cam, yan camlar, aynalar, farlar, stoplar, tavan,
  A/B/C direkleri, taban, yan marşpiyel.
- **İç mekân:** koltuklar, emniyet kemerleri, hava yastıkları, gösterge paneli, gösterge
  tablosu, direksiyon simidi, pedallar, vites kolu, el freni, orta konsol, klima kanalları.
- **Şasi ve süspansiyon:** ön alt şasi (subframe), McPherson amortisör-yay grubu, salıncaklar,
  rotil, viraj demiri (stabilizatör), arka torsiyon kirişi, arka amortisör ve yaylar, aks taşıyıcı.
- **Direksiyon:** kremayer, rot başları, direksiyon mili, elektrikli direksiyon motoru.
- **Fren:** ön diskler ve kaliperler, arka kampanalar/diskler, ana merkez, servo (vakum ya da
  elektrikli), ABS ünitesi, fren hortumları.
- **Tekerlek:** jant, lastik, bijonlar, teker göbeği ve rulmanı.
- **İçten yanmalı ortak:** motor bloğu, silindir kapağı, külbütör kapağı, karter, pistonlar,
  biyeller, krank mili, eksantrik milleri, supaplar, triger kayışı/zinciri, volan, emme ve
  egzoz manifoldu, gaz kelebeği, hava filtresi, yağ pompası, yağ filtresi, alternatör, marş
  motoru, kayış, motor takozları.
- **Benzinli:** bujiler, ateşleme bobinleri, port/doğrudan enjektörler, yakıt pompası, üç yollu
  katalitik konvertör, lambda (oksijen) sondaları.
- **Dizel:** common rail yüksek basınç pompası, yakıt rampası, dizel enjektörler, kızdırma
  bujileri, turboşarj, ara soğutucu (intercooler), EGR valfi ve soğutucusu, dizel oksidasyon
  katalizörü, partikül filtresi (DPF), SCR katalizörü, AdBlue deposu ve dozaj ünitesi,
  yakıt filtresi (su ayırıcılı).
- **LPG kiti:** toroidal LPG tankı (yedek lastik yuvasında), çoklu valf (multivalf), dolum
  ağzı, bakır/çelik LPG hattı, buharlaştırıcı-regülatör (redüktör), gaz faz filtresi,
  LPG enjektör rampası, MAP sensörü, LPG beyni, yakıt seçim anahtarı.
- **Elektrikli:** yüksek gerilim batarya paketi (modüller, BMS, soğutma plakası), elektrik
  motoru, invertör, tek kademeli redüktör + diferansiyel, araç üstü şarj cihazı (OBC),
  DC-DC dönüştürücü, AC/DC şarj soketi, yüksek gerilim kablo demeti ve servis ayırıcı,
  ısı pompası ve termal yönetim, elektrikli klima kompresörü, 12 V yardımcı akü,
  rejeneratif frenleme açıklaması.
- **Aktarma:** manuel şanzıman, debriyaj, diferansiyel, sol/sağ aks milleri ve homokinetik
  mafsallar.
- **Soğutma:** radyatör, fan, su pompası, termostat, genleşme kabı, hortumlar.
- **Elektrik:** 12 V akü, sigorta kutusu, motor kontrol ünitesi (ECU), kablo demeti, aydınlatma.
- **Yakıt ve egzoz:** yakıt deposu, yakıt hattı, dolum boğazı, egzoz hattı, orta ve arka susturucu.
- **Klima:** kompresör, kondenser, evaporatör, polen filtresi.

## 11. Doğrulama

- Vitest: her modeldeki parçanın metni var ve tersi; zorunlu alanlar dolu; yinelenen kimlik
  yok; her türde beklenen ayırt edici parçalar var (dizelde buji yok, elektriklide egzoz yok
  vb.); yönlendirici geçersiz girdiyi reddediyor.
- Tarayıcıda elle doğrulama: her tür, söküp takma, patlatma, Motor Atölyesi, mobil görünüm,
  WebGL yok yedeği. Ekran görüntüleriyle.
- `vite build` sonrası paket boyutu ölçümü; bütçeyle karşılaştırma.

## 12. İnceleme sonrası kararlar (kurucu kararı olarak işaretli)

- **Kapsam:** dört tür + Motor Atölyesi v1'in parçası (kullanıcı "pazara hazır sürüm" istedi).
  İş içeride sırayla ilerler: çekirdek → benzinli araç → dizel/LPG/elektrikli → atölye →
  içerik ve doğrulama. Her aşamanın sonunda çalışan bir site vardır.
- **Modelleme düzeyi (kurucu kararı):** ortak parametrik yardımcı kitaplık önce yazılır
  (döndürme/lathe, ekstrüzyon, boru/tube, yuvarlatılmış kutu, delikli disk, dişli, yay).
  CSG kitaplığı ve dış modelleme aracı yok. Parça başına birkaç yüz–birkaç bin üçgen;
  sistem başına çizim çağrısı bütçesi ≈ 60. Kutu yığını değil, gerçek silüet: kalıplanmış
  kaporta yüzeyleri, delikli disk, sarmal yay, dişli kremayer.
- **Ayrıntı düzeyi:** DPF, BMS, kablo demeti gibi kutu biçimli parçalar dış formu doğru,
  bağlantıları (hortum, kablo, flanş) görünür biçimde yapılır; iç yapıları metinde ve
  gerektiğinde atölyede anlatılır.
- **İçerik yazımı (kurucu kararı):** metinleri geliştirici (yapay zekâ ajanları) yazar,
  ikinci bir ajan teknik doğruluk için çapraz okur. İnsan uzman incelemesi yok; bu, yayın
  öncesi açık madde olarak kullanıcıya bildirilir. Sayılar "tipik" aralıktır, tek tek kaynak
  gösterilmez; bakım aralıklarında "üreticinin bakım kitapçığı esastır" notu bulunur.
- **Motor Atölyesi:** jenerik sıra 4 silindirli, 16 supaplı DOHC motor; ateşleme sırası
  1-3-4-2; supap bindirmesi yaklaşık ama görünür. Benzinli modda buji kıvılcımı, dizelde
  enjeksiyon + sıkıştırmayla ateşleme ve kızdırma bujisi; LPG benzinli motoru kullanır,
  LPG enjektörleri gösterilir. Elektrikli modda atölye elektrik motorunu açar: stator
  sargıları, rotor, rulmanlar, dönen manyetik alan animasyonu.
- **Etkileşim:**
  - Parçalar düz listedir; bazıları bir "takım" altında toplanır (ör. motor takımı). Takım
    sökülürse içindekiler onunla gider; tek parça kendi başına da sökülebilir.
  - İç bir parça seçilince önündeki kaporta ve iç mekân parçaları otomatik soluklaşır
    (hayalet görünüm). Ayrıca elle "Saydam kaporta" ve katman düğmeleri var.
  - Dokunmatikte tek dokunuş seçer, sürükleme döndürür, iki parmak yakınlaştırır.
    Derindeki parçalar katalogdan da seçilebilir.
- **Barındırma:** sabit değil. `public/_headers` (Netlify/Cloudflare) ve README'de nginx
  örneği verilir. Üretim derlemesinde satır içi stil/betik yok; JS'nin `element.style`
  ataması CSP'ye takılmaz. CSP `style-src 'self'`.

## 13. Arıza Laboratuvarı (kullanıcı isteği, 2026-11-28)

Kullanıcı bir arıza seçer, aracın durumunu belirler ve arızanın araca etkisini zaman içinde izler.
Örnek: "V kayışı koptu" motor çalışırken ve dururken farklı sonuç verir.

### Kombinasyonlar nasıl üretilir: nedensellik modeli

Her kombinasyonu elle yazmak yerine aracın işleyişi küçük bir **neden-sonuç ağı** olarak
modellenir. Düğümler aracın durum değişkenleridir (krank dönüyor mu, devir, yağ basıncı,
soğutma sıvısı dolaşımı, motor sıcaklığı, şarj gerilimi, akü gerilimi, silindir başına
sıkıştırma/ateşleme, emme havası, egzoz karşı basıncı, fren hidrolik basıncı, yüksek gerilim
izolasyonu, batarya sıcaklığı…). Kenarlar mekanik ya da elektriksel bağlardır (krank → V kayışı
→ alternatör/su pompası/klima kompresörü; krank → triger → eksantrik → supaplar…).

- Arıza = bir düğümü bozmak ya da bir kenarı koparmak.
- Benzetim sabit adımlı zamanla ilerler (hızlandırılmış; ekranda "yaklaşık süre" olarak
  gösterilir) ve etki ağ boyunca yayılır.
- Böylece **birden fazla arıza aynı anda** seçilebilir ve sonuç kendiliğinden tutarlı çıkar.
  Aynı anda en fazla 3 arıza (okunabilirlik için).
- Aracın kendi yapılandırması ağı belirler: ör. bu araçta su pompası V kayışından tahrik
  edilir; metinde "bazı motorlarda triger kayışından tahrik edilir, o durumda…" notu yer alır.
- Sayısal değerler kesin değil, tipik ve yaklaşıktır; panelde bu açıkça yazar.

### Kullanıcının ayarladığı koşullar

- Güç aktarma türü (benzinli / dizel / LPG / elektrikli): arıza listesi türe göre süzülür.
- Araç durumu: kapalı · kontak açık · rölanti · şehir içi seyir · otoyol / yük altında.
- Arıza(lar) ve isteğe bağlı başlama anı.

### Ne gösterilir

- **3D sahne:** arızalı parça kırmızı; etkilenen parçalar turuncu ve sırayla yanar. Durumu
  değişen parçalar canlandırılır (kayış düşer, kasnak/fan durur, krank kilitlenir, egzozdan
  renkli duman: mavi = yağ yakma, beyaz = soğutma sıvısı/su buharı, siyah = zengin karışım).
- **Gösterge paneli:** devir saati, hız, hararet, yakıt/şarj seviyesi ve gerçek simgeleriyle
  uyarı lambaları (şarj, yağ basıncı, motor arıza lambası yanık/yanıp sönen, hararet,
  fren, ABS, kızdırma, DPF, yüksek gerilim sistemi). Göstergeler gerçek ayrıntıyla çizilir.
- **Olay akışı:** zaman damgalı neden-sonuç zinciri ("0:00 V kayışı koptu → 0:01 alternatör
  durdu, şarj lambası yandı → ~4 dk hararet yükseliyor…").
- **Sürücü ne yapmalı:** güvenli davranış (dur/devam etme/motoru yeniden çalıştırma).
- **Sonuç ve onarım:** hangi parçalar hasar görür, onarım kapsamı (fiyat yok).

### İlk sürüm arıza kataloğu (≈40)

- **Ortak içten yanmalı:** V kayışı kopması; triger kayışı kopması (supap-piston çarpışan
  motor); motora su girmesi (su çekiş / hidrolik kilit); ateşleme/yanma hatası (tek silindir);
  yağ eksikliği / yağ pompası arızası; termostat kapalı kalması; termostat açık kalması;
  su pompası kaçağı; radyatör fanı arızası; silindir kapak contası yanması; hava filtresi
  tıkanması; gaz kelebeği kirlenmesi; motor takozu kopması; marş motoru arızası;
  alternatör arızası; akü bitmesi; kaçak akım; yanlış yakıt (benzinliye dizel / dizele benzin).
- **Benzinli:** buji/bobin arızası; enjektör tıkanması; lambda sondası arızası;
  katalitik konvertör tıkanması.
- **Dizel:** kızdırma bujisi arızası; enjektör kaçağı; turbo arızası (yağ kaçıran turbo ve
  motorun kendi yağıyla kontrolsüz devirlenmesi); DPF tıkanması; EGR valfi takılı kalması;
  AdBlue bitmesi; yakıt filtresinde su.
- **LPG:** redüktör donması (soğutma sıvısı dolaşımı yetersiz); multivalf arızası /
  tank dolum sınırı; LPG enjektörü kirlenmesi; gaz kaçağı (güvenlik davranışı vurgulu).
- **Elektrikli:** 12 V akünün bitmesi (yüksek gerilim sistemi devreye giremez);
  batarya hücresi aşırı ısınması (termal kaçak riski, güvenlik davranışı vurgulu);
  yüksek gerilim izolasyon hatası; invertör arızası; batarya soğutma pompası arızası;
  şarj soketi/kablo hatası.
- **Şasi ve fren:** fren hidroliği kaçağı; fren balatası bitmesi; ABS sensörü arızası;
  rot başı boşluğu; amortisör yağ kaçırması; lastik patlaması; teker rulmanı arızası.

### Doğrulama

- Her arıza × her geçerli araç durumu × her geçerli tür için benzetim çalıştırılır;
  hiçbir kombinasyon tanımsız durumda kalmaz ve sonsuz döngüye girmez (Vitest).
- Anahtar senaryolar için beklenen olay sırası testle sabitlenir (ör. triger kopması +
  rölanti → motor durur, supap hasarı; triger kopması + kapalı → marşta motor çalışmaz,
  hasar yok).

## 14. Kurucuya bırakılanlar

- Her parçanın tam geometrisi ve ölçüleri (gerçek C segmenti oranlarına sadık kalarak).
- Kamera açıları, animasyon süreleri, renk tonlarının kesin değerleri.
- Arama algoritması (Türkçe duyarlı basit eşleşme yeterli).
