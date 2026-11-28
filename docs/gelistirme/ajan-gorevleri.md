# Alt ajan görevleri (geliştirme kaydı)

Ortak kurallar: önce `docs/modelleme-rehberi.md` ve oradaki dosyaları okuyun. Yalnızca kendi
dosyalarınızı düzenleyin; ortak çekirdek dosyalara (shapes.js, materials.js, dims.js, context.js,
index.js, wheels.js, ui/, app.js) dokunmayın. npm install, commit, geliştirme sunucusu yok.
Paralel çalışan diğer modüllerden gelen sözleşme testi hataları yok sayılabilir.
İşi yapın, testinizi koşun, kısa rapor verin; uzun kendi kendine inceleme döngüsü yok —
kontrolü baş geliştirici yapar. Rapor İngilizce ve kısa: parça listesi (id/info/variants/group),
mesh sayısı, eklenen yerel sabitler, test çıktısının özeti, yapılamayanlar.

## A — Kaporta ve iç mekân

Dosyalar: `src/models/body.js`, `src/models/interior.js`, `src/data/parts/body.json` (system govde),
`src/data/parts/interior.json` (system ic), `tests/models/body.test.js`.

Sitenin en görünür kısmı: araç ilk bakışta gerçekçi, iyi orantılı modern bir C segmenti 4 kapılı
sedan olarak okunmalı (marka yok), oyuncak ya da kutu yığını değil. dims.js ölçüleri: uzunluk 4.55,
genişlik 1.78, yükseklik 1.46, aks ±1.32, teker yarıçapı 0.316, çamurluk kemeri ~0.37, bel çizgisi
0.98, kaput arka kenarı 0.92, ön cam tabanı x 0.98 → tavan önü x 0.05, arka cam x −0.85 → −1.55,
bagaj üstü 1.02, taban alt yüzü y 0.26, orta tünel z ±0.12 / 0.36'ya kadar, yangın duvarı x 0.95.

Teknik öneri: dış gövdeyi X boyunca kesitlerden (S.loft) ya da analitik bir fonksiyondan (S.patch)
düzgün bir yüzey olarak tanımlayın: burun/kuyrukta plan daralması, bel çizgisinin üstünde içe
eğim, yuvarlak tavan, çamurluk kemer boşlukları. Paneller aynı yüzeyin yamaları olsun (u/v
aralıkları) ki kaput, kapılar, çamurluklar, tavan, bagaj ~4 mm boşlukla hizalansın. Panellerin
kalınlığı ya da iç yüzü olsun (iç yüz için M.boyaIc). Camlar aynı yüzeyden, M.cam. Gövde iskeleti
("iskelet") dış paneller sökülünce görünen gerçek bir yapı olmalı: tünelli ve arka yükseltili
taban, marşpiyeller, A/B/C direkleri, tavan rayları ve bağlantıları, ön şasi kolları, amortisör
kuleleri, yangın duvarı, arka şasi kolları, traversler — boru/profil, M.celik/M.celikKoyu.

govde (V.ALL): govde-iskeleti, tavan, kaput, bagaj-kapagi, on-kapi-sol/sag (info on-kapi),
arka-kapi-sol/sag (info arka-kapi), on-camurluk-sol/sag (info on-camurluk), arka-camurluk-sol/sag
(info arka-camurluk), on-tampon, arka-tampon, on-darbe-kirisi, arka-darbe-kirisi (darbe emici
kutularla), radyator-izgarasi, on-cam, arka-cam, yan-cam-* (info yan-cam), yan-ayna-sol/sag (info
yan-ayna), far-sol/sag (info far), stop-sol/sag (info stop-lambasi), yakit-kapagi (dims.dolumKapagi;
EV'de şarj kapağı olduğu metinde belirtilsin).
ic: on-koltuk-sol/sag (info on-koltuk), arka-koltuk, emniyet-kemeri-* (info emniyet-kemeri),
hava-yastigi-* (info hava-yastigi: direksiyon göbeği dims.direksiyonMerkez, yolcu ön panel, yan
perde), gosterge-paneli, gosterge-tablosu, orta-konsol, gaz-pedali (ALL), fren-pedali (ALL),
debriyaj-pedali (V.ICE), vites-kolu (V.ICE), vites-secici (['ev']), el-freni (ALL).
Direksiyon simidini modellemeyin (başka ajan). Motor bölmesi (x≈1.1–1.9), çamurluk içleri ve
taban altı (egzoz, depo, EV bataryası y 0.12–0.25) boş kalsın.
Bütçe ≤ 80 mesh. detach: kapılar ±Z dışa, kaput ve tavan yukarı, tamponlar ileri/geri, camlar dışa.
explode: gövde panelleri güçlü (0.5–0.9 m), iç mekân hafif yukarı (0.2–0.5).
Metin: güvenlik parçaları (darbe kirişi, ezilme bölgeleri, hava yastığı, gergili/kuvvet sınırlayıcılı
kemer) doğru ve sade anlatılsın.
Test: yalnızca ['body','interior'] kurulur; tüm kimlikler var; debriyaj-pedali ve vites-kolu
'ev'de yok; vites-secici yalnızca 'ev'de; mesh ≤ 80.

## B — Şasi, direksiyon, fren

Dosyalar: `src/models/chassis.js`, `steering.js`, `brakes.js`, `src/data/parts/chassis.json` (sasi),
`steering.json` (direksiyon), `brakes.json` (fren), `tests/models/chassis.test.js`.
Tekerlekler wheels.js'te: merkezler (±1.32, 0.316, ±iz/2); göbek flanşı teker merkez düzleminin
~0.06 m içinde. Parçalar bunlara fiziksel olarak bağlanmalı.

sasi (V.ALL): on-alt-sasi (y≈0.22–0.30, x 1.0–1.75), on-amortisor-sol/sag (info on-amortisor:
McPherson; amortisör + S.coilSpring yay + yay tablaları + üst takoz dims.onGozlerUst, z ±0.58,
hafif içe eğik), on-salincak-sol/sag (info on-salincak, burçlu L salıncak), rotil-sol/sag (info rotil),
aks-tasiyici-sol/sag (info aks-tasiyici), viraj-demiri (+ bağlantı çubukları), arka-torsiyon-kirisi
(pivot x≈dims.arkaKirisPivotX), arka-amortisor-sol/sag (info arka-amortisor), arka-yay-sol/sag
(info arka-yay).
direksiyon (V.ALL): direksiyon-simidi (3 kollu, dims.direksiyonMerkez, sürücüye dönük ~22° eğik,
göbekte hava yastığı için boşluk), direksiyon-mili (kolon + kardanlı ara mil, yangın duvarından
kremayer pinyonuna), eps-motoru, kremayer (x=dims.kremayerX, y=dims.kremayerY, z ±0.38, körüklü),
rot-mili-sol/sag (info rot).
fren: on-fren-diski-sol/sag (info on-fren-diski, havalandırmalı ~280 mm, ALL), on-kaliper-sol/sag
(info on-kaliper, yüzer tek pistonlu), fren-balatasi-* (info fren-balatasi), arka-kampana-sol/sag
(info arka-kampana, ~228 mm), arka-fren-pabucu-* (info arka-fren-pabucu), fren-ana-merkezi (+ hazne,
dims.frenMerkezi, ALL), fren-servosu (V.ICE, vakumlu), elektrikli-fren-servosu (['ev'],
geri kazanımlı frenle harmanlama metinde), abs-unitesi (~x 1.2, y 0.7, z −0.5; dims.genlesmeKabi'den
kaçının), fren-hatlari (ABS'den dört köşeye, S.tube), abs-sensoru-* (info abs-sensoru),
el-freni-teli.
Bütçe ≤ 70 mesh. Metin: McPherson, torsiyon kirişi, önde havalandırmalı disk arkada kampana,
hidrolik (Pascal), ABS/ESP, EV'de geri kazanım. Hidrolik 2 yılda bir vb. aralıklar.
Test: ['wheels','chassis','steering','brakes'] kurulur; kimlikler var; fren-servosu 'ev'de yok;
elektrikli-fren-servosu yalnızca 'ev'de; bu üç modülde mesh ≤ 70; her ön disk merkezi tekerlek
merkezine x/y'de 0.12 m içinde ve z'de içeride.

## C1 — Motor (dış), benzin yakıt/ateşleme, şanzıman

Dosyalar: `src/models/ice.js` (KISMEN YAZILDI — devam edin), `petrol.js`, `drivetrain.js`,
`src/data/parts/ice.json`, `petrol.json`, `drivetrain.json`, `tests/models/ice.test.js`.
dims bağlantıları: krank ekseni Z boyunca x=1.48 y=0.42; silindirler dims.silindirZ (1. silindir
z=−0.24; triger/kayış tarafı z=−0.36 sağ); blok üstü 0.66, kapak üstü ≈0.84; emme +X yönüne,
egzoz manifoldu yangın duvarına bakar, çıkış dims.egzozManifoldCikisi; kasnaklar dims'teki
krank/alternatör/klima/su pompası/gerdirici kasnakları (z=−0.36 düzlemi); şanzıman solda
dims.sanzimanMerkez; volan düzlemi z=dims.volanZ; diferansiyel çıkışı dims.diferansiyel.

ice.js — system motor, V.ICE (aksi belirtilmedikçe): motor-blogu, silindir-kapagi, kulbutor-kapagi,
karter, triger-kapagi, triger-kayisi, v-kayisi (alternatör, su pompası, klima kompresörü),
krank-kasnagi, emme-manifoldu, gaz-kelebegi (V.PETROL), hava-filtresi-kutusu, egzoz-manifoldu,
yag-filtresi, yag-cubugu, motor-takozu-* (info motor-takozu, 3 adet), volan, alternator (metin
"system": "elektrik"), mars-motoru (metin "system": "elektrik"). Tüm motor parçaları group
'motor-takimi' (detach yukarı ~0.9 m tutarlı).
petrol.js — system yakit: buji-1..4 (info buji, V.PETROL), atesleme-bobini-1..4 (info, V.PETROL),
benzin-enjektoru-1..4 (info, V.PETROL), yakit-rampasi (V.PETROL), yakit-deposu (V.ICE, ~50 L,
dims.yakitDeposu), yakit-pompasi (V.ICE), yakit-hatti (V.ICE), dolum-boynu (V.ICE),
benzin-filtresi (V.PETROL), kanister (V.PETROL).
drivetrain.js — system aktarma: sanziman (6 ileri manuel, V.ICE), debriyaj (V.ICE),
diferansiyel (V.ICE), aks-mili-sol/sag (info aks-mili, V.ALL; dims.diferansiyel'den göbeklere
x=1.32, y=0.316, z=±0.71; iki uçta homokinetik mafsal körükleri), vites-halatlari (V.ICE).
Şanzıman parçaları group 'sanziman-takimi'.
Bütçe ≤ 90 mesh. Metin: dört zaman kısaca, çarpışan motorda triger kopması supap eğer, V kayışı
kopması sonuçları, debriyaj, vites oranları, diferansiyel neden gerekli, homokinetik mafsal.
Test: ['ice','petrol','drivetrain']; buji/atesleme-bobini/gaz-kelebegi/benzin-enjektoru benzin ve
lpg'de var, dizel ve ev'de yok; motor-blogu ev'de yok; aks-mili 4 türde; mesh ≤ 90; kasnak
merkezleri dims'e 1 cm içinde.

## C2 — Soğutma, elektrik, egzoz, klima

Dosyalar: `src/models/cooling.js` (KISMEN YAZILDI — devam edin), `electrical.js`, `exhaust.js`,
`climate.js`, `src/data/parts/cooling.json`, `electrical.json`, `exhaust.json`, `climate.json`,
`tests/models/yardimci-sistemler.test.js`.
cooling.js — sogutma: radyator (V.ALL, dims.radyator, 0.64×0.42), radyator-fani (V.ALL),
su-pompasi (V.ICE, dims.suPompasiKasnagi), termostat (V.ICE), genlesme-kabi (V.ALL, M.sivi seviye),
radyator-hortumlari (V.ICE).
electrical.js — elektrik: aku (12 V, V.ALL, dims.akuYeri), sigorta-kutusu (V.ALL),
motor-kontrol-unitesi (V.ICE), kablo-demeti (V.ALL), korna (V.ALL).
exhaust.js — egzoz: katalitik-konvertor (V.PETROL, manifold çıkışının hemen arkasında; konumu yerel
sabit — dizelde DOC/DPF aynı yeri kullanır), lambda-sondasi-on/arka (info lambda-sondasi, V.ICE),
egzoz-hatti (V.ICE; manifolddan tünele dims.egzozTunelY, esnek bağlantı, kauçuk askılar;
x 0.3–0.7 arasında dizel SCR için düz bölüm), orta-susturucu (V.ICE, dims.ortaSusturucu),
arka-susturucu (V.ICE, dims.arkaSusturucu, egzoz ucu dims.egzozUcu), isi-kalkani (V.ICE).
Egzoz parçaları group 'egzoz-hatti-takimi'.
climate.js — klima: klima-kompresoru (V.ICE, dims.klimaKasnagi), kondenser (V.ALL, radyatörün
önünde), hvac-kutusu (V.ALL, ön panel altında x 0.6–0.9), polen-filtresi (V.ALL), klima-borulari
(V.ALL).
Bütçe ≤ 60 mesh. Metin: termostat açık/kapalı kalma, antifriz karışımı, aşırı ısınma, 12 V akü
(EV'de de), CAN hattı kısaca, katalizör kimyası (CO, HC, NOx), lambda kapalı döngü, susturucu,
soğutucu akışkan çevrimi (R1234yf), polen filtresi.
Test: ['cooling','electrical','exhaust','climate']; su-pompasi/termostat/egzoz-hatti/
klima-kompresoru ev'de yok; katalitik-konvertor yalnızca benzin ve lpg; radyator/aku/kondenser
dört türde; mesh ≤ 60; egzoz ucu dims.egzozUcu'ya 3 cm içinde.

## D — Dizel ve LPG

Dosyalar: `src/models/diesel.js`, `src/models/lpg.js` (İKİSİ DE YAZILDI — gözden geçirip
düzeltin), `src/data/parts/diesel.json` (system dizel; arıtma kayıtları "system": "egzoz"),
`src/data/parts/lpg.json` (system lpg), `tests/models/diesel-lpg.test.js`.
Dizel parçaları yalnızca ['dizel'], LPG parçaları yalnızca ['lpg'].
dizel: yuksek-basinc-pompasi, common-rail, dizel-enjektoru-1..4, kizdirma-bujisi-1..4, turbosarj,
intercooler, egr-valfi, egr-sogutucusu, vakum-pompasi, dizel-yakit-filtresi; egzoz:
dizel-oksidasyon-katalizoru, dpf, scr-katalizoru, adblue-deposu, adblue-dozaj-unitesi,
nox-sensoru-on/arka (info nox-sensoru).
lpg: lpg-tanki, multivalf, lpg-dolum-agzi, lpg-hatti, reduktor, gaz-faz-filtresi,
lpg-enjektor-rampasi, map-sensoru, lpg-beyni, yakit-secim-anahtari.
Metin: sıkıştırmayla ateşleme, kızdırma bujisi, common rail basınçları (tipik 1 600–2 500 bar),
turbo + intercooler, EGR (NOx), DOC/DPF rejenerasyonu, SCR + AdBlue (%32,5 üre; bitince geri
sayım sonrası çalıştırma engeli), NOx sensörü; LPG: tankta sıvı (~5–10 bar), %80 doldurma sınırı,
redüktörün motor suyuyla ısıtılması, sıralı gaz enjeksiyonu, benzinle ilk çalışma, güvenlik
(multivalf aşırı akış valfi, koku katkısı), tank muayenesi "yasal düzenlemeye göre".
Test: ['diesel','lpg']; kimlikler var; tür kısıtları; mesh ≤ 55; turbosarj merkezi
dims.egzozManifoldCikisi'ne 0.15 m içinde.

## E — Elektrikli tahrik

Dosyalar: `src/models/ev.js` (YAZILDI — tüp üçgen sayısını azaltın, gözden geçirin),
`src/data/parts/ev.json`, `tests/models/ev.test.js`. Tüm parçalar ['ev'].
ev: batarya-paketi, batarya-kapagi, batarya-modulleri, bms, batarya-sogutma-plakasi,
servis-ayirici, elektrik-motoru, invertor, reduktor (metin "system": "aktarma"),
arac-kontrol-unitesi (metin "system": "elektrik"), arac-ustu-sarj-cihazi, dc-dc-donusturucu,
sarj-soketi, yuksek-gerilim-kablolari, elektrikli-klima-kompresoru (metin "system": "klima"),
isi-pompasi (klima), batarya-sogutucusu (sogutma), elektrikli-su-pompasi (sogutma),
sogutma-hatlari-ev (sogutma).
Metin: paket gerilimi (tipik 350–400 V; bazıları 800 V), kWh ve kW farkı, NMC/LFP kısaca, BMS hücre
dengeleme, termal kaçak ve soğutma, PMSM (dönen alan; invertör DA↔AA, geri kazanım), tek
kademeli redüktör, AA/DA şarj (OBC yalnızca AA), DC-DC alternatörün yerini alır, 12 V akü neden
gerekli (sistemi uyandırır, kontaktörleri kapatır), ısı pompası vs PTC, yüksek gerilim güvenliği.
Test: ['ev']; kimlikler var; hepsi yalnızca 'ev'; mesh ≤ 45; paket dims.bataryaPaketi sınırında
±1 cm ve üstü y=0.26'nın altında; motor merkezi dims.elektrikMotoru'na 3 cm içinde.

## F — Arıza benzetimi çekirdeği

Dosyalar: `src/faults/state.js`, `src/faults/catalog.js` (İKİSİ DE YAZILDI — devam edin),
`src/faults/sim.js`, `tests/sim.scenarios.test.js`, `tests/sim.exhaustive.test.js`.
Saf JS; DOM ve three yok. Tasarım §13 ve plan Task 12 tam arayüzü verir. sim.js şunları dışa
aktarmalı (arayüz bunları kullanıyor): `createSim, runScenario, CONDITIONS, CONDITION_LABELS,
faultsFor, FAULTS`. `createSim({variant, condition, faults:[{id, at}]}) → { state, step(dt) →
Event[], done }`; Event = { t, kind: 'lamba'|'gosterge'|'hasar'|'durma'|'calismaz'|'bilgi'|'tehlike',
id, text, parts }. state ayrıca `surucuUyarisi` (güncel sürücü tavsiyesi), `duman`, `titresim`,
`guc`, `lambalar` (Set), EV için `hvHazir`, `bataryaSicakligi`, `soc` içerir.
'kapali' koşulunda t≈5 s'de çalıştırma denemesi yapılır.
Sabitlenecek senaryolar ve kapsamlı test (her arıza × koşul × tür + 300 tohumlu rastgele üçlü:
sonlanır, NaN yok, olaylar zamana göre sıralı, belirlenimci, türe uymayan arıza açık hatayla
reddedilir) plan Task 12'deki gibi.

## G — Motor Atölyesi modelleri

Dosyalar: `src/workshop/cycle.js` + `tests/cycle.test.js` (YAZILDI — testi geçtiğini doğrulayın),
`src/workshop/engine-model.js`, `src/workshop/motor-model.js`, `src/data/workshop.json`,
`tests/workshop.test.js`. `src/workshop/workshop.js`'e dokunmayın (arayüz, baş geliştiricinin).
API (aynen): `buildEngine({ variant }) → { root, registry, setCrank(thetaDeg), parts }`,
`buildMotor() → { root, registry, setAngle(rad), parts }`; cycle.js: `FIRING_ORDER, STROKE_LABELS,
strokeOf, pistonHeight, valveLift, CRANK_OFFSETS`. workshop.json: `{ "parts": { "<info>": { ad,
kisa, gorev, nasil, belirtiler[], bakim, teknik, system } } }`.
Motor kendi çerçevesinde orijinde: krank ekseni X boyunca, silindirler dik, 1. silindir −X'te
(triger tarafı). Çap ~79 mm, strok ~80 mm, biyel ~140 mm, silindir aralığı 88 mm.
createRegistry() + createContext(registry, root) kullanın. Parçalar: motor-blogu (kesitli/açık
görünüme uygun), silindir-kapagi, kulbutor-kapagi, karter, krank-mili (muylular, 0/180/180/0 kol
muyluları, karşı ağırlıklar), biyel-1..4 (info biyel), piston-1..4 (info piston, segman yuvaları),
emme-eksantrigi, egzoz-eksantrigi (8 kam, valveLift ile fazlı), emme-supabi-1..8 / egzoz-supabi-1..8
(info emme-supabi / egzoz-supabi, S.coilSpring yaylı), triger-kayisi (+ kasnaklar, gergi),
volan, yag-pompasi, buji-1..4 + atesleme-bobini (benzin/lpg), kizdirma-bujisi-1..4 +
dizel-enjektoru-1..4 (dizel), benzin-enjektoru (benzin/lpg), emme-manifoldu, egzoz-manifoldu.
setCrank tüm hareketli parçaları cycle.js ile tutarlı hareket ettirir (eksantrikler yarı hızda);
etkin olduğunda görünen küçük kıvılcım/alev mesh'leri. Her parçaya group (kapak-takimi,
krank-takimi, supap-takimi…).
motor-model.js: PMSM — gövde (soğutma ceketi), oluklu stator, üç renkli üç faz sargısı, gömülü
mıknatıslı rotor (K/G renkleri), mil, 2 rulman, resolver, kapaklar; setAngle rotoru döndürür ve
rotordan ~90° elektriksel önde dönen alan oku.
Metin: çap/strok/sıkıştırma oranı (benzin ~10–12:1, dizel ~15–18:1), 1-3-4-2 neden, supap
bindirmesi, DOHC/SOHC, çarpışan motor, segmanlar, biyel ve krank, PMSM.
Test: benzin ve dizel için buildEngine ile buildMotor WebGL'siz kurulur; her info'nun metni var ve
tersi; dizelde kizdirma-bujisi var buji yok; setCrank(0) piston-1 en yüksekte, piston-2 en alçakta;
motor başına mesh ≤ 140.
