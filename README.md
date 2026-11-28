# Otomobil Anatomisi

Bir otomobilin kaportasını, iskeletini, motorunu ve tüm aksamını etkileşimli 3D olarak anlatan,
öğretme amaçlı bir web sitesi. Benzinli, dizel, LPG'li ve tam elektrikli güç aktarma türlerini
kapsar.

- **Araç:** her parçaya tıklayın; ne işe yaradığını, nasıl çalıştığını, arıza belirtilerini ve
  bakımını okuyun. Parçaları tek tek söküp takın, aracı katman katman parçalayın.
- **Motor Atölyesi:** motor sehpada; pistonlar, krank, eksantrikler, supaplar tek tek sökülür,
  dört zamanlı çevrim (ateşleme sırası 1-3-4-2) canlandırılır. Elektrikli türde elektrik motoru.
- **Arıza Laboratuvarı:** aracın durumunu ve en fazla üç arızayı seçin; etkisini gösterge
  panelinde, zaman damgalı olay akışında ve 3D sahnede izleyin.

## Geliştirme

Gerekenler: Node.js 20 veya üstü.

```powershell
npm install
```

```powershell
npm run dev
```

```powershell
npm test
```

```powershell
npm run build
```

Derleme çıktısı `dist/` klasörüne yazılır ve tamamen statiktir.

## Mimari

- Vite + sade JavaScript (ES modülleri). Çalışma zamanı bağımlılığı yalnızca `three`.
- Parçalar kodla modellenir (`src/models/`); dış model dosyası ya da lisanslı varlık yoktur.
- Parça metinleri `src/data/parts/*.json` içindedir; her parça kimliği bir metin kaydıyla eşleşir
  (`tests/vehicle.contract.test.js` bunu denetler).
- Arıza benzetimi saf JavaScript'tir (`src/faults/sim.js`), DOM ve Three.js'ten bağımsızdır ve
  testle sınanır.
- Sahne yalnızca bir şey değiştiğinde çizilir; boşta işlemci/GPU kullanılmaz.
- Modelleme kuralları: [docs/modelleme-rehberi.md](docs/modelleme-rehberi.md).

## Yayınlama

`dist/` klasörünü herhangi bir statik barındırmaya koyun. Güvenlik başlıkları:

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

Site hiçbir üçüncü taraf kaynağa istek göndermez; analitik ve çerez kullanmaz.

## İçerik uyarısı

Model jenerik bir C segmenti sedandır ve belirli bir markayı temsil etmez. Sayısal değerler tipik
aralıklardır; bir aracın bakımı için üreticinin bakım kitapçığı esastır.
