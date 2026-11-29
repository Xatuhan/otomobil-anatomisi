/**
 * Arıza Laboratuvarı arıza kataloğu (saf JS).
 *
 * Her arıza yalnızca başlama anında (`at`) bağları ya da bileşen sağlığını değiştirir
 * (`apply`). Sonraki her şey (lambalar, hararet, durma, hasar) `sim.js` içindeki
 * neden-sonuç kurallarından kendiliğinden çıkar.
 */
import { ARAC, akuAcikDevre } from './state.js';

const ICE = ['benzin', 'dizel', 'lpg'];
const PETROL = ['benzin', 'lpg'];
const ALL = ['benzin', 'dizel', 'lpg', 'ev'];

// ---------------------------------------------------------------------------------------
// Parça kimlikleri (3D sahnedeki parçalar) ve türlere dağılımı
// ---------------------------------------------------------------------------------------

const ORTAK_PARCALAR = [
  'aku', 'sigorta-kutusu', 'kablo-demeti', 'aks-mili',
  'on-fren-diski', 'on-kaliper', 'fren-balatasi', 'arka-kampana', 'fren-ana-merkezi',
  'fren-hatlari', 'abs-unitesi', 'abs-sensoru', 'rot', 'on-amortisor', 'arka-amortisor',
  'lastik', 'teker-gobegi', 'kremayer',
];
const ICE_PARCALAR = [
  'motor-blogu', 'silindir-kapagi', 'kulbutor-kapagi', 'karter', 'triger-kapagi',
  'triger-kayisi', 'v-kayisi', 'krank-kasnagi', 'emme-manifoldu', 'hava-filtresi-kutusu',
  'egzoz-manifoldu', 'yag-filtresi', 'motor-takozu', 'volan', 'alternator', 'mars-motoru',
  'yakit-deposu', 'yakit-pompasi', 'yakit-hatti', 'sanziman', 'debriyaj', 'radyator',
  'radyator-fani', 'su-pompasi', 'termostat', 'genlesme-kabi', 'radyator-hortumlari',
  'motor-kontrol-unitesi', 'egzoz-hatti', 'orta-susturucu', 'arka-susturucu',
  'klima-kompresoru',
];
const PETROL_PARCALAR = [
  'gaz-kelebegi', 'buji', 'atesleme-bobini', 'benzin-enjektoru', 'yakit-rampasi',
  'katalitik-konvertor', 'lambda-sondasi',
];
const DIZEL_PARCALAR = [
  'yuksek-basinc-pompasi', 'common-rail', 'dizel-enjektoru', 'kizdirma-bujisi', 'turbosarj',
  'intercooler', 'egr-valfi', 'dpf', 'dizel-oksidasyon-katalizoru', 'scr-katalizoru',
  'adblue-deposu', 'adblue-dozaj-unitesi', 'dizel-yakit-filtresi',
];
const LPG_PARCALAR = ['lpg-tanki', 'multivalf', 'lpg-reduktoru', 'lpg-enjektor-rampasi', 'lpg-hatti', 'lpg-beyni'];
const EV_PARCALAR = [
  'batarya-paketi', 'batarya-modulleri', 'bms', 'batarya-sogutma-plakasi', 'servis-ayirici',
  'elektrik-motoru', 'invertor', 'yuksek-gerilim-kablolari', 'sarj-soketi',
  'elektrikli-su-pompasi', 'reduktor',
];

/** Olaylarda ve arızalarda kullanılabilecek tüm parça kimlikleri. */
export const PARTS = Object.freeze([
  ...ORTAK_PARCALAR, ...ICE_PARCALAR, ...PETROL_PARCALAR, ...DIZEL_PARCALAR,
  ...LPG_PARCALAR, ...EV_PARCALAR,
]);

const TUR_PARCALARI = {
  benzin: new Set([...ORTAK_PARCALAR, ...ICE_PARCALAR, ...PETROL_PARCALAR]),
  lpg: new Set([...ORTAK_PARCALAR, ...ICE_PARCALAR, ...PETROL_PARCALAR, ...LPG_PARCALAR]),
  dizel: new Set([...ORTAK_PARCALAR, ...ICE_PARCALAR, ...DIZEL_PARCALAR]),
  ev: new Set([...ORTAK_PARCALAR, ...EV_PARCALAR]),
};

/** Bu türde bulunan parça kimlikleri. */
export function partsFor(variant) {
  return TUR_PARCALARI[variant] || new Set();
}

// ---------------------------------------------------------------------------------------
// Arızalar
// ---------------------------------------------------------------------------------------

const PARK_SAATI_KACAK = 48; // kaçak akım arızası "kapalı" koşulda: ~2 gün park varsayımı
const KACAK_AKIM_A = 1; // tipik sorunlu kaçak (normal uyku akımı ~0,03 A)

const RAW_FAULTS = [
  // ===================================================================== Ortak içten yanmalı
  {
    id: 'v-kayisi-koptu',
    ad: 'V kayışı koptu',
    variants: ICE,
    parts: ['v-kayisi', 'krank-kasnagi', 'alternator', 'su-pompasi', 'klima-kompresoru'],
    aciklama:
      'Krank kasnağından alternatörü, su pompasını ve klima kompresörünü döndüren kanallı kayış koptu. ' +
      'Bu araçta su pompası da bu kayışla döner; su pompası triger kayışından dönen motorlarda kayış kopunca yalnızca şarj ve klima kaybolur. ' +
      'Hidrolik direksiyonlu araçlarda direksiyon pompası da bu kayıştadır ve direksiyon ağırlaşır; bu araçta direksiyon elektriklidir.',
    surucu:
      'Şarj lambasıyla birlikte hararet yükseliyorsa güvenli bir yerde hemen durup motoru kapatın. Hararet yükselirken sürmeyin; aracı çekiciyle taşıtın.',
    onarim:
      'Kayışın, gergi ve avare kasnaklarının değişimi; kayışı koparan nedenin (sıkışan kasnak, yağ bulaşması) bulunması. Motor aşırı ısındıysa silindir kapak contası kontrolü.',
    apply(s) {
      s.baglar.vKayisi = false;
    },
  },
  {
    id: 'triger-kayisi-koptu',
    ad: 'Triger kayışı koptu',
    variants: ICE,
    parts: ['triger-kayisi', 'triger-kapagi', 'silindir-kapagi'],
    aciklama:
      'Krank milini eksantrik miline bağlayan dişli kayış koptu; supaplar artık pistonlarla eş zamanlı açılıp kapanmaz. ' +
      'Bu motor supap-piston çarpışan tiptedir: motor dönerken koparsa açık kalan supaplara pistonlar çarpar. Çarpışmayan motorlarda motor yalnızca durur. Bazı motorlarda kayış yerine zincir kullanılır.',
    surucu:
      'Motor durduysa tekrar tekrar marşa basmayın; aracı çekiciyle servise taşıtın.',
    onarim:
      'Triger seti (kayış, gergi, avare, çoğu zaman su pompası) değişimi. Motor dönerken koptuysa silindir kapağı sökülerek eğilen supaplar, kılavuzlar ve gerekirse pistonlar yenilenir.',
    apply(s) {
      s.baglar.triger = false;
    },
  },
  {
    id: 'motora-su-girdi',
    ad: 'Motora su girdi (hidrolik kilit)',
    variants: ICE,
    parts: ['hava-filtresi-kutusu', 'emme-manifoldu', 'motor-blogu'],
    aciklama:
      'Derin su birikintisinden geçerken hava emişinden silindire su çekildi. Su sıkıştırılamadığı için piston üst noktaya çıkamaz: motor çalışırken bu olursa biyel kolu eğilebilir, dururken olursa marş motoru krankı çeviremez.',
    surucu:
      'Suda motor durduysa yeniden marşa basmayın. Bujiler/enjektörler sökülüp su boşaltılmadan motor çevrilmemelidir; aracı çekiciyle taşıtın.',
    onarim:
      'Silindirlerdeki suyun boşaltılması, hava filtresi ve yağ değişimi; motor dönerken kilitlendiyse biyel kollarının ve yatakların kontrolü, gerekirse motor revizyonu.',
    apply(s) {
      s.silindirdeSu = true;
    },
  },
  {
    id: 'yag-eksik',
    ad: 'Motor yağı eksik',
    variants: ICE,
    parts: ['karter', 'yag-filtresi', 'motor-blogu'],
    aciklama:
      'Yağ seviyesi çubuktaki alt işaretin belirgin biçimde altında. Yağ pompası emiş ağzından yer yer hava çeker; basınç özellikle sıcak rölantide düşer ve yağ lambası yanıp söner, devir artınca söner.',
    surucu:
      'Yağ lambası yanıyorsa hemen durun, motoru kapatın ve seviyeyi kontrol edip doğru yağdan tamamlayın. Lamba sönmüyorsa motoru çalıştırmayın.',
    onarim:
      'Yağ tamamlama ve eksilmenin nedeninin (kaçak, yağ yakma) bulunması. Motor uzun süre basınçsız çalıştıysa yatakların kontrolü.',
    apply(s) {
      s.yagSeviyesi = Math.min(s.yagSeviyesi, 0.2);
    },
  },
  {
    id: 'yag-pompasi-arizasi',
    ad: 'Yağ pompası arızalandı',
    variants: ICE,
    parts: ['karter', 'motor-blogu', 'yag-filtresi'],
    aciklama:
      'Krank milinden dönen yağ pompası basınç üretmiyor (tahrik kırıldı ya da emiş süzgeci tıkandı). Yatakların arasındaki yağ filmi kaybolur; metal metale sürtünme başlar.',
    surucu:
      'Yağ lambası yandığı anda güvenli yerde durup motoru kapatın. Lamba yanarken birkaç dakika bile sürmek motoru sardırabilir.',
    onarim:
      'Yağ pompası ve süzgecin değişimi; yataklar ve krank mili kontrolü. Motor sardıysa motor revizyonu ya da değişimi.',
    apply(s) {
      s.saglik.yagPompasi = 0;
    },
  },
  {
    id: 'termostat-kapali-kaldi',
    ad: 'Termostat kapalı takılı kaldı',
    variants: ICE,
    parts: ['termostat', 'radyator', 'radyator-hortumlari'],
    aciklama:
      'Termostat açılmıyor; sıcak su radyatöre gidemez, yalnızca motor ve kalorifer peteği arasında döner. Motor hızla ısınır, üst radyatör hortumu soğuk kalır.',
    surucu:
      'Hararet yükseliyorsa güvenli yerde durup motoru kapatın. Kaloriferi en sıcakta tam açmak ısının bir kısmını alır ama sorunu çözmez.',
    onarim: 'Termostat (ve contası) değişimi, soğutma sıvısının tamamlanıp havasının alınması.',
    apply(s) {
      s.saglik.termostat = 'kapali';
    },
  },
  {
    id: 'termostat-acik-kaldi',
    ad: 'Termostat açık takılı kaldı',
    variants: ICE,
    parts: ['termostat', 'radyator'],
    aciklama:
      'Termostat sürekli açık; soğutma sıvısı motor ısınmadan radyatörden geçer. Motor özellikle yolda normal sıcaklığa çıkamaz: yakıt tüketimi artar, kalorifer ılık üfler.',
    surucu: 'Acil bir tehlike yok; en kısa sürede servise götürün.',
    onarim: 'Termostat değişimi.',
    apply(s) {
      s.saglik.termostat = 'acik';
    },
  },
  {
    id: 'su-pompasi-kacak',
    ad: 'Su pompası kaçırıyor',
    variants: ICE,
    parts: ['su-pompasi', 'genlesme-kabi'],
    aciklama:
      'Su pompası milinin keçesinden soğutma sıvısı sızıyor. Sistem ısınıp basınçlandıkça kaçak artar, seviye düşer; sıvı azalınca dolaşım bozulur ve motor ısınır. Burada belirgin bir kaçak varsayıldı; gerçekte günler süren yavaş sızıntı da olur.',
    surucu:
      'Genleşme kabını motor soğukken kontrol edip tamamlayın; hararet yükselirse durun. Sıcak motorda kapağı açmayın.',
    onarim: 'Su pompası değişimi (triger kayışıyla tahrikli motorlarda triger setiyle birlikte).',
    apply(s) {
      s.ic.sogutmaKacak = Math.max(s.ic.sogutmaKacak, 0.00025);
    },
  },
  {
    id: 'radyator-fani-arizasi',
    ad: 'Radyatör fanı çalışmıyor',
    variants: ICE,
    parts: ['radyator-fani', 'radyator', 'sigorta-kutusu'],
    aciklama:
      'Elektrikli radyatör fanı (motor, röle ya da sigorta) çalışmıyor. Araç giderken radyatörden hava zaten geçtiği için sorun yoktur; trafikte ve rölantide hava akışı kalmaz ve motor yavaş yavaş ısınır.',
    surucu:
      'Trafikte hararet yükseliyorsa güvenli yerde durun. Akan trafikte sürmek motoru soğutur; uzun süre rölantide beklemeyin.',
    onarim: 'Fan motoru, rölesi, sigortası ya da sıcaklık sensörü kontrolü ve değişimi.',
    apply(s) {
      s.saglik.radyatorFani = 0;
    },
  },
  {
    id: 'silindir-kapak-contasi',
    ad: 'Silindir kapak contası yandı',
    variants: ICE,
    parts: ['silindir-kapagi', 'motor-blogu', 'genlesme-kabi'],
    aciklama:
      'Blok ile silindir kapağı arasındaki conta 2. ve 3. silindir arasında yandı. Yanma gazı soğutma sistemine, soğutma sıvısı yanma odasına geçer: egzozdan beyaz duman, genleşme kabında kabarcık, sıvı kaybı ve hararet. Bazen yağa su karışır.',
    surucu:
      'Beyaz duman ve sıvı kaybı varsa motoru uzun süre çalıştırmayın; hararet yükselirse hemen durun.',
    onarim:
      'Silindir kapağının sökülüp düzlüğünün kontrolü (gerekirse planya), conta ve kapak cıvatalarının değişimi; yağ ve soğutma sıvısı yenilenir.',
    apply(s) {
      s.ic.contaYanik = true;
    },
  },
  {
    id: 'hava-filtresi-tikali',
    ad: 'Hava filtresi tıkalı',
    variants: ICE,
    parts: ['hava-filtresi-kutusu', 'emme-manifoldu'],
    aciklama:
      'Hava filtresi tozla tıkandı; motor yüksek devirde ve yükte yeterli hava alamaz. Rölantide fark edilmez, yokuşta ve sollamada güç düşer. Dizelde yük altında siyah duman görülür.',
    surucu: 'Acil tehlike yok; filtreyi en kısa sürede değiştirin.',
    onarim: 'Hava filtresi değişimi (bakım kitapçığındaki aralıkta).',
    apply(s) {
      s.saglik.havaFiltresi = 0.5;
    },
  },
  {
    id: 'motor-takozu-koptu',
    ad: 'Motor takozu koptu',
    variants: ICE,
    parts: ['motor-takozu', 'motor-blogu'],
    aciklama:
      'Motoru gövdeye bağlayan kauçuk takozlardan biri yırtıldı. Motor titreşimi kabine geçer; kalkışta ve vites değişiminde "tak" sesi gelir. Uzun vadede egzoz, hortum ve diğer takozlar zorlanır.',
    surucu: 'Acil tehlike yok; sert kalkıştan kaçının, en kısa sürede servise götürün.',
    onarim: 'Takozun değişimi; diğer takozların kontrolü.',
    apply(s) {
      s.baglar.motorTakozu = false;
    },
  },
  {
    id: 'mars-motoru-arizasi',
    ad: 'Marş motoru arızalı',
    variants: ICE,
    parts: ['mars-motoru', 'volan', 'aku'],
    aciklama:
      'Marş motoru (otomatiği ya da kömürleri) çalışmıyor. Anahtar çevrilince tık sesi gelir ya da hiç ses gelmez; akü sağlamsa gösterge ışıkları parlak kalır. Çalışan motoru etkilemez.',
    surucu:
      'Motor çalışıyorsa kapatmadan servise gidin. Manuel vitesli araçlarda itme/çekmeyle çalıştırma yalnızca katalizörü ve trafiği riske atmadan, güvenli yerde yapılmalıdır.',
    onarim: 'Marş motoru onarımı ya da değişimi; kablo bağlantılarının kontrolü.',
    apply(s) {
      s.saglik.marsMotoru = 0;
    },
  },
  {
    id: 'alternator-arizasi',
    ad: 'Alternatör şarj etmiyor',
    variants: ICE,
    parts: ['alternator', 'aku'],
    aciklama:
      'Alternatörün regülatörü ya da diyotları arızalandı; kayış dönse de akım üretilmez. Tüm elektrik aküden çekilir; akü boşaldıkça önce konfor sistemleri, sonra direksiyon desteği ve en sonunda ateşleme/enjeksiyon devre dışı kalır.',
    surucu:
      'Klima, ısıtmalı cam, koltuk ısıtması, radyo gibi yükleri kapatın; motoru durdurmadan doğrudan servise gidin. Motoru kapatırsanız yeniden çalışmayabilir.',
    onarim: 'Alternatör (regülatör/diyot köprüsü) onarımı ya da değişimi; akünün test edilmesi.',
    apply(s) {
      s.saglik.alternator = 0;
    },
  },
  {
    id: 'yanlis-yakit-benzinliye-dizel',
    ad: 'Benzinli araca dizel yakıt kondu',
    variants: PETROL,
    parts: ['yakit-deposu', 'yakit-pompasi', 'benzin-enjektoru', 'buji', 'katalitik-konvertor'],
    aciklama:
      'Depo büyük ölçüde dizel yakıtla dolduruldu. Dizel buji kıvılcımıyla iyi tutuşmaz: hatlardaki benzin bitince tekleme, koyu duman ve güç kaybı başlar, motor durur. Yanmayan yakıt katalizöre zarar verebilir. LPG ile seyir hâlindeyken araç gaz kullandığı için benzine geçene kadar etkilenmez; ancak motor durdurulup yeniden çalıştırıldığında ilk çalıştırma benzinle yapıldığı için yakıt sistemine dizel çekilir.',
    surucu:
      'Fark ettiyseniz kontağı hiç açmayın. Yolda fark ederseniz güvenli yerde durun; depo boşaltılmadan yeniden çalıştırmayın.',
    onarim: 'Deponun ve yakıt hatlarının boşaltılıp temizlenmesi, yakıt filtresi, gerekirse buji değişimi; katalizör kontrolü.',
    apply(s) {
      s.yanlisYakit = 'dizel';
    },
  },
  {
    id: 'yanlis-yakit-dizele-benzin',
    ad: 'Dizel araca benzin kondu',
    variants: ['dizel'],
    parts: ['yakit-deposu', 'dizel-yakit-filtresi', 'yuksek-basinc-pompasi', 'common-rail', 'dizel-enjektoru'],
    aciklama:
      'Depo büyük ölçüde benzinle dolduruldu. Benzin dizelin yağlayıcılığına sahip değildir: yüksek basınç pompası yağlamasız çalışır ve metal aşınma parçacıkları tüm yakıt sistemine dağılabilir. Motor vuruntu yapar, güç kaybeder ve durur.',
    surucu:
      'Fark ettiyseniz kontağı hiç açmayın (yakıt pompası kontakla çalışır). Yolda fark ederseniz hemen güvenli yerde durup motoru kapatın; çekiciyle taşıtın.',
    onarim:
      'Deponun ve hatların boşaltılması, filtre değişimi. Motor çalıştırıldıysa yüksek basınç pompası, rail ve enjektörler kontrol edilir; metal parçacık varsa hepsi değişir.',
    apply(s) {
      s.yanlisYakit = 'benzin';
    },
  },

  // ===================================================================== Benzinli (ve LPG)
  {
    id: 'atesleme-hatasi-tek-silindir',
    ad: 'Tek silindirde ateşleme hatası (tekleme)',
    variants: PETROL,
    parts: ['buji', 'atesleme-bobini', 'katalitik-konvertor'],
    aciklama:
      '1. silindirde yanma olmuyor (aşınmış buji, delinmiş kalem bobin ya da buji kablosu). Motor üç silindirle sarsılarak çalışır. Silindire püskürtülen yakıt yanmadan egzoza gider ve katalizörde yanarak onu aşırı ısıtır; motor beyni bunu algılayınca motor arıza lambası yanıp söner.',
    surucu:
      'Motor arıza lambası yanıp sönüyorsa gazı azaltın, yüksek devir ve yükten kaçının; kısa sürede durup servise başvurun.',
    onarim: 'Buji ve/veya bobinin değişimi; katalizörün kontrolü.',
    apply(s) {
      s.saglik.buji[0] = 0;
    },
  },
  {
    id: 'gaz-kelebegi-kirli',
    ad: 'Gaz kelebeği kirlendi',
    variants: PETROL,
    parts: ['gaz-kelebegi', 'emme-manifoldu'],
    aciklama:
      'Kelebek gövdesinde biriken karbon ve yağ buharı tortusu rölantide geçmesi gereken küçük hava aralığını daralttı. Rölanti düşer ve dalgalanır; durunca ya da klima devreye girince motor stop edebilir. Seyir hâlinde belirgin etkisi olmaz.',
    surucu: 'Acil tehlike yok; servise götürün.',
    onarim: 'Gaz kelebeğinin uygun temizleyiciyle temizlenmesi ve rölanti adaptasyonunun yapılması.',
    apply(s) {
      s.saglik.gazKelebegi = 0.6;
    },
  },
  {
    id: 'buji-bobin-arizasi',
    ad: 'İki silindirde ateşleme bobini arızası (1 ve 4)',
    variants: PETROL,
    parts: ['atesleme-bobini', 'buji', 'katalitik-konvertor'],
    aciklama:
      '1. ve 4. silindirin kalem bobinleri (ya da bu iki bobini süren ateşleme sürücüsü / besleme hattı) devre dışı kaldı; iki silindir birden ateşlemez. Motor iki silindirle zorlukla çalışır, belirgin titrer ve güç yarıya iner. Yanmamış yakıt katalizöre ulaşarak aşırı ısınmaya yol açar. (Atık kıvılcımlı bobin paketli motorlarda ise tek sargı arızası aynı iki silindiri birden keser.)',
    surucu: 'Motor arıza lambası yanıp sönüyorsa sürmeyin; aracı çekiciyle servise taşıtın.',
    onarim: 'Arızalı kalem bobinlerin değişimi; bujilerin, bobin besleme/sürücü hattının ve katalizörün kontrolü.',
    apply(s) {
      s.saglik.buji[0] = 0;
      s.saglik.buji[3] = 0;
    },
  },
  {
    id: 'enjektor-tikali',
    ad: 'Benzin enjektörü tıkalı',
    variants: PETROL,
    parts: ['benzin-enjektoru', 'yakit-rampasi'],
    aciklama:
      '3. silindirin enjektörü kirden dolayı yeterli yakıt püskürtmüyor; o silindirde karışım fakirleşir, yanma zayıflar ve motor sarsılır. LPG modunda gaz ayrı enjektörlerden geldiği için bu silindir normal çalışır.',
    surucu: 'Acil tehlike yok; motor arıza lambası yanıyorsa servise götürün.',
    onarim: 'Enjektörün ultrasonik temizliği ya da değişimi, yakıt filtresinin kontrolü.',
    apply(s) {
      s.saglik.enjektor[2] = 0.6;
    },
  },
  {
    id: 'lambda-sondasi-arizasi',
    ad: 'Lambda sondası arızalandı',
    variants: PETROL,
    parts: ['lambda-sondasi', 'egzoz-manifoldu', 'katalitik-konvertor'],
    aciklama:
      'Egzozdaki oksijeni ölçen ön sonda sinyal vermiyor. Motor beyni karışımı ölçerek ayarlayamaz, güvenli tarafta kalıp hafif zengin karışımla çalışır: yakıt tüketimi artar, emisyon yükselir; uzun vadede katalizör zarar görebilir.',
    surucu: 'Acil tehlike yok; en kısa sürede servise götürün.',
    onarim: 'Lambda sondasının (ve gerekiyorsa kablo/soketinin) değişimi.',
    apply(s) {
      s.saglik.lambda = 0;
    },
  },
  {
    id: 'katalizor-tikali',
    ad: 'Katalitik konvertör tıkalı',
    variants: PETROL,
    parts: ['katalitik-konvertor', 'egzoz-manifoldu', 'egzoz-hatti'],
    aciklama:
      'Katalizörün petek yapısı erimiş ya da tıkanmış; egzoz gazı çıkamaz. Rölantide fark edilmez ama devir ve yük arttıkça motor nefessiz kalır, araç hızlanamaz. Alt gövdede aşırı ısı ve çürük yumurta kokusu olabilir.',
    surucu: 'Yüksek yükten kaçının; aracın altında aşırı ısı varsa kuru ot üzerinde park etmeyin. Servise götürün.',
    onarim: 'Katalizör değişimi ve onu bozan nedenin (tekleme, yağ yakma) giderilmesi.',
    apply(s) {
      s.saglik.katalizorAkis = 0.4;
    },
  },

  // ===================================================================== Dizel
  {
    id: 'kizdirma-bujisi-arizasi',
    ad: 'Kızdırma bujileri/rölesi arızalı',
    variants: ['dizel'],
    parts: ['kizdirma-bujisi', 'motor-kontrol-unitesi'],
    aciklama:
      'Kızdırma rölesi arızalandı; soğuk motorda yanma odasını ısıtan bujiler kızmıyor. Ilık havada motor biraz uzun marşla ve ilk saniyelerde beyaz dumanla çalışır; 0 °C altında zor çalışır ya da hiç çalışmaz. Sıcak motorda belirti yoktur.',
    surucu: 'Acil tehlike yok; soğuk havalar gelmeden onartın. Marşa 10 saniyeden uzun basmayın.',
    onarim: 'Kızdırma bujilerinin ölçülmesi; arızalı bujinin ya da kızdırma rölesinin/kontrol ünitesinin değişimi.',
    apply(s) {
      s.saglik.kizdirma = 0;
    },
  },
  {
    id: 'dizel-enjektor-kacagi',
    ad: 'Dizel enjektörü kaçırıyor',
    variants: ['dizel'],
    parts: ['dizel-enjektoru', 'common-rail'],
    aciklama:
      '2. silindirin enjektör ucu tam kapanmıyor ve yakıt damlatıyor. O silindire fazla yakıt gider: düzensiz rölanti, vuruntu, siyah duman. Uzun süre böyle çalışmak piston tepesinde yanmaya yol açabilir. Geri dönüş kaçağı büyükse rail basıncı oluşmaz ve motor çalışmayabilir.',
    surucu: 'Siyah duman ve vuruntu varsa yükten kaçının; en kısa sürede servise götürün.',
    onarim: 'Enjektör testi (geri dönüş ve püskürtme), arızalı enjektörün onarımı ya da değişimi, kodlanması.',
    apply(s) {
      s.saglik.dizelEnjektorKacak[1] = 1;
    },
  },
  {
    id: 'turbo-arizasi',
    ad: 'Turbo arızalandı (yağ kaçırıyor)',
    variants: ['dizel'],
    parts: ['turbosarj', 'intercooler', 'emme-manifoldu'],
    aciklama:
      'Turbo mili keçeleri aşındı: türbin yeterli basınç üretmiyor ve yağ emme tarafına kaçıyor. Motor güç kaybeder (koruma modu), egzozdan mavi duman çıkar. Yük altında emmeye kaçan yağ fazlaysa dizel motor bu yağı yakıt gibi yakar ve kendi kendine devirlenir; kontak kapatmak bunu durdurmaz (kontrolsüz devirlenme).',
    surucu:
      'Kontrolsüz devirlenmede: yalnızca manuel vitesli araçlarda en yüksek viteste frene sonuna kadar basıp debriyajı bırakarak motoru boğmayı deneyebilirsiniz; otomatik şanzımanlı araçta motor bu şekilde boğulamaz. Motor durmuyorsa ya da araç otomatikse güvenli şekilde durun, kaputu açmayın, motorun yanına yaklaşmayın; araçtan uzaklaşıp 112\'yi arayın. Mavi duman ve güç kaybında yükten kaçınıp servise gidin.',
    onarim:
      'Turbo değişimi; yağ besleme/dönüş hatları ve intercooler temizliği. Kontrolsüz devirlenme yaşandıysa motor iç aksamı (yataklar, pistonlar) kontrol edilir.',
    apply(s) {
      s.saglik.turbo = 0.3;
      s.saglik.turboYagKacagi = true;
    },
  },
  {
    id: 'dpf-tikali',
    ad: 'Partikül filtresi (DPF) doldu',
    variants: ['dizel'],
    parts: ['dpf', 'dizel-oksidasyon-katalizoru', 'egzoz-hatti'],
    aciklama:
      'Egzozdaki isi tutan filtre, kısa şehir içi yolculuklarda yakılamadığı için doldu. Filtre ancak sıcak egzozla (otoyolda sabit devirde) temizlenir. Doluluk çok artarsa motor koruma moduna geçer; yakılamayacak kadar dolarsa servis gerekir.',
    surucu:
      'DPF lambası yandığında uygunsa 15–20 dakika otoyolda sabit devirde (yaklaşık 2500 d/dk) sürün. Lamba sönmezse ya da motor arıza lambası da yanarsa servise gidin.',
    onarim: 'Servis rejenerasyonu, gerekirse filtre temizliği/değişimi; dolmaya yol açan nedenin (EGR, enjektör, kısa yol) giderilmesi.',
    apply(s) {
      s.dpfDoluluk = Math.max(s.dpfDoluluk, 0.85);
    },
  },
  {
    id: 'egr-takili-kaldi',
    ad: 'EGR valfi açık takılı kaldı',
    variants: ['dizel'],
    parts: ['egr-valfi', 'emme-manifoldu'],
    aciklama:
      'Egzoz gazının bir kısmını emmeye geri veren valf isten dolayı açık kaldı. Silindire taze hava yerine egzoz gazı girer: düzensiz rölanti, yük altında siyah duman ve güç kaybı. Daha çok is oluştuğundan DPF daha çabuk dolar.',
    surucu: 'Acil tehlike yok; motor arıza lambası yanıyorsa servise götürün.',
    onarim: 'EGR valfinin temizliği ya da değişimi, emme manifoldundaki isin temizlenmesi.',
    apply(s) {
      s.saglik.egr = 'acik';
    },
  },
  {
    id: 'adblue-bitti',
    ad: 'AdBlue bitti',
    variants: ['dizel'],
    parts: ['adblue-deposu', 'adblue-dozaj-unitesi', 'scr-katalizoru'],
    aciklama:
      'Azot oksitleri SCR katalizöründe azaltan üre çözeltisi (AdBlue) bitti. Euro 6 dizel otomobillerde yasal gereklilik olarak motor çalışırken durmaz ama kapatıldıktan sonra AdBlue eklenmeden yeniden çalıştırılamaz. Uyarılar genelde birkaç bin km önceden başlar.',
    surucu: 'AdBlue temin edebileceğiniz bir yere ulaşmadan motoru kapatmayın; durup motoru kapattıktan sonra en az birkaç litre AdBlue doldurun. Uyarıları erken dikkate alın.',
    onarim: 'AdBlue doldurma; uyarı sönmezse seviye sensörü ve dozaj ünitesinin kontrolü.',
    apply(s) {
      s.adblueSeviyesi = 0;
    },
  },
  {
    id: 'yakit-filtresinde-su',
    ad: 'Yakıt filtresinde su birikti',
    variants: ['dizel'],
    parts: ['dizel-yakit-filtresi', 'yuksek-basinc-pompasi', 'dizel-enjektoru'],
    aciklama:
      'Dizel yakıt filtresinin su ayırıcı haznesi doldu; su yüksek basınç pompasına ve enjektörlere ulaşıyor. Motor düzensiz çalışır, güç kaybeder; su pompayı ve enjektörleri aşındırır ve paslandırır. Bazı araçlarda "yakıtta su" uyarısı yanar.',
    surucu: 'Yükten kaçının ve en kısa sürede filtredeki suyu boşaltın ya da filtreyi değiştirin.',
    onarim: 'Filtre suyunun boşaltılması/filtre değişimi; yakıt kalitesi şüpheliyse deponun temizlenmesi; pompa ve enjektör kontrolü.',
    apply(s) {
      s.yakittaSu = true;
    },
  },

  // ===================================================================== LPG
  {
    id: 'reduktor-donmasi',
    ad: 'Redüktör ısıtması yetersiz (donma)',
    variants: ['lpg'],
    parts: ['lpg-reduktoru', 'radyator-hortumlari', 'lpg-beyni'],
    aciklama:
      'Sıvı LPG redüktörde gaza dönüşürken çevresini soğutur; bu yüzden redüktör motorun sıcak suyuyla ısıtılır. Isıtma hortumu tıkandığı ya da havası kaldığı için redüktör soğuyor; yükte buz tutar, gaz akışı azalır, güç düşer ve LPG beyni benzine geçer.',
    surucu: 'Tehlike yok; benzinle devam edebilirsiniz. Servise götürün.',
    onarim: 'Redüktör ısıtma hortumlarının ve soğutma sıvısının kontrolü, havasının alınması; gerekirse redüktör bakımı.',
    apply(s) {
      s.baglar.reduktorIsitma = false;
    },
  },
  {
    id: 'multivalf-arizasi',
    ad: 'Multivalf arızalı',
    variants: ['lpg'],
    parts: ['multivalf', 'lpg-tanki', 'lpg-beyni'],
    aciklama:
      'Tanktaki çok işlevli valfin çıkış solenoidi açılmıyor; gaz motora gelmez ve LPG beyni benzine geçer. Multivalfteki dolum sınırlayıcı (%80) da arızalanırsa tank aşırı doldurulabilir; genleşme payı kalmadığından bu tehlikelidir.',
    surucu: 'Benzinle devam edebilirsiniz. Dolumda tank %80\'i geçiyorsa LPG kullanmayın ve servise götürün.',
    onarim: 'Multivalfin (solenoid, dolum sınırlayıcı, seviye göstergesi) kontrolü ve değişimi; yetkili LPG servisinde.',
    apply(s) {
      s.baglar.multivalf = false;
    },
  },
  {
    id: 'lpg-enjektor-kirli',
    ad: 'LPG enjektörleri kirli',
    variants: ['lpg'],
    parts: ['lpg-enjektor-rampasi', 'lpg-beyni'],
    aciklama:
      'Gazla gelen yağlı tortu LPG enjektörlerinde birikti; 4. silindirin enjektörü yapışıp az gaz veriyor. Gazda rölanti düzensizleşir, tekleme olur; benzinde motor normal çalışır.',
    surucu: 'Acil tehlike yok; servise götürün. Bu arada benzinde kullanabilirsiniz.',
    onarim: 'LPG enjektörlerinin temizliği ya da değişimi, gaz filtrelerinin değişimi, ayar.',
    apply(s) {
      s.saglik.lpgEnjektor[3] = 0.4;
    },
  },
  {
    id: 'lpg-gaz-kacagi',
    ad: 'LPG gaz kaçağı',
    variants: ['lpg'],
    parts: ['lpg-hatti', 'multivalf', 'lpg-tanki'],
    aciklama:
      'LPG hattının bir bağlantısından gaz kaçıyor. LPG\'ye kokusu kolay fark edilsin diye koku maddesi katılır. Gaz havadan ağırdır, alçak yerlerde (çukur, kapalı otopark) birikir; bir kıvılcımla tutuşabilir.',
    surucu:
      'Motoru durdurun, kontağı kapatın. Sigara içmeyin, ateş yakmayın, elektrikli düğmelere dokunmayın. Güvenliyse tank üzerindeki vanayı kapatın, kapıları açıp havalandırın ve araçtan uzaklaşın; 112\'yi arayın. Kapalı otoparka girmeyin.',
    onarim: 'Kaçak noktasının köpükle/dedektörle bulunması, bağlantı ya da hat değişimi; yetkili LPG servisinde sızdırmazlık testi.',
    apply(s) {
      s.ic.gazKacagi = true;
    },
  },

  // ===================================================================== Elektrikli
  {
    id: 'batarya-asiri-isinma',
    ad: 'Batarya hücresi aşırı ısınıyor',
    variants: ['ev'],
    parts: ['batarya-modulleri', 'batarya-paketi', 'bms'],
    aciklama:
      'Bir hücrede iç kısa devre oluştu; hücre soğutmadan bağımsız olarak ısınıyor. Batarya yönetim sistemi (BMS) anormal ısınmayı görünce uyarır ve yüksek gerilimi keser. Isınma sürerse komşu hücrelere yayılan termal kaçak başlayabilir: duman, tıslama, tatlımsı koku belirtidir.',
    surucu:
      'Güvenli yerde hemen durun, aracı kapatın ve herkesle birlikte araçtan çıkın. Araçtan en az 15–20 m uzaklaşın ve 112\'yi arayıp elektrikli araç olduğunu söyleyin. Araca geri dönmeyin.',
    onarim: 'Yetkili serviste batarya paketinin incelenmesi; arızalı modülün ya da paketin değişimi. Araç bir süre gözlem altında, açık alanda bekletilir.',
    apply(s) {
      s.saglik.hucreKisaDevre = true;
    },
  },
  {
    id: 'yuksek-gerilim-izolasyon-hatasi',
    ad: 'Yüksek gerilim izolasyon hatası',
    variants: ['ev'],
    parts: ['yuksek-gerilim-kablolari', 'batarya-paketi', 'bms'],
    aciklama:
      'Yüksek gerilim devresi ile araç gövdesi arasındaki yalıtım direnci sınırın altına düştü (hasarlı kablo kılıfı ya da nem). Devre gövdeden yalıtılmış olduğu için tek bir hata hemen çarpılma yaratmaz; izleme sistemi uyarır. Çoğu araç sürüşe devam ettirir ama kapattıktan sonra yüksek gerilimi yeniden devreye almaz.',
    surucu:
      'Turuncu kablolara ve parçalara dokunmayın; aracı yıkatmayın. Güvenli yerde durun ve yetkili servisi arayın; araç çekiciyle taşınmalıdır.',
    onarim: 'Yalıtım ölçümüyle hatalı bölümün bulunması; kablo, konnektör ya da bileşen değişimi (yüksek gerilim yetkili teknisyen).',
    apply(s) {
      s.izolasyon = Math.min(s.izolasyon, 20);
    },
  },
  {
    id: 'invertor-arizasi',
    ad: 'İnvertör arızalandı',
    variants: ['ev'],
    parts: ['invertor', 'elektrik-motoru'],
    aciklama:
      'Bataryanın doğru akımını motor için üç fazlı alternatif akıma çeviren invertörün güç yarı iletkenleri arızalandı. Motor tork üretemez; araç çekiş gücünü kaybeder ve yavaşlayarak durur. Direksiyon ve frenler çalışmaya devam eder.',
    surucu: 'Dörtlüleri yakın, aracı güvenli şekilde yol kenarına bırakın; çekici çağırın.',
    onarim: 'İnvertörün (ya da güç modülünün) değişimi, soğutma devresinin kontrolü.',
    apply(s) {
      s.saglik.invertor = 0;
    },
  },
  {
    id: 'batarya-sogutma-pompasi-arizasi',
    ad: 'Batarya soğutma pompası arızalı',
    variants: ['ev'],
    parts: ['elektrikli-su-pompasi', 'batarya-sogutma-plakasi', 'batarya-paketi'],
    aciklama:
      'Batarya soğutma plakalarında sıvıyı dolaştıran elektrikli pompa çalışmıyor. Sistem arızayı hemen bildirir. Batarya ısıl kütlesi büyük olduğundan sıcaklık yavaş yükselir; sınır aşılınca BMS gücü ve hızlı şarjı kısar.',
    surucu: 'Sakin sürün, hızlı şarjdan kaçının; en kısa sürede servise götürün.',
    onarim: 'Elektrikli su pompasının (ve sigorta/rölesinin) değişimi, soğutma devresinin havasının alınması.',
    apply(s) {
      s.saglik.bataryaSogutma = 0;
    },
  },
  {
    id: 'sarj-soketi-arizasi',
    ad: 'Şarj soketi arızalı',
    variants: ['ev'],
    parts: ['sarj-soketi', 'yuksek-gerilim-kablolari'],
    aciklama:
      'Şarj soketinin iletişim pimi ya da kilit mekanizması arızalı. Sürüşü etkilemez; kablo takıldığında şarj başlamaz ya da yarıda kesilir, kilit kabloyu bırakmayabilir.',
    surucu:
      'Soket ya da kablo ısınmış, kararmış veya yanık kokuyorsa kabloyu zorlamayın; istasyonu durdurup servis çağırın.',
    onarim: 'Şarj soketinin ve kilit aktüatörünün kontrolü/değişimi; pim ve kontakların temizliği.',
    apply(s) {
      s.saglik.sarjSoketi = 0;
    },
  },

  // ===================================================================== Ortak (tüm türler)
  {
    id: 'aku-bitti',
    ad: '12 V akü bitti',
    variants: ALL,
    parts: ['aku'],
    aciklama:
      '12 V akünün şarjı neredeyse tükendi. İçten yanmalı araçta marş motoru krankı çeviremez; elektrikli araçta 12 V, yüksek gerilim kontaktörlerini kapatan ve beyinleri açan kaynaktır, bu yüzden araç READY olmaz. Çalışan araçta alternatör (elektrikli araçta DC-DC dönüştürücü) elektriği sağlamaya devam eder.',
    surucu:
      'Takviye kablosu ya da akü takviye cihazıyla çalıştırın (elektrikli araçta yalnızca 12 V aküye). Çalışırken motoru ya da aracı kapatmayın; akünün test edilmesini sağlayın.',
    onarim: 'Akünün şarj edilip test edilmesi, gerekiyorsa değişimi; şarj sistemi ve kaçak akım kontrolü.',
    apply(s) {
      s.akuSoC = Math.min(s.akuSoC, 0.05);
      if (!s.motorCalisiyor && !s.hvHazir) s.akuGerilimi = akuAcikDevre(s.akuSoC);
    },
  },
  {
    id: 'kacak-akim',
    ad: 'Kaçak akım var',
    variants: ALL,
    parts: ['aku', 'kablo-demeti', 'sigorta-kutusu'],
    aciklama:
      `Araç kapandıktan sonra uykuya geçmeyen bir modül ya da sönmeyen bir lamba yaklaşık ${KACAK_AKIM_A} A çekiyor (normalde ~0,03 A). Araç çalışırken alternatör (elektrikli araçta DC-DC dönüştürücü) bunu karşılar; sorun araç park edilince ortaya çıkar. "Kapalı" koşulunda aracın yaklaşık ${PARK_SAATI_KACAK / 24} gün park edildiği varsayılır. Bazı elektrikli araçlar 12 V aküyü park hâlinde yüksek gerilimden takviye eder.`,
    surucu: 'Akü takviyesiyle çalıştırın; kaçağın kaynağı bulunana kadar aracı uzun süre park etmeyin.',
    onarim: 'Sigorta sigorta akım ölçümüyle kaçağın bulunması (modül, lamba, aksesuar); akünün test edilmesi.',
    apply(s) {
      s.ic.kacakAkim = KACAK_AKIM_A;
      if (s.condition === 'kapali' && !s.kontak && s.t === 0) {
        const harcanan = (KACAK_AKIM_A * PARK_SAATI_KACAK) / ARAC.aku.kapasiteAh;
        s.akuSoC = Math.max(0, s.akuSoC - harcanan);
        s.akuGerilimi = akuAcikDevre(s.akuSoC);
      }
    },
  },
  {
    id: 'fren-hidrolik-kacagi',
    ad: 'Fren hidroliği kaçırıyor',
    variants: ALL,
    parts: ['fren-hatlari', 'fren-ana-merkezi', 'on-kaliper'],
    aciklama:
      'Bir fren hattı bağlantısından hidrolik sızıyor; frene her basışta biraz daha kaybolur. Seviye düşünce kırmızı fren lambası yanar. Fren sistemi çapraz iki devrelidir: bir devre boşalınca pedal derine iner ve fren mesafesi belirgin uzar, ama diğer devre aracı yavaşlatmaya devam eder.',
    surucu: 'Fren lambası yanarsa güvenli yerde durun; pedal yumuşak ya da derinse aracı kullanmayın, çekiciyle taşıtın.',
    onarim: 'Kaçak noktasının (hat, rakor, kaliper keçesi) onarımı, hidroliğin yenilenmesi ve havasının alınması.',
    apply(s) {
      s.frenHidroligi = Math.min(s.frenHidroligi, 0.7);
    },
  },
  {
    id: 'fren-balatasi-bitti',
    ad: 'Fren balataları bitti',
    variants: ALL,
    parts: ['fren-balatasi', 'on-fren-diski', 'on-kaliper'],
    aciklama:
      'Ön balataların sürtünme malzemesi aşınma sınırına geldi; aşınma uyarı sacı diske sürtüp ötmeye başlar. Böyle sürmeye devam edilirse balatanın metal sırtı diski çizer ve fren gücü azalır. Aşınma sensörlü araçlarda göstergede balata uyarısı da yanar.',
    surucu: 'Fren sesi metalik sürtünmeye döndüyse aracı kullanmayın; balataları hemen değiştirin.',
    onarim: 'Balata değişimi; disk çizildiyse ya da sınır kalınlığın altındaysa disk değişimi.',
    apply(s) {
      s.saglik.frenBalatasi = 0.05;
    },
  },
  {
    id: 'abs-sensoru-arizasi',
    ad: 'ABS sensörü arızalı',
    variants: ALL,
    parts: ['abs-sensoru', 'abs-unitesi'],
    aciklama:
      'Sol ön teker hız sensörü sinyal vermiyor. ABS (ve genelde ESP) devre dışı kalır, sarı lamba yanar. Normal fren çalışır; ancak sert frende tekerler kilitlenebilir ve direksiyon hâkimiyeti azalabilir.',
    surucu: 'Takip mesafesini artırın, ıslak/kaygan yolda sert frenden kaçının; servise götürün.',
    onarim: 'Sensör, kablo ve teker göbeğindeki manyetik halkanın kontrolü; sensör değişimi.',
    apply(s) {
      s.saglik.absSensoru = 0;
    },
  },
  {
    id: 'rot-basi-boslugu',
    ad: 'Rot başında boşluk',
    variants: ALL,
    parts: ['rot', 'kremayer', 'teker-gobegi'],
    aciklama:
      'Kremayeri tekerleğe bağlayan rot başının mafsalı aşındı ve boşluk yaptı. Direksiyonda boşluk ve tıkırtı, araçta yol tutuşunda kararsızlık ve düzensiz lastik aşınması görülür. Boşluk ilerlerse mafsal ayrılabilir ve direksiyon kontrolü kaybolur.',
    surucu: 'Hızı düşürün, ani manevradan kaçının ve en kısa sürede servise gidin.',
    onarim: 'Rot başı değişimi ve ön düzen (rot ayarı).',
    apply(s) {
      s.saglik.rot = 0.4;
    },
  },
  {
    id: 'amortisor-yag-kacirmasi',
    ad: 'Amortisör yağ kaçırıyor',
    variants: ALL,
    parts: ['on-amortisor', 'arka-amortisor'],
    aciklama:
      'Sol ön amortisörün keçesi yağ kaçırıyor; sönümleme azaldı. Araç tümseklerden sonra salınır, virajda yalpalar; bozuk yolda teker yerden kesilip fren mesafesi uzayabilir.',
    surucu: 'Bozuk yolda ve virajda hızı düşürün; servise götürün. Amortisörler aks başına çift değişir.',
    onarim: 'Amortisörlerin aks başına çift olarak değişimi, gerekirse takoz ve toz körüğü.',
    apply(s) {
      s.saglik.amortisor = 0.4;
    },
  },
  {
    id: 'lastik-patlamasi',
    ad: 'Lastik patladı',
    variants: ALL,
    parts: ['lastik', 'teker-gobegi'],
    aciklama:
      'Sağ ön lastik aniden hava kaybetti. Araç patlak tarafa çeker; yüksek hızda direksiyon hâkimiyeti zorlaşır. Lastik basıncı izleme sistemi (yeni araçlarda zorunlu) uyarı verir.',
    surucu:
      'Direksiyonu iki elle sıkı tutun, ani fren yapmayın; gazı yavaşça bırakıp aracı yavaşlatın ve güvenli bir yere çekin. Dörtlüleri yakın, yelek giyin, üçgeni koyun.',
    onarim: 'Lastik değişimi (jant hasarı varsa jant); stepne ya da tamir kitiyle yalnızca kısa mesafe.',
    apply(s) {
      s.saglik.lastik = 0;
    },
  },
  {
    id: 'teker-rulmani-arizasi',
    ad: 'Teker rulmanı arızalı',
    variants: ALL,
    parts: ['teker-gobegi', 'abs-sensoru'],
    aciklama:
      'Sol ön teker rulmanı aşındı. Hızla artan uğultu sesi çıkar; ses virajda bir yöne dönerken artar, diğerinde azalır. Boşluk büyürse ABS sensörünün sinyali bozulabilir. İhmal edilirse rulman ısınır ve sıkışabilir.',
    surucu: 'Uğultu belirginse uzun yola çıkmayın; en kısa sürede servise götürün.',
    onarim: 'Teker rulmanının (çoğu araçta göbekle birlikte) değişimi.',
    apply(s) {
      s.saglik.tekerRulmani = 0.4;
    },
  },
];

/** Birbiriyle çelişen ya da aynı bileşeni çelişkili biçimde değiştiren arıza çiftleri. */
const CONFLICT_PAIRS = [
  ['termostat-kapali-kaldi', 'termostat-acik-kaldi'],
  ['yanlis-yakit-benzinliye-dizel', 'yanlis-yakit-dizele-benzin'],
  ['atesleme-hatasi-tek-silindir', 'buji-bobin-arizasi'],
];

export const FAULTS = Object.freeze(
  RAW_FAULTS.map((f) =>
    Object.freeze({
      ...f,
      conflicts: Object.freeze(
        CONFLICT_PAIRS.filter((p) => p.includes(f.id)).map((p) => p.find((x) => x !== f.id)),
      ),
    }),
  ),
);

const BY_ID = new Map(FAULTS.map((f) => [f.id, f]));

/** Kimliğe göre arıza (yoksa undefined). */
export function getFault(id) {
  return BY_ID.get(id);
}

/** Bu türe uygulanabilen arızalar. */
export function faultsFor(variant) {
  return FAULTS.filter((f) => f.variants.includes(variant));
}

/** Bu arızayla birlikte seçilemeyen arıza kimlikleri. */
export function conflictsWith(id) {
  return BY_ID.get(id)?.conflicts ?? [];
}
