/**
 * Arıza Laboratuvarı: araç yapılandırması ve başlangıç durumu (saf JS, DOM/Three yok).
 *
 * Benzetim bu dosyadaki yapılandırmaya göre çalışır. Sayılar kesin değil, tipik ve
 * yaklaşıktır; gerçek araçlar arasında belirgin farklar olur ve arayüz bunu açıkça yazar.
 */

// ---------------------------------------------------------------------------------------
// Araç yapılandırması (bağlantı ağını belirler)
// ---------------------------------------------------------------------------------------

export const ARAC = Object.freeze({
  /** Enine yerleşik, sıralı 4 silindirli motor (benzin, dizel, LPG). */
  motorDuzeni: 'enine-sirali-4',
  silindirSayisi: 4,
  /**
   * Supap-piston çarpışan (interference) motor: triger kayışı motor dönerken koparsa açık
   * kalan supaplara pistonlar çarpar. Çarpışmayan (non-interference) motorlarda bu olmaz.
   */
  supapPistonCarpisan: true,
  /**
   * Su pompası V kayışından tahrik edilir. V kayışı ayrıca alternatörü ve klima kompresörünü
   * döndürür. Bazı motorlarda su pompası triger kayışından döner (o zaman V kayışı kopunca
   * soğutma etkilenmez, triger kopunca etkilenir).
   */
  suPompasiTahriki: 'v-kayisi',
  vKayisiTahrikEder: Object.freeze(['alternator', 'su-pompasi', 'klima-kompresoru']),
  /** Direksiyon elektrik destekli (EPS); V kayışına bağlı değildir. */
  direksiyon: 'elektrikli',
  /** Manuel şanzıman (dizel kontrolsüz devirlenmede "yüksek viteste boğma" bu yüzden mümkün). */
  sanziman: 'manuel',
  /** Benzinli motor atmosferik; dizel turbo beslemeli. */
  turbo: Object.freeze({ benzin: false, lpg: false, dizel: true, ev: false }),

  /** 12 V kurşun asit akü. */
  aku: Object.freeze({
    kapasiteAh: 60,
    baslangicSoC: 0.85,
    /** Motor beyni ve ateşleme bu gerilimin altında güvenilir çalışmaz (motor durur). */
    ecuEsigi: 10.5,
    /** Marş sırasında bu gerilimin altında motor yeterince hızlı dönmez, çalışmaz. */
    marsYeterli: 9.6,
    /** Marş sırasında bu gerilimin altında marş motoru krankı hiç çeviremez (tık sesi). */
    marsTik: 8.0,
    /** Elektrikli araçta yüksek gerilim kontaktörlerini kapatmak için gereken alt sınır. */
    evHazirEsigi: 10.5,
    /** Elektrikli direksiyon bu gerilimin altında desteği azaltır. */
    epsEsigi: 10.8,
    sarjGerilimi: 14.2,
  }),
  /** Alternatör: tipik 90 A; rölantide bunun yaklaşık yarısını verir. */
  alternatorAmper: 90,
  /** Akım tüketimleri (A, tipik). */
  akim: Object.freeze({
    park: 0.03, // uyku modunda araç
    kontak: 6, // beyin, gösterge, yakıt pompası ön basınç
    kontakEv: 10, // elektrikli araçta READY değilken 12 V tarafı
    calisan: 18, // ateşleme, enjeksiyon, yakıt pompası, beyinler, aydınlatma
    fan: 12,
    eps: 4, // hareket hâlinde ortalama direksiyon desteği
    marsBenzin: 150,
    marsDizel: 200,
    evHazirlik: 20, // kontaktörler + beyinler (READY olurken)
  }),

  /** Ortam sıcaklığı (°C). Kızdırma bujisi gibi soğuk çalıştırma arızaları buna bağlıdır. */
  ortamSicakligi: 20,

  /** Devir (d/dk) ve hız (km/s) hedefleri, tipik. */
  devir: Object.freeze({
    benzin: Object.freeze({ rolanti: 800, sehir: 2000, otoyol: 3000, kirmizi: 6500 }),
    lpg: Object.freeze({ rolanti: 800, sehir: 2000, otoyol: 3000, kirmizi: 6500 }),
    dizel: Object.freeze({ rolanti: 800, sehir: 1800, otoyol: 2400, kirmizi: 4500 }),
    ev: Object.freeze({ rolanti: 0, sehir: 4000, otoyol: 9700, kirmizi: 14000 }),
  }),
  hiz: Object.freeze({ rolanti: 0, sehir: 50, otoyol: 120 }),

  /** Soğutma (°C). */
  sogutma: Object.freeze({
    normal: 90,
    termostatAcilma: 87,
    termostatTamAcik: 99,
    fanAc: 98,
    fanKapa: 94,
    gostergeYuksek: 105,
    lamba: 118,
    kaynama: 125, // ~1,2 bar kapakla soğutma sıvısı bu civarda kaynar
    contaRiski: 125, // bunun üstünde uzun süre: silindir kapak contası riski
    sarmaRiski: 135, // bunun üstünde uzun süre: piston sarma riski
    isilKapasite: 50, // kJ/K (sıvı + sensörü çevreleyen metal kütlesi, yaklaşık)
  }),

  /** Yağlama (bar). Sıcak rölantide ~1,5 bar, devirde ~4 bar; lamba 0,5 bar altında. */
  yag: Object.freeze({ lambaEsigi: 0.5, tahliyeValfi: 5.5 }),

  /** Elektrikli araç. */
  ev: Object.freeze({
    paketGerilimi: 400, // V, nominal
    paketKWh: 60,
    baslangicSoc: 0.8,
    /** İzolasyon direnci alt sınırı: ~100 Ω/V × 400 V = 40 kΩ (DC taraf, tipik kural). */
    izolasyonEsigiKOhm: 40,
    izolasyonNormalKOhm: 5000,
    sicaklikNormal: 30,
    sicaklikGucKisitlama: 50, // BMS bunun üstünde gücü kısar
    sicaklikUyari: 60, // anormal ısınma uyarısı
    sicaklikKesme: 70, // BMS kontaktörleri açar
    sicaklikKacakRiski: 80,
    isilKapasite: 300, // kJ/K (paket, yaklaşık)
    tuketimKW: Object.freeze({ rolanti: 0.5, sehir: 6.5, otoyol: 24 }),
  }),
});

// ---------------------------------------------------------------------------------------
// Koşullar
// ---------------------------------------------------------------------------------------

export const CONDITIONS = Object.freeze(['kapali', 'kontak', 'rolanti', 'sehir', 'otoyol']);

export const CONDITION_LABELS = Object.freeze({
  kapali: 'Kapalı',
  kontak: 'Kontak açık',
  rolanti: 'Rölanti',
  sehir: 'Şehir içi seyir',
  otoyol: 'Otoyol / yük altında',
});

/** Motor/araç çalışırken başlayan koşullar. */
export const CALISAN_KOSULLAR = Object.freeze(['rolanti', 'sehir', 'otoyol']);

/**
 * Sürüş koşullarının yük parametreleri (tipik):
 * isi = soğutma sıvısına geçen ısı (kW), gucIhtiyaci = hedef hızı korumak için gereken güç
 * oranı, fren = fren pedalı kullanım sıklığı (0–1), lpgAkis = gaz akışı (redüktör soğuması),
 * L = motor yük oranı (hava, egzoz direnci etkisi).
 */
export const YUK = Object.freeze({
  rolanti: Object.freeze({ isi: 5.5, gucIhtiyaci: 0, fren: 0.2, lpgAkis: 0.08, L: 0.1 }),
  sehir: Object.freeze({ isi: 14, gucIhtiyaci: 0.15, fren: 1, lpgAkis: 0.3, L: 0.5 }),
  otoyol: Object.freeze({ isi: 30, gucIhtiyaci: 0.45, fren: 0.3, lpgAkis: 0.65, L: 1 }),
});

/** Kapalı koşulunda kontağın açıldığı ve marşa basıldığı an (s). */
export const KONTAK_ANI = 5;
export const MARS_ANI = 6;
/** Kontak açılınca lamba testi süresi (s). */
export const LAMBA_TESTI = 2;

// ---------------------------------------------------------------------------------------
// Uyarı lambaları ve hasarlar
// ---------------------------------------------------------------------------------------

/** Uyarı lambaları. renk: kirmizi = hemen dur, sari = en kısa sürede servis, yesil = bilgi. */
export const LAMBALAR = Object.freeze([
  { id: 'sarj', ad: 'Şarj uyarı lambası', renk: 'kirmizi', turler: ['benzin', 'dizel', 'lpg'] },
  { id: 'yag', ad: 'Yağ basıncı uyarı lambası', renk: 'kirmizi', turler: ['benzin', 'dizel', 'lpg'] },
  { id: 'motor-ariza', ad: 'Motor arıza lambası', renk: 'sari', turler: ['benzin', 'dizel', 'lpg'] },
  { id: 'motor-ariza-yanip-sonen', ad: 'Motor arıza lambası (yanıp sönen)', renk: 'sari', turler: ['benzin', 'lpg'] },
  { id: 'hararet', ad: 'Hararet uyarı lambası', renk: 'kirmizi', turler: ['benzin', 'dizel', 'lpg'] },
  { id: 'fren', ad: 'Fren sistemi uyarı lambası', renk: 'kirmizi', turler: ['benzin', 'dizel', 'lpg', 'ev'] },
  { id: 'abs', ad: 'ABS uyarı lambası', renk: 'sari', turler: ['benzin', 'dizel', 'lpg', 'ev'] },
  { id: 'kizdirma', ad: 'Kızdırma lambası', renk: 'sari', turler: ['dizel'] },
  { id: 'dpf', ad: 'Partikül filtresi (DPF) lambası', renk: 'sari', turler: ['dizel'] },
  { id: 'adblue', ad: 'AdBlue uyarı lambası', renk: 'sari', turler: ['dizel'] },
  { id: 'ev-sistem', ad: 'Elektrikli sistem arıza lambası', renk: 'kirmizi', turler: ['ev'] },
  { id: 'lastik-basinci', ad: 'Lastik basıncı uyarı lambası', renk: 'sari', turler: ['benzin', 'dizel', 'lpg', 'ev'] },
  { id: 'direksiyon', ad: 'Direksiyon sistemi uyarı lambası', renk: 'sari', turler: ['benzin', 'dizel', 'lpg', 'ev'] },
]);

/** Hasar kimlikleri ve ilgili parçalar (olay akışı ve onarım özeti için). */
export const HASARLAR = Object.freeze({
  supap: { ad: 'Eğilmiş supaplar', parts: ['silindir-kapagi', 'triger-kayisi'] },
  biyel: { ad: 'Eğilmiş biyel kolu', parts: ['motor-blogu'] },
  yatak: { ad: 'Krank/biyel yatağı aşınması', parts: ['motor-blogu', 'karter'] },
  'motor-sarma': { ad: 'Motor sarması (piston/yatak kaynaması)', parts: ['motor-blogu'] },
  katalizor: { ad: 'Katalitik konvertör hasarı', parts: ['katalitik-konvertor'] },
  'silindir-kapak-contasi': { ad: 'Silindir kapak contası yanması', parts: ['silindir-kapagi', 'motor-blogu'] },
  'yuksek-basinc-pompasi': { ad: 'Yüksek basınç pompası aşınması', parts: ['yuksek-basinc-pompasi', 'common-rail', 'dizel-enjektoru'] },
  'fren-diski': { ad: 'Fren diski çizilmesi', parts: ['on-fren-diski', 'fren-balatasi'] },
  'batarya-modulu': { ad: 'Batarya modülü hasarı', parts: ['batarya-modulleri', 'batarya-paketi'] },
});

// ---------------------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------------------

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Akünün açık devre gerilimi (V); %10'un altında hızla düşer. */
export function akuAcikDevre(soc) {
  return 11.7 + soc - (soc < 0.1 ? (0.1 - soc) * 15 : 0);
}

/** Akünün iç direnci (Ω); boşaldıkça artar. */
export function akuIcDirenc(soc) {
  const d = 1 - soc;
  return 0.012 + 0.05 * d * d * d;
}

export const isIce = (v) => v === 'benzin' || v === 'dizel' || v === 'lpg';
export const isPetrol = (v) => v === 'benzin' || v === 'lpg';

// ---------------------------------------------------------------------------------------
// Başlangıç durumu
// ---------------------------------------------------------------------------------------

/**
 * Sağlıklı bir aracın verilen koşuldaki durumu. Tüm değerler JSON'a çevrilebilir;
 * lambalar ve hasarlar `Set`.
 */
export function createState(variant, condition) {
  const ice = isIce(variant);
  const calisiyor = CALISAN_KOSULLAR.includes(condition);
  const T0 = calisiyor && ice ? ARAC.sogutma.normal : ARAC.ortamSicakligi;
  const dv = ARAC.devir[variant];

  return {
    variant,
    condition,
    t: 0,

    /** Mekanik/elektrik bağlar: false = koptu/devre dışı. */
    baglar: {
      vKayisi: ice,
      triger: ice,
      krankSerbest: ice, // krank mili dönebiliyor mu (hidrolik kilit/sarma = false)
      motorTakozu: true,
      reduktorIsitma: variant === 'lpg', // redüktöre giden sıcak su devresi
      multivalf: variant === 'lpg', // tank çıkış selenoidi açılabiliyor
      dcdc: variant === 'ev', // yüksek gerilimden 12 V'a dönüştürücü
    },

    /** Bileşen sağlığı: 1 = sağlam, 0 = çalışmıyor; bazı bileşenlerde durum adı. */
    saglik: {
      alternator: 1,
      marsMotoru: 1,
      suPompasi: 1,
      termostat: 'normal', // 'normal' | 'kapali' | 'acik' (takılı kaldı)
      radyatorFani: 1,
      radyator: 1,
      yagPompasi: 1,
      havaFiltresi: 1,
      gazKelebegi: 1,
      lambda: 1,
      katalizorAkis: 1,
      buji: [1, 1, 1, 1], // ateşleme (buji + bobin) silindir başına
      enjektor: [1, 1, 1, 1], // benzin/dizel enjektörü silindir başına
      lpgEnjektor: [1, 1, 1, 1],
      dizelEnjektorKacak: [0, 0, 0, 0],
      kizdirma: 1,
      turbo: 1,
      turboYagKacagi: false,
      egr: 'normal', // 'normal' | 'acik' (açık takılı kaldı)
      invertor: 1,
      bataryaSogutma: 1,
      hucreKisaDevre: false,
      sarjSoketi: 1,
      absSensoru: 1,
      rot: 1,
      amortisor: 1,
      lastik: 1,
      tekerRulmani: 1,
      frenBalatasi: 1,
    },

    kontak: calisiyor,
    motorCalisiyor: calisiyor && ice,
    devir: calisiyor ? dv[condition] : 0,
    hiz: calisiyor ? ARAC.hiz[condition] : 0,
    motorSicakligi: T0,
    yagBasinci: calisiyor && ice ? yagBasinciHesapla(dv[condition], T0, 1, 1) : 0,
    yagSeviyesi: ice ? 1 : 0, // 1 = çubuktaki üst işaret
    sogutmaSiviSeviyesi: 1,
    akuGerilimi: calisiyor ? ARAC.aku.sarjGerilimi : akuAcikDevre(ARAC.aku.baslangicSoC),
    akuSoC: ARAC.aku.baslangicSoC,
    silindirler: ice
      ? [0, 1, 2, 3].map(() => ({ atesleme: calisiyor ? 1 : 0, sikistirma: 1 }))
      : [0, 1, 2, 3].map(() => ({ atesleme: 0, sikistirma: 0 })),
    lambalar: new Set(),
    hasarlar: new Set(),
    duman: null,
    titresim: 0,
    guc: calisiyor ? 1 : 0,
    frenHidroligi: 1,
    arizaKodlari: [],

    // Dizel
    dpfDoluluk: variant === 'dizel' ? 0.3 : 0,
    adblueSeviyesi: variant === 'dizel' ? 0.6 : 0,
    // LPG
    yakitModu: variant === 'lpg' ? (calisiyor ? 'lpg' : 'benzin') : variant === 'ev' ? null : variant,
    reduktorSicakligi: variant === 'lpg' ? (calisiyor ? 50 : ARAC.ortamSicakligi) : 0,
    // Yanlış yakıt
    yanlisYakit: null, // null | 'dizel' (benzinliye) | 'benzin' (dizele)
    yakitKirliligi: 0, // yanlış yakıtın motora ulaşan oranı 0–1
    yakittaSu: false,
    silindirdeSu: false,

    // Elektrikli
    hvHazir: calisiyor && variant === 'ev',
    soc: variant === 'ev' ? ARAC.ev.baslangicSoc : 0,
    bataryaSicakligi: variant === 'ev' ? ARAC.ev.sicaklikNormal : 0,
    izolasyon: variant === 'ev' ? ARAC.ev.izolasyonNormalKOhm : 0, // kΩ

    surucuUyarisi: 'Belirgin bir uyarı yok.',

    /** İç sayaçlar (arayüzde gösterilmez). */
    ic: {
      asama: calisiyor ? 'surus' : condition === 'kontak' ? 'kontak' : 'park',
      testBitis: condition === 'kontak' ? LAMBA_TESTI : -1,
      marsBas: -1,
      marsSure: 0,
      calismaBas: calisiyor ? 0 : -1,
      fanAcik: false,
      kacakAkim: 0,
      sarjEdiyor: calisiyor && ice,
      sogutmaKacak: 0, // soğutma sıvısı kaybı (1/s)
      contaYanik: false,
      kontrolsuzDevir: false,
      turboYagBirikimi: 0,
      cekisYok: false,
      zorunluDurus: false,
      lpgGecisSayaci: 0,
      dusukSicaklikSure: 0,
      gazKacagi: false,
      birikim: {
        yatak: 0,
        katalizor: 0,
        conta: 0,
        sarma: 0,
        pompa: 0,
        disk: 0,
        su: 0,
        kizdirmaSonrasi: 0,
        sensorTespit: 0,
      },
    },
  };
}

/** Yağ basıncı (bar): krank tahrikli pompa, devir, sıcaklık (viskozite) ve yağ seviyesi. */
export function yagBasinciHesapla(devir, T, pompa, seviye) {
  const visk = T < 60 ? 1 + ((60 - T) / 40) * 0.8 : T > 110 ? 0.85 : 1;
  const seviyeF = clamp((seviye - 0.1) / 0.4, 0, 1);
  const p = Math.min(ARAC.yag.tahliyeValfi, (0.45 + 0.0013 * devir) * visk);
  return p * pompa * seviyeF;
}
