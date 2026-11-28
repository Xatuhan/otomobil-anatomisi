# Otomobil Anatomisi — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dört güç aktarma türlü (benzinli/dizel/LPG/elektrikli), parçaları tıklanıp sökülebilen, Motor Atölyesi ve Arıza Laboratuvarı olan, öğretme amaçlı 3D otomobil sitesi.

**Architecture:** Vite + sade ES modülleri; tek çalışma zamanı bağımlılığı `three`. Parçalar kodla modellenir ve bir kayıt defterine eklenir; metinler aynı kimlikle JSON'da durur. Arıza Laboratuvarı saf JS bir neden-sonuç benzetimidir (DOM/Three'den bağımsız, test edilebilir). Atölye ve laboratuvar dinamik `import()` ile tembel yüklenir.

**Tech Stack:** Node 22, Vite 6, three (son kararlı), Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-otomobil-anatomisi-tasarim.md`

## Global Constraints

- Çalışma zamanı bağımlılığı yalnızca `three`; geliştirme: `vite`, `vitest`. Başka paket eklenmez.
- Hiçbir üçüncü taraf ağ isteği yok (yazı tipi, CDN, analitik dahil).
- CSP: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'`.
- DOM'a dinamik veri yalnızca `textContent` / `createElement`; `innerHTML` yalnızca sabit, kod içi SVG şablonları için.
- Türkçe metinde `toUpperCase/toLowerCase` ve CSS `text-transform` yok; arama normalizasyonu `toLocaleLowerCase('tr-TR')`.
- Birim metre, Y yukarı, araç ileri yönü +X, sol taraf (sürücü) +Z, zemin y=0, aks ortası x=0.
- Boyutlar (`src/models/dims.js`): uzunluk 4.55, genişlik 1.78, yükseklik 1.46, aks mesafesi 2.64, ön iz 1.54, arka iz 1.52, teker yarıçapı 0.316 (205/55 R16), ön aks x=+1.32, arka aks x=−1.32, ön çıkıntı 0.92, arka çıkıntı 0.99.
- Tür kimlikleri: `benzin`, `dizel`, `lpg`, `ev`. LPG = benzinli parçalar + LPG kiti.
- Sahne isteğe bağlı çizilir; boşta rAF döngüsü durur. Piksel oranı ≤ 2.
- Bütçe: ilk JS ≤ 250 KB gzip; araç sahnesi çizim çağrısı < 600.
- Sayısal teknik değerler "tipik/yaklaşık" diye sunulur; bakım metinlerinde "üreticinin bakım kitapçığı esastır".
- Görsel dil: servis el kitabı; kart yığını, yuvarlak pastel kutu, gölgeli panel yok.

## Review Focus

1. **Geçersiz ya da eski bağlantı** (`#/ev/buji`, `#/xyz/abc`, bozuk kodlama): çökmeden geçerli türe düşer, parça o türde yoksa seçim yapılmaz. → Task 2 `router.test.js`.
2. **Seçili/sökülmüş parça varken tür değişimi**: o türde olmayan parçanın seçimi kalkar, söküm durumu temizlenir, çalışan benzetim sıfırlanır. → Task 4 `assembly.test.js` ("setVariant clears detached parts not in variant").
3. **WebGL yok ya da bağlam kaybı**: katalog ve metin paneli çalışır, görünür uyarı çıkar. → Task 5 `app-fallback` tarayıcı kontrolü + `viewer` fabrika hatasının yakalandığı birim testi.
4. **Sök/Tak'a animasyon sürerken art arda tıklama**: son durum tutarlı (hedef konum son tıklamaya göre). → Task 4 `assembly.test.js` ("double toggle returns to home").
5. **Çelişkili arıza birleşimleri** (hidrolik kilit + triger kopması + akü bitmesi): benzetim belirlenimci, sonlu, `NaN` üretmez. → Task 12 `sim.exhaustive.test.js`.

---

### Task 1: İskele, araç zinciri, güvenlik başlıkları

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `public/_headers`, `public/favicon.svg`, `src/main.js`, `src/styles/main.css`, `.gitignore`, `tests/smoke.test.js`

- [ ] `git init`; `npm i three` ve `npm i -D vite vitest`. Betikler: `dev`, `build`, `preview`, `test` (`vitest run`).
- [ ] `index.html`: `lang="tr"`, CSP `<meta http-equiv>` (Global Constraints'teki değer), açıklama/OG meta, satır içi betik/stil yok.
- [ ] `public/_headers`: CSP + `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `Cross-Origin-Opener-Policy: same-origin`.
- [ ] `vite.config.js`: `build.target: 'es2022'`, `build.modulePreload.polyfill: false` (satır içi betik üretmesin).
- [ ] Test `smoke.test.js`: `three` içe aktarılır, `REVISION` tanımlı.
- [ ] Doğrulama: `npm test` PASS; `npm run build` → `dist/index.html` içinde `<script>` etiketinde satır içi kod yok (`grep -c "<script>" dist/index.html` = 0).

### Task 2: Saf çekirdek — türler, kayıt defteri, yönlendirici, arama

**Files:**
- Create: `src/core/variants.js`, `src/core/registry.js`, `src/core/router.js`, `src/core/search.js`, `src/data/systems.js`
- Test: `tests/registry.test.js`, `tests/router.test.js`, `tests/search.test.js`

**Interfaces — Produces:**
- `VARIANTS = ['benzin','dizel','lpg','ev']`, `VARIANT_LABELS`, `ICE = ['benzin','dizel','lpg']`, `PETROL = ['benzin','lpg']`, `isVariant(v): boolean`
- `SYSTEMS: Array<{id, ad}>` sırasıyla: `govde` Kaporta ve Gövde, `ic` İç Mekân, `sasi` Şasi ve Süspansiyon, `direksiyon` Direksiyon, `fren` Fren, `tekerlek` Tekerlek, `motor` Motor, `yakit` Yakıt ve Ateşleme, `dizel` Dizel Sistemleri, `lpg` LPG Kiti, `ev` Elektrikli Tahrik, `aktarma` Şanzıman ve Aktarma, `sogutma` Soğutma, `elektrik` Elektrik, `egzoz` Egzoz ve Emisyon, `klima` Klima
- `createRegistry() → { add(def), get(id), all(), forVariant(v), ids() }`. `PartDef = { id, system, variants, object, detach:[x,y,z], explode:[x,y,z], group? }`. `add` id'yi `object` altındaki her mesh'in `userData.partId`'sine yazar; ev konumunu (`home`) kopyalar.
- `parseHash(hash, isKnownPart) → { variant, partId|null, mode: 'arac'|'atolye'|'ariza' }`; `formatHash({variant, partId, mode}) → string`. Biçim `#/<mod>/<tür>/<parça?>`.
- `normalizeTr(s)`, `searchParts(query, entries) → entries` (ad + kısa üzerinde, aksansız eşleşme: "kizdirma" → "Kızdırma").

- [ ] Testler: `add` yinelenen id, bilinmeyen sistem, geçersiz tür ve kebab-case olmayan id'de hata fırlatır; `forVariant('ev')` yalnızca `ev` içerenleri döndürür.
- [ ] `parseHash('#/arac/ev/buji', id => id==='buji')` → `{variant:'ev', partId:'buji', mode:'arac'}` (türde var mı denetimi uygulama katmanında); `parseHash('#/<script>/x')` → varsayılan `{mode:'arac', variant:'benzin', partId:null}`; `%E0` gibi bozuk kodlama atmaz.
- [ ] `searchParts('kizdirma', [{ad:'Kızdırma bujisi'}])` 1 sonuç; `searchParts('İ', …)` 'ı/i' eşleşmesi tr kurallı.
- [ ] Uygula, `npm test` PASS.

### Task 3: Şekil kitaplığı, malzemeler, boyutlar

**Files:**
- Create: `src/core/shapes.js`, `src/core/materials.js`, `src/models/dims.js`
- Test: `tests/shapes.test.js`

**Interfaces — Produces (`shapes.js`, hepsi `BufferGeometry` döndürür):**
`lathe(profile:[[r,y]...], segments=32)`, `extrudeProfile(points2D, depth, {bevel=0.004})`, `roundedBox(w,h,d,r=0.01)`, `tube(points3D, radius, {segments=48, radial=8, closed=false})`, `disc({outer, inner, thickness, holes?:{count, r, radius}, vents?:boolean})`, `gear({teeth, module, width, bore})`, `coilSpring({radius, wire, turns, length})`, `ribbedCylinder({r, h, ribs})`, `merge(geoms[])`.
`materials.js`: `M = { boya, celik, dokum, aluminyum, kaucuk, plastik, plastikKoyu, cam, krom, bakir, yuksekGerilim (turuncu RAL 2003), kumas, deri, vurgu (seçim turuncusu), ariza (kırmızı), etkilenen (amber) }` — `MeshStandardMaterial`, paylaşılan; `ghostOf(material)` önbellekli saydam kopya (önbellek boyutu = taban malzeme sayısı).
- [ ] Test: her yardımcı boş olmayan `position` özniteliği üretir; `coilSpring({radius:.06,wire:.012,turns:6,length:.3})` sınır kutusu yüksekliği 0.3±0.03; `gear({teeth:20,…})` tepe yarıçapı = module·(teeth+2)/2 ±%2; `ghostOf(M.celik) === ghostOf(M.celik)`.
- [ ] Uygula, PASS.

### Task 4: Görüntüleyici, seçim, montaj durumu

**Files:**
- Create: `src/core/viewer.js`, `src/core/picking.js`, `src/core/assembly.js`
- Test: `tests/assembly.test.js`

**Interfaces — Produces:**
- `createViewer(canvas) → { scene, camera, controls, requestRender(), setAnimating(fn|null), frameObject(obj), setView('izometrik'|'on'|'yan'|'ust'), info(), dispose() }` — WebGL yoksa `Error('webgl')` fırlatır. Isık: hemisfer + 2 yönlü, gölge yok. Kenar çizgisi: `EdgesGeometry(geo, 30°)` mesh başına `LineSegments` (aç/kapa).
- `createPicker(viewer, registry) → { onPick(cb), onHover(cb) }` — `pointerdown/up` arası < 5 px hareket = tıklama; hover rAF başına tek ışın.
- `createAssembly(registry) → { setVariant(v), setExplode(t), toggle(id) → boolean, toggleGroup(group), isDetached(id), resetAll(), setGhost(Set<id>), setTint(Map<id,'vurgu'|'ariza'|'etkilenen'>), update(dt) → boolean }`. Konum = home + explode·t + (sökülü ? detach : 0); her karede hedefe üstel yaklaşma (`1 - exp(-dt*10)`), 1 mm altında oturur. `update` hâlâ hareket varsa `true`.
- [ ] Testler (Three nesneleriyle, WebGL'siz): "double toggle returns to home" (iki `toggle` + 2 s `update` → konum home ±1e-3); "setVariant clears detached parts not in variant" (benzinde `buji` sökülü → `setVariant('ev')` → `isDetached('buji')===false`, `visible===false`); `setExplode(1)` sonrası konum = home+explode.
- [ ] Uygula, PASS.

### Task 5: Arayüz kabuğu

**Files:**
- Create: `src/ui/layout.js`, `src/ui/catalog.js`, `src/ui/panel.js`, `src/ui/toolbar.js`, `src/ui/dom.js`, `src/app.js`; Modify: `src/main.js`, `src/styles/main.css`, `index.html`

**Interfaces:** `dom.js`: `el(tag, attrs, ...children)` (metin çocukları `textContent`). `app.js`: `startApp({root})` — kayıt defteri, görüntüleyici (hata → yedek mod), katalog, panel, yönlendirici, tür seçici, mod sekmeleri (Araç · Motor Atölyesi · Arıza Laboratuvarı), araç çubuğu (Parçala kaydırıcı, Saydam kaporta, Kenar çizgileri, Görünümler, Tümünü tak).
- Düzen: üst bant (ad + mod sekmeleri + tür seçici), solda numaralı katalog (sistem başlıkları, arama), ortada sahne, sağda parça bilgisi (ad, kısa, Görevi, Nasıl çalışır, Arıza belirtileri, Bakım, açılır Teknik ayrıntı, Sök/Tak, Takım olarak sök, Bağlantıyı kopyala). 900 px altında panel ve katalog alt sayfa.
- İç parça seçilince: kamerayla parça arasındaki `govde` ve `ic` parçaları `setGhost`.
- Klavye: katalogda ok tuşları, Enter seçer, Esc seçimi kaldırır; odak halkası görünür.
- [ ] Doğrulama (tarayıcı paneli): seçim, sök/tak, parçala, tür değiştirme, bağlantı paylaşımı; `#/arac/ev/buji` açılışı; WebGL kapalı (`?nogl` geliştirme bayrağı yalnızca `import.meta.env.DEV`'de) yedek mod ekran görüntüsü; 375 px genişlik.

### Task 6–10: Modeller (paralel, dosyaları ayrık)

Her biri `export function build(ctx)`; `ctx = { add, M, S, D, THREE }`. `src/models/index.js` `buildVehicle(registry)` hepsini çağırır. Her görev kendi sistemlerinin parça listesini ve hepsinin metin JSON'unu (`src/data/parts/<sistem>.json`) üretir.

| Task | Dosya | Sistemler |
|---|---|---|
| 6 | `body.js`, `interior.js` | govde, ic |
| 7 | `chassis.js`, `steering.js`, `brakes.js`, `wheels.js` | sasi, direksiyon, fren, tekerlek |
| 8 | `ice.js`, `petrol.js`, `drivetrain.js`, `cooling.js`, `electrical.js`, `exhaust.js`, `climate.js` | motor, yakit, aktarma, sogutma, elektrik, egzoz, klima |
| 9 | `diesel.js`, `lpg.js` | dizel, lpg (+ dizel egzoz arıtma parçaları `egzoz` sisteminde, `variants:['dizel']`) |
| 10 | `ev.js` | ev (+ EV'ye özgü `sogutma`/`klima`/`aktarma` parçaları) |

JSON biçimi: `{ "system": "<id>", "parts": { "<partId>": { "ad", "kisa", "gorev", "nasil", "belirtiler": [..], "bakim", "teknik" } } }`.

- [ ] Ortak sözleşme testi `tests/vehicle.contract.test.js` (Task 6 başlatır, diğerleri genişletir): araç kurulur; her parçanın metni var ve her metnin parçası var; zorunlu alanlar boş değil; her parçanın sınır kutusu araç zarfı içinde (x ∈ [−2.6, 2.6], y ∈ [−0.05, 1.6], z ∈ [−1.0, 1.0]) — sökülmüş konum hariç; ayırt edici parçalar: `benzin`de `buji` var, `dizel`de `buji` yok ve `kizdirma-bujisi`, `dpf`, `adblue-deposu` var; `lpg`de `lpg-tanki`, `reduktor` var; `ev`de `yakit-deposu`, `egzoz-hatti`, `motor-blogu` yok, `batarya-paketi`, `elektrik-motoru`, `invertor`, `sarj-soketi` var.
- [ ] Çizim çağrısı bütçesi: tür başına mesh sayısı (kenar çizgileri hariç) < 300.

### Task 11: Motor Atölyesi

**Files:**
- Create: `src/workshop/cycle.js`, `src/workshop/engine-model.js`, `src/workshop/motor-model.js`, `src/workshop/workshop.js`, `src/data/workshop.json`
- Test: `tests/cycle.test.js`

**Interfaces:** `pistonHeight(theta, r, l)` (krank-biyel kinematiği, ÜÖN'de maksimum); `CRANK_OFFSETS = [0, 180, 180, 0]` (derece; silindir 1..4); `FIRING_ORDER = [1,3,4,2]`; `strokeOf(cyl, thetaDeg) → 'emme'|'sikistirma'|'ates'|'egzoz'` (720° çevrim); `valveLift(cyl, kind:'emme'|'egzoz', thetaDeg) → 0..1` (bindirme egzoz kapanışı/emme açılışı ÜÖN çevresinde ~20°); `mountWorkshop(container, {variant}) → { dispose() }`.
- [ ] Testler: θ=0'da silindir 1 `ates` başlangıcı ve piston ÜÖN'de; ateşleme anları sırası 1-3-4-2, aralık 180°; her silindir 720°'de dört zamanı birer kez geçer; bindirmede iki supap da > 0; sıkıştırma ve ateşlemede iki supap da 0.
- [ ] Atölye: benzin/LPG (buji kıvılcımı), dizel (enjeksiyon + kızdırma bujisi), EV (stator, rotor, mıknatıslar, rulmanlar, dönen alan oku). Parça sökme, hız kaydırıcısı (yavaş çekim), duraklat, zaman etiketleri. Kapanınca `dispose` geometri+malzeme.

### Task 12: Arıza benzetimi çekirdeği (saf JS)

**Files:**
- Create: `src/faults/state.js`, `src/faults/sim.js`, `src/faults/catalog.js`
- Test: `tests/sim.scenarios.test.js`, `tests/sim.exhaustive.test.js`

**Interfaces:**
- `CONDITIONS = ['kapali','kontak','rolanti','sehir','otoyol']`
- `createSim({variant, condition, faults:[{id, at=0}]}) → { state, step(dt) → Event[], done }`; `runScenario(opts, {maxT=3600, dt=0.5}) → { events, state }`
- `Event = { t, kind: 'lamba'|'gosterge'|'hasar'|'durma'|'calismaz'|'bilgi'|'tehlike', id, text, parts: string[] }`
- `state`: bağlar (`vKayisi`, `triger`, …), bileşen sağlığı, `kontak`, `motorCalisiyor`, `devir`, `hiz`, `motorSicakligi`, `yagBasinci`, `akuGerilimi`, `akuSoC`, `silindirler[4]`, `lambalar: Set`, `hasarlar: Set`; EV: `hvHazir`, `bataryaSicakligi`, `izolasyon`.
- `FAULTS: Array<{ id, ad, variants, parts, apply(state), aciklama, surucu, onarim }>` — tasarım §13 kataloğu (≈40).
- Varsayımlar (testle sabit): su pompası V kayışından tahrikli; motor supap-piston çarpışan tip; araç yapılandırması `src/faults/state.js` başında açıkça yazılı.
- [ ] Senaryo testleri:
  - `v-kayisi` + `rolanti` → ≤1 s içinde `lamba:sarj`; 600 s içinde `lamba:hararet`; `hasar` yoksa bile `akuSoC` azalan.
  - `v-kayisi` + `kapali` → ilk 60 s'de hiç olay yok; (sonra `kontak→calistir` yok, yalnızca bilgi olayı).
  - `triger` + `rolanti` → `durma` ≤1 s ve `hasar:supap`; `triger` + `kapali` → `calismaz` ve `hasar` yok.
  - `motora-su` + `sehir` → `durma` + `hasar:biyel`; + `kapali` → `calismaz`, `hasar:biyel` yok.
  - `atesleme-hatasi` (benzin) + `rolanti` → `lamba:motor-ariza` yanıp sönen, `hasar` riski `katalizor` olayı.
  - `12v-aku` (ev) + `kapali` → `calismaz` (yüksek gerilim devreye girmez).
- [ ] Kapsamlı test: her arıza × geçerli koşul × geçerli tür, ayrıca rastgele (sabit tohumlu) 300 üçlü birleşim → sonlanır, `state` içinde `NaN` yok, olaylar zaman sırasında, aynı girdi aynı çıktı.

### Task 13: Arıza Laboratuvarı arayüzü

**Files:**
- Create: `src/faults/lab.js`, `src/faults/dashboard.js`, `src/faults/icons.js`, `src/faults/effects.js`

**Interfaces:** `mountLab({ container, viewer, assembly, registry, variant }) → { dispose() }`. `dashboard.js`: `createDashboard(svgRoot, variant) → { update(state) }` — devir saati (benzin 0–8 bin, kırmızı 6.5; dizel 0–6 bin, kırmızı 4.5; EV güç/şarj göstergesi), hız 0–240, hararet C–H, yakıt/şarj; gerçek çentik ve rakamlar. `icons.js`: ISO 2575 biçimli uyarı lambaları (şarj, yağ, motor arıza, hararet, fren, ABS, kızdırma, DPF, EV sistem arızası) sabit SVG yolları.
- Effects: arızalı parça `ariza`, etkilenenler `etkilenen` tonu; çalışan motorda kasnak/fan/kayış dönüşü; kopan kayışın düşmesi; egzoz dumanı (mavi/beyaz/siyah, nokta parçacıklar, en fazla 200, döngüsel havuz).
- Kontroller: tür, koşul, en fazla 3 arıza, oynat/duraklat, hız ×1/×10/×60, baştan al. Benzetim oynarken çizim döngüsü açık, duraklatınca kapalı.
- [ ] Tarayıcı doğrulaması: tasarımdaki beş örnek senaryonun ekran görüntüsü; duraklatınca rAF durur (`viewer.info()` kare sayacı sabit).

### Task 14: İçerik çapraz okuması

- [ ] Ayrı bir ajan tüm `src/data/parts/*.json`, `workshop.json` ve `catalog.js` metinlerini teknik doğruluk, sade Türkçe ve "tipik/yaklaşık" kuralı için okur; bulgular düzeltilir; sözleşme testi PASS.

### Task 15: Performans ve güvenlik geçişi, belgeler

- [ ] `npm run build`; gzip boyutları ölçülür (ilk JS ≤ 250 KB); `viewer.info().render.calls` her türde < 600; `npm audit` 0 yüksek.
- [ ] `vite preview` ile CSP ihlali konsolda yok; `grep -rn "innerHTML" src` yalnızca sabit SVG şablonları.
- [ ] README (kurulum, derleme, barındırma, nginx başlık örneği), proje `CLAUDE.md`, Obsidian `Otomobil\FAZ 1` notu, `Ertelenen Isler.md` (insan uzman incelemesi dahil).

## Yürütme

Task 1–5 sırayla (arayüzler oturur). Task 6–10 paralel ajanlarla (dosyalar ayrık; sözleşme testi ortak). Task 11 ve 12 paralel; 13, 12'den sonra. Her ajan sonucu birleştirmeden önce okunur ve test edilir; sonunda tüm dala tek bir bağımsız inceleme.
