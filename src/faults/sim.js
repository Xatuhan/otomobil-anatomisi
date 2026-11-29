/**
 * Arıza Laboratuvarı benzetim çekirdeği (saf JS; DOM ve three yok).
 *
 * Sabit adımlı, belirlenimci bir neden-sonuç modeli: arızalar yalnızca bağları ve bileşen
 * sağlığını bozar (catalog.js); lambalar, hararet, durma ve hasar burada kurallardan çıkar.
 * Sürücü hiçbir müdahalede bulunmaz (uyarıları görmezden gelir). Sayılar tipik ve
 * yaklaşıktır; gerçek araçlar arasında belirgin farklar olur.
 */
import {
  ARAC, CONDITIONS, CONDITION_LABELS, YUK, KONTAK_ANI, MARS_ANI, LAMBA_TESTI, LAMBALAR,
  HASARLAR, clamp, akuAcikDevre, akuIcDirenc, isPetrol, createState, yagBasinciHesapla,
} from './state.js';
import { FAULTS, getFault, faultsFor, conflictsWith } from './catalog.js';

export { CONDITIONS, CONDITION_LABELS, FAULTS, faultsFor, conflictsWith };

const HORIZON = 3600; // s, benzetimin iç üst sınırı
const MAX_SUB = 1; // s, iç alt adım
const MAX_FAULTS = 3;
const VARIANTS = ['benzin', 'dizel', 'lpg', 'ev'];
const KIND_RANK = { tehlike: 90, durma: 70, lambaK: 65, calismaz: 60, hasar: 55, lambaS: 40, gosterge: 30 };
const LAMP = Object.fromEntries(LAMBALAR.map((l) => [l.id, l]));
const EV_ISIL_KATSAYI = 0.07; // paket ısınması ≈ çekiş gücünün %7'si (tipik)
const mean = (a) => a.reduce((p, c) => p + c, 0) / a.length;

const HASAR_METIN = {
  supap: 'Supaplar eğildi: açık kalan supaplara pistonlar çarptı.',
  biyel: 'Biyel kolu eğildi: piston su ya da aşırı devir yüzünden zorlandı.',
  yatak: 'Yağsız çalışma krank/biyel yataklarını aşındırdı.',
  'motor-sarma': 'Motor sardı: piston ya da yataklar kaynayıp krank mili kilitlendi.',
  katalizor: 'Yanmamış yakıt katalizörü aşırı ısıtıp petek yapısını eritti.',
  'silindir-kapak-contasi': 'Aşırı ısınma silindir kapak contasını yaktı.',
  'yuksek-basinc-pompasi': 'Yağlayıcılığı yetersiz ya da sulu yakıt yüksek basınç pompasını aşındırdı.',
  'fren-diski': 'Balatanın metal sırtı fren diskini çizdi.',
  'batarya-modulu': 'Batarya modülü ısıl olarak hasar gördü.',
};

/** Arıza girdisini (at, id) sırasına koyar; seçim sırasına bağlı sonuç çıkmaz. */
function normalizeFaults(variant, list) {
  if (!Array.isArray(list)) throw new TypeError('faults bir dizi olmalı.');
  if (list.length > MAX_FAULTS) throw new RangeError(`En fazla ${MAX_FAULTS} arıza birlikte seçilebilir.`);
  const out = list.map((e) => {
    const id = e?.id;
    const at = e?.at ?? 0;
    const f = getFault(id);
    if (!f) throw new Error(`Bilinmeyen arıza: "${id}".`);
    if (!f.variants.includes(variant)) {
      throw new Error(`"${f.ad}" (${id}) bu araç türüne (${variant}) uygulanamaz.`);
    }
    if (!Number.isFinite(at) || at < 0) throw new RangeError(`"${id}" için başlama anı geçersiz.`);
    return { f, at, done: false };
  });
  const ids = new Set();
  for (const a of out) {
    if (ids.has(a.f.id)) throw new Error(`"${a.f.ad}" iki kez seçilemez.`);
    ids.add(a.f.id);
  }
  for (const a of out) {
    for (const c of a.f.conflicts) {
      if (ids.has(c)) {
        throw new Error(`"${a.f.ad}" ile "${getFault(c).ad}" birbiriyle çeliştiği için birlikte seçilemez.`);
      }
    }
  }
  out.sort((p, q) => p.at - q.at || (p.f.id < q.f.id ? -1 : p.f.id > q.f.id ? 1 : 0));
  return out;
}

export function createSim(opts = {}) {
  const { variant, condition } = opts;
  if (!VARIANTS.includes(variant)) throw new Error(`Bilinmeyen araç türü: ${variant}`);
  if (!CONDITIONS.includes(condition)) throw new Error(`Bilinmeyen koşul: ${condition}`);
  const faults = normalizeFaults(variant, opts.faults ?? []);

  const ev = variant === 'ev';
  const ice = !ev;
  const petrol = isPetrol(variant);
  const diesel = variant === 'dizel';
  const E = ARAC.ev;
  const s = createState(variant, condition);
  if (condition === 'kontak') s.kontak = true;
  if (ev && s.hvHazir) s.akuGerilimi = 13.8;

  const x = {
    eff: CALISAN_ILK(condition), // etkin sürüş koşulu (null = çalışmıyor)
    keyOn: condition !== 'kapali',
    cranked: false,
    crankStart: -1,
    crankEnd: null,
    crank: null,
    dur: {},
    once: new Set(),
    visible: new Map(),
    seq: 0,
    lastEventT: 0,
    yagLit: false,
    hararetLit: false,
    dpfLit: false,
    lampEvented: new Set(),
    supply: 0,
    hucreQ: 0.05,
    kacak: false,
    hvKesildi: false,
    kizdirmaBeyazBitis: -1,
  };
  let out = [];

  function CALISAN_ILK(c) {
    return c === 'rolanti' || c === 'sehir' || c === 'otoyol' ? c : null;
  }

  // ------------------------------------------------------------------ yardımcılar
  function emit(kind, id, text, parts = [], marks = [], rank = null, t = s.t) {
    out.push({ t, kind, id, text, parts: [...parts] });
    x.lastEventT = t;
    if (marks.length) {
      const r = rank ?? KIND_RANK[kind] ?? 0;
      for (const m of marks) x.visible.set(m, { r, n: ++x.seq });
    }
  }
  const once = (k) => (x.once.has(k) ? false : (x.once.add(k), true));
  const since = (k, c, h) => (x.dur[k] = c ? (x.dur[k] ?? 0) + h : 0);
  const active = (id) => faults.some((a) => a.done && a.f.id === id);

  function hasar(id, marks = []) {
    if (s.hasarlar.has(id)) return;
    s.hasarlar.add(id);
    emit('hasar', id, `${HASARLAR[id].ad}. ${HASAR_METIN[id] ?? ''}`, HASARLAR[id].parts, marks);
  }

  function motorDur(id, text, parts, marks, kind = 'durma') {
    s.motorCalisiyor = false;
    s.devir = 0;
    s.guc = 0;
    s.titresim = 0;
    s.duman = null;
    s.ic.fanAcik = false;
    s.ic.asama = 'durdu';
    emit(kind, id, text, parts, marks);
  }

  // ------------------------------------------------------------------ çalıştırma düzeni (kapalı)
  function sequence() {
    if (condition !== 'kapali') return;
    if (!x.keyOn && s.t >= KONTAK_ANI) {
      x.keyOn = true;
      s.kontak = true;
      s.ic.asama = 'kontak';
      s.ic.testBitis = s.t + LAMBA_TESTI;
    }
    if (x.keyOn && !x.cranked && s.t >= MARS_ANI) {
      x.cranked = true;
      beginStart();
    }
    if (x.crankEnd != null && s.t >= x.crankEnd) finishStart();
  }

  function beginStart() {
    x.crankStart = s.t;
    s.ic.asama = 'mars';
    let fail = null;
    let dur = 3;
    if (ice) {
      const amps = diesel ? ARAC.akim.marsDizel : ARAC.akim.marsBenzin;
      const v = akuAcikDevre(s.akuSoC) - amps * akuIcDirenc(s.akuSoC);
      x.vCrank = v;
      if (s.saglik.marsMotoru <= 0) {
        fail = ['mars-motoru', 'Marş motoru çalışmıyor: anahtar çevrilince tık sesi gelir ya da hiç ses gelmez; motor çalışmaz.', ['mars-motoru', 'aku'], ['mars-motoru-arizasi']];
      } else if (v < ARAC.aku.marsTik) {
        fail = ['aku', 'Akü çok zayıf: marş motoru krankı çeviremez, yalnızca tık sesi gelir; motor çalışmaz.', ['aku', 'mars-motoru'], ['aku-bitti', 'kacak-akim']];
      } else if (v < ARAC.aku.marsYeterli) {
        fail = ['aku', 'Akü zayıf: marş yavaş ve güçsüz dönüyor, motor çalışmaz.', ['aku', 'mars-motoru'], ['aku-bitti', 'kacak-akim']];
      } else if (s.silindirdeSu) {
        fail = ['hidrolik-kilit', 'Silindirde su var: su sıkıştırılamadığı için piston üst noktaya çıkamıyor, krank dönmüyor ya da hemen takılıyor; motor çalışmaz. Marşa tekrar basmak biyel kolunu eğebilir.', ['motor-blogu', 'hava-filtresi-kutusu', 'emme-manifoldu'], ['motora-su-girdi']];
      } else if (!s.baglar.krankSerbest) {
        fail = ['motor-kilitli', 'Krank mili kilitli.', ['motor-blogu'], []];
      } else if (!s.baglar.triger) {
        fail = ['triger', 'Triger kayışı kopuk: krank dönüyor ama supaplar hareket etmediği için sıkıştırma ve yanma olmuyor, motor çalışmaz. Kayış park halinde koptuğundan bu marşta hasar oluşmadı; yine de kam konumuna göre bazı supaplar açık kalmış olabilir, tekrar tekrar marşa basmak supap eğebilir.', ['triger-kayisi', 'triger-kapagi', 'silindir-kapagi'], ['triger-kayisi-koptu']];
      } else if (diesel && s.adblueSeviyesi <= 0) {
        fail = ['adblue', 'AdBlue bitti ve geri sayım doldu: araç AdBlue eklenmeden yeniden çalıştırılmıyor.', ['adblue-deposu', 'adblue-dozaj-unitesi', 'scr-katalizoru'], ['adblue-bitti']];
      } else {
        dur = diesel ? 1.5 : 1;
        if (diesel && s.saglik.kizdirma <= 0) {
          dur = 4;
          x.kizdirmaBeyazBitis = s.t + dur + 10;
        }
        x.crank = 'ok';
      }
    } else {
      const v = akuAcikDevre(s.akuSoC) - ARAC.akim.evHazirlik * akuIcDirenc(s.akuSoC);
      x.vCrank = v;
      if (v < ARAC.aku.evHazirEsigi) {
        fail = ['aku', '12 V akü kontaktörleri kapatacak gücü sağlayamıyor: yüksek gerilim devreye girmiyor, araç READY olmuyor.', ['aku', 'bms'], ['aku-bitti', 'kacak-akim']];
      } else if (s.izolasyon < E.izolasyonEsigiKOhm) {
        fail = ['izolasyon', 'Yüksek gerilim yalıtım denetimi başarısız: yüksek gerilim devreye alınmıyor, araç READY olmuyor.', ['yuksek-gerilim-kablolari', 'batarya-paketi', 'bms'], ['yuksek-gerilim-izolasyon-hatasi']];
      } else if (s.saglik.invertor <= 0) {
        fail = ['invertor', 'İnvertör arızası algılandı: araç READY olmuyor.', ['invertor', 'elektrik-motoru'], ['invertor-arizasi']];
      } else {
        dur = 3;
        x.crank = 'ok';
      }
    }
    if (fail) x.crank = fail;
    x.crankEnd = s.t + dur;
  }

  function finishStart() {
    const c = x.crank;
    x.crankEnd = null;
    x.crankDone = true;
    if (c === 'ok') {
      x.eff = 'rolanti';
      s.ic.asama = 'rolanti';
      if (ice) {
        s.motorCalisiyor = true;
        s.ic.calismaBas = s.t;
        s.ic.sarjEdiyor = true;
        emit('bilgi', 'motor-calisti', 'Motor çalıştı.', ['mars-motoru']);
      } else {
        s.hvHazir = true;
        emit('bilgi', 'ev-hazir', 'Araç READY: yüksek gerilim kontaktörleri kapandı.', ['bms', 'batarya-paketi']);
      }
    } else {
      s.ic.asama = 'kontak';
      const [id, text, parts, marks] = c;
      emit('calismaz', `calismaz-${id}`, text, parts, marks);
    }
  }

  // ------------------------------------------------------------------ elektrik
  function electrics(h) {
    const cranking = x.crankEnd != null && x.crank === 'ok' && ice;
    let load;
    if (!s.kontak) load = ARAC.akim.park;
    else if (ice) load = s.motorCalisiyor ? ARAC.akim.calisan : ARAC.akim.kontak;
    else load = s.hvHazir ? ARAC.akim.calisan : x.crankEnd != null ? ARAC.akim.evHazirlik : ARAC.akim.kontakEv;
    if (s.ic.fanAcik && s.saglik.radyatorFani > 0) load += ARAC.akim.fan;
    if (s.hiz > 0 && (s.motorCalisiyor || s.hvHazir)) load += ARAC.akim.eps;
    load += s.ic.kacakAkim;
    let supply = 0;
    if (ice && s.motorCalisiyor && s.baglar.vKayisi && s.saglik.alternator > 0) {
      supply = (x.eff === 'rolanti' ? ARAC.alternatorAmper / 2 : ARAC.alternatorAmper) * s.saglik.alternator;
    } else if (ev && s.hvHazir && s.baglar.dcdc) supply = 60;
    x.supply = supply;
    const cap = ARAC.aku.kapasiteAh * 3600;
    const net = supply - load;
    if (supply > 0 && net >= 0) {
      s.akuSoC = Math.min(1, s.akuSoC + (net * h) / cap);
      s.akuGerilimi = ev ? 13.8 : ARAC.aku.sarjGerilimi;
    } else {
      const I = Math.max(0, load - supply);
      s.akuSoC = Math.max(0, s.akuSoC - (I * h) / cap);
      s.akuGerilimi = Math.max(0, akuAcikDevre(s.akuSoC) - I * akuIcDirenc(s.akuSoC));
    }
    if (cranking) {
      s.akuGerilimi = Math.max(0, x.vCrank ?? s.akuGerilimi);
      const amps = diesel ? ARAC.akim.marsDizel : ARAC.akim.marsBenzin;
      s.akuSoC = Math.max(0, s.akuSoC - (amps * h) / cap);
    }
    if (ice && s.motorCalisiyor && supply === 0) {
      if (s.akuGerilimi < 11.8 && once('aku-dusuk')) {
        emit('gosterge', 'aku-gerilimi-dusuk', `Akü gerilimi düşüyor (yaklaşık ${s.akuGerilimi.toFixed(1)} V); şarj olmadığı için akü boşalıyor.`, ['aku', 'alternator'], ['alternator-arizasi', 'v-kayisi-koptu']);
      }
      if (s.akuGerilimi < ARAC.aku.ecuEsigi) {
        motorDur('ecu-voltaj', 'Akü gerilimi motor beyninin çalışma sınırının altına düştü: ateşleme ve enjeksiyon devre dışı kaldı, motor durdu.', ['aku', 'alternator', 'motor-kontrol-unitesi'], ['alternator-arizasi', 'v-kayisi-koptu']);
      }
    }
  }

  // ------------------------------------------------------------------ hız
  function speed(h, target, running) {
    if (running) s.hiz += clamp(target - s.hiz, -3 * h, 2 * h);
    else s.hiz = Math.max(0, s.hiz - 1.2 * h);
  }

  // ------------------------------------------------------------------ içten yanmalı
  function lpgStep(h, Y) {
    const flow = s.yakitModu === 'lpg' ? Y.lpgAkis : 0;
    const isitma = s.baglar.reduktorIsitma && s.saglik.suPompasi > 0 && s.baglar.vKayisi;
    const target = isitma ? s.motorSicakligi - 10 * flow : ARAC.ortamSicakligi - 80 * flow;
    s.reduktorSicakligi += ((target - s.reduktorSicakligi) * h) / 60;
    const R = s.reduktorSicakligi;
    if (s.yakitModu === 'lpg') {
      if (R < 10 && once('red-soguyor')) {
        emit('gosterge', 'reduktor-soguyor', 'Redüktör soğuyor (buz tutma), gaz akışı azalıyor.', ['lpg-reduktoru', 'radyator-hortumlari'], ['reduktor-donmasi']);
      }
      const frozen = since('lpgSoguk', R < 5, h) >= 3;
      const noValve = since('lpgValf', !s.baglar.multivalf, h) >= 2;
      if (frozen || noValve) {
        s.yakitModu = 'benzin';
        const parts = frozen ? ['lpg-reduktoru', 'lpg-beyni'] : ['multivalf', 'lpg-tanki', 'lpg-beyni'];
        emit('bilgi', 'lpg-benzine-gecis', frozen ? 'LPG beyni gaz akışı yetmediği için benzine geçti.' : 'Multivalf gaz vermiyor: LPG beyni benzine geçti.', parts, [frozen ? 'reduktor-donmasi' : 'multivalf-arizasi'], 30);
      }
    } else if (s.baglar.multivalf && s.motorSicakligi >= 45 && R >= 35 && s.t - s.ic.calismaBas > 20) {
      s.yakitModu = 'lpg';
      emit('bilgi', 'benzin-lpg-gecis', 'Motor ve redüktör ısındı: LPG beyni gaza geçti.', ['lpg-beyni', 'lpg-reduktoru']);
    } else if (s.t - s.ic.calismaBas > 300 && s.motorSicakligi >= 70 && once('lpg-gecmedi')) {
      emit('bilgi', 'lpg-gecmedi', 'Motor sıcak olduğu halde LPG\'ye geçilemiyor; araç benzinle çalışmaya devam ediyor.', ['lpg-beyni', 'lpg-reduktoru', 'multivalf'], active('reduktor-donmasi') ? ['reduktor-donmasi'] : ['multivalf-arizasi'], 30);
    }
  }

  function iceRun(h, eff, Y) {
    const dv = ARAC.devir[variant];
    const sg = ARAC.sogutma;
    // ---- bağlı arızalar ve ani durmalar
    if (!s.baglar.triger) {
      motorDur('triger-koptu', 'Triger kayışı koptu: eksantrik dönmeyi bıraktı, motor anında durdu.', ['triger-kayisi', 'triger-kapagi', 'silindir-kapagi'], ['triger-kayisi-koptu']);
      s.baglar.krankSerbest = true;
      hasar('supap', ['triger-kayisi-koptu']);
      return;
    }
    if (s.silindirdeSu) {
      motorDur('hidrolik-kilit', 'Silindire su çekildi: su sıkıştırılamadığı için piston üst noktaya çıkamadı, motor kilitlenip durdu.', ['motor-blogu', 'hava-filtresi-kutusu', 'emme-manifoldu'], ['motora-su-girdi']);
      s.baglar.krankSerbest = false;
      if (dv[eff] >= 1200) hasar('biyel', ['motora-su-girdi']);
      else emit('bilgi', 'biyel-riski', 'Devir düşük olduğundan biyel kolu eğilmemiş olabilir; yine de motor açılıp kontrol edilmeden çalıştırılmamalı.', ['motor-blogu'], ['motora-su-girdi'], 30);
      return;
    }
    if (!s.baglar.krankSerbest) {
      motorDur('motor-kilitli', 'Krank mili kilitlendi, motor durdu.', ['motor-blogu'], []);
      return;
    }
    if (s.yagSeviyesi < 0) s.yagSeviyesi = 0;

    if (variant === 'lpg') lpgStep(h, Y);
    const lpgMode = variant === 'lpg' && s.yakitModu === 'lpg';
    if (s.yanlisYakit && !lpgMode) s.yakitKirliligi = Math.min(1, s.yakitKirliligi + h / (diesel ? 90 : 120));
    const kont = s.yakitKirliligi;
    const kf = 1 - clamp((kont - 0.2) / 0.6, 0, 1);
    const fid = s.yanlisYakit === 'dizel' ? 'yanlis-yakit-benzinliye-dizel' : 'yanlis-yakit-dizele-benzin';
    if (s.yanlisYakit && kont > 0.3 && once('yakit-belirti')) {
      emit('gosterge', 'yakit-belirti', diesel ? 'Benzin yağlayıcılık sağlamıyor: motor vuruntu yapıyor, güç düşüyor.' : 'Dizel yakıt buji kıvılcımıyla tutuşmuyor: motor tekliyor, koyu duman ve güç kaybı başladı.', diesel ? ['yuksek-basinc-pompasi', 'common-rail'] : ['benzin-enjektoru', 'buji'], [fid]);
    }
    if (s.yanlisYakit && kf <= 0.15) {
      motorDur('yakit-yanlis', 'Motor kirli yakıt yüzünden yanma yapamayıp durdu; depo boşaltılmadan yeniden çalışmaz.', diesel ? ['yakit-deposu', 'yuksek-basinc-pompasi', 'dizel-enjektoru'] : ['yakit-deposu', 'benzin-enjektoru', 'buji'], [fid]);
      return;
    }

    // ---- silindirler
    const f = [0, 1, 2, 3].map((i) => {
      let a = 1;
      if (petrol) a = s.saglik.buji[i] * (lpgMode ? s.saglik.lpgEnjektor[i] : s.saglik.enjektor[i]);
      a *= kf;
      if (diesel && s.saglik.dizelEnjektorKacak[i]) a *= 0.85;
      return a;
    });
    for (let i = 0; i < 4; i++) {
      s.silindirler[i].atesleme = f[i];
      s.silindirler[i].sikistirma = s.ic.contaYanik && (i === 1 || i === 2) ? 0.6 : 1;
    }
    const m = f.filter((v) => v < 0.5).length;
    const weak = f.filter((v) => v >= 0.5 && v < 0.9).length;

    // ---- LPG gaz akışı
    let gasF = 1;
    if (lpgMode) gasF = clamp((s.reduktorSicakligi + 2) / 12, 0.4, 1);

    // ---- güç
    const gk = s.saglik.gazKelebegi;
    let guc = mean(f);
    guc *= 1 - (1 - s.saglik.havaFiltresi) * 0.6 * Y.L;
    guc *= Math.max(0.05, 1 - (1 - s.saglik.katalizorAkis) * 1.4 * Y.L);
    if (diesel) {
      guc *= 1 - (1 - s.saglik.turbo) * 0.8 * Y.L;
      if (s.saglik.egr === 'acik') guc *= 1 - 0.1 * Y.L;
      if (s.dpfDoluluk >= 1) guc *= 0.6;
    }
    guc *= gasF;
    if (s.motorSicakligi > sg.contaRiski) guc *= 1 - clamp((s.motorSicakligi - sg.contaRiski) / 30, 0, 0.5);
    if (diesel && s.yakittaSu) guc *= 1 - 0.2 * clamp((x.dur.su ?? 0) / 30, 0, 1);

    // ---- titreşim
    let vib = 0.35 * m + 0.12 * weak;
    if (!s.baglar.motorTakozu) vib += 0.25;
    if (petrol && eff === 'rolanti') vib += (0.15 * (1 - gk)) / 0.4;
    if (diesel && s.saglik.egr === 'acik' && eff === 'rolanti') vib += 0.2;
    if (diesel) {
      since('su', s.yakittaSu, h);
      if (s.yakittaSu) vib += 0.15 * clamp(x.dur.su / 20, 0, 1);
      vib += kont * 0.5;
    }
    s.titresim = clamp(vib, 0, 1);

    // ---- devir ve hız
    let rpm = dv[eff];
    if (eff === 'rolanti' && petrol) rpm *= 0.55 + 0.45 * gk;
    rpm *= 1 - 0.04 * m;
    s.devir = rpm;
    s.guc = clamp(guc, 0, 1);
    const hedef = ARAC.hiz[eff];
    const need = Y.gucIhtiyaci;
    const ratio = need > 0 ? Math.min(1, s.guc / need) : 1;
    speed(h, hedef * Math.cbrt(ratio), true);
    if (need > 0 && ratio < 0.9 && since('gucDusuk', true, h) > 10 && once('hiz-dusuk')) {
      emit('gosterge', 'guc-kaybi', 'Araç hedef hıza ulaşamıyor: motor gücü düşük.', ['motor-blogu'], [], 30);
    }

    // ---- soğutma ve ısı
    const pumpOK = s.baglar.vKayisi && s.saglik.suPompasi > 0;
    const levelF = clamp((s.sogutmaSiviSeviyesi - 0.25) / 0.35, 0.05, 1);
    let circ = (pumpOK ? 1 : 0.05) * levelF * (s.ic.contaYanik ? 0.85 : 1);
    const T = s.motorSicakligi;
    if (!s.ic.fanAcik && T >= sg.fanAc) s.ic.fanAcik = true;
    else if (s.ic.fanAcik && T <= sg.fanKapa) s.ic.fanAcik = false;
    const fanEtki = s.ic.fanAcik && s.saglik.radyatorFani > 0 ? 0.5 : 0;
    const air = Math.min(1.2, Math.max(0.08, s.hiz / 90) + fanEtki);
    const open = s.saglik.termostat === 'kapali' ? 0 : s.saglik.termostat === 'acik' ? 1 : clamp((T - sg.termostatAcilma) / (sg.termostatTamAcik - sg.termostatAcilma), 0, 1);
    const Qin = Y.isi * (0.7 + 0.3 * mean(f));
    const Qout = 0.565 * open * circ * air * s.saglik.radyator * (T - ARAC.ortamSicakligi);
    s.motorSicakligi = clamp(T + ((Qin - Qout) / sg.isilKapasite) * h, ARAC.ortamSicakligi, 160);
    // soğutma sıvısı kaybı
    let leak = s.ic.sogutmaKacak * (0.3 + clamp((s.motorSicakligi - 40) / 50, 0, 1.7));
    if (s.ic.contaYanik) leak += 0.0008;
    if (s.motorSicakligi > sg.kaynama) leak += 0.002;
    s.sogutmaSiviSeviyesi = Math.max(0, s.sogutmaSiviSeviyesi - leak * h);
    if (s.sogutmaSiviSeviyesi < 0.5 && once('sivi-dusuk')) {
      emit('gosterge', 'sogutma-sivisi-dusuk', 'Genleşme kabındaki soğutma sıvısı seviyesi düşük.', ['genlesme-kabi', 'su-pompasi'], [active('silindir-kapak-contasi') ? 'silindir-kapak-contasi' : 'su-pompasi-kacak']);
    }
    const Tn = s.motorSicakligi;
    if (Tn >= sg.gostergeYuksek && !x.hararetUp) {
      x.hararetUp = true;
      emit('gosterge', 'hararet-yukseliyor', `Hararet göstergesi kırmızı bölgeye yaklaşıyor (yaklaşık ${Math.round(Tn)} °C).`, ['radyator', 'termostat', 'su-pompasi'], hararetNedenleri(), 30);
    } else if (Tn < sg.gostergeYuksek - 5) x.hararetUp = false;
    // hasar birikimi
    const b = s.ic.birikim;
    b.conta = Tn > sg.contaRiski ? b.conta + h : Math.max(0, b.conta - 0.5 * h);
    b.sarma = Tn > sg.sarmaRiski ? b.sarma + h : Math.max(0, b.sarma - 0.5 * h);
    if (b.conta >= 120 && !s.ic.contaYanik) {
      s.ic.contaYanik = true;
      hasar('silindir-kapak-contasi', hararetNedenleri());
    }
    if (b.sarma >= 90) {
      s.baglar.krankSerbest = false;
      hasar('motor-sarma', hararetNedenleri());
      motorDur('motor-sarma', 'Motor aşırı ısınmadan sardı ve durdu.', ['motor-blogu'], hararetNedenleri());
      return;
    }

    // ---- yağ
    const pompa = s.saglik.yagPompasi;
    s.yagBasinci = yagBasinciHesapla(rpm, s.motorSicakligi, pompa, s.yagSeviyesi);
    const p = s.yagBasinci;
    const yagF = active('yag-pompasi-arizasi') ? ['yag-pompasi-arizasi'] : ['yag-eksik'];
    b.yatak += h * clamp(1 - p / 0.5, 0, 1);
    if (b.yatak >= 60) hasar('yatak', yagF);
    if (b.yatak >= 180) {
      s.baglar.krankSerbest = false;
      hasar('motor-sarma', yagF);
      motorDur('motor-sarma', 'Motor yağ basıncı olmadan çalıştığı için sardı ve durdu.', ['motor-blogu', 'karter'], yagF);
      return;
    }

    // ---- katalizör (benzin/LPG)
    if (petrol && m > 0) {
      b.katalizor += h * 3 * (m / 4) * (0.4 + 0.6 * Y.L);
      if (once('kat-riski')) {
        emit('tehlike', 'katalizor-riski', 'Teklemeyen silindirlerin yanmamış yakıtı katalizörde yanıyor: katalizör aşırı ısınma ve erime riski altında.', ['katalitik-konvertor', 'egzoz-manifoldu'], katFaults(), 70);
      }
      if (b.katalizor >= 600) hasar('katalizor', katFaults());
    }

    // ---- dizele özgü
    if (diesel) dieselRun(h, eff, Y);
    if (!s.motorCalisiyor) return;

    // ---- duman
    s.duman = smoke(eff, Y);
    if (x.kizdirmaBeyazBitis > s.t) s.duman = 'beyaz';
    if (x.kizdirmaBeyazBitis > 0 && s.t - s.ic.calismaBas < 1.5 && once('kizdirma-uzun')) {
      emit('bilgi', 'uzun-mars', 'Kızdırma bujileri kızmadığı için motor uzun marşla çalıştı ve ilk saniyelerde beyaz duman verdi.', ['kizdirma-bujisi'], ['kizdirma-bujisi-arizasi'], 30);
    }
    // ---- ilk belirtiler
    if (!s.baglar.motorTakozu && once('takoz')) {
      emit('gosterge', 'takoz-titresim', 'Motor titreşimi kabine geçiyor; kalkışta "tak" sesi geliyor.', ['motor-takozu'], ['motor-takozu-koptu'], 20);
    }
    if (petrol && eff === 'rolanti' && gk < 1 && since('gk', true, h) > 5 && once('gk')) {
      emit('gosterge', 'rolanti-dalgali', 'Rölanti devri düştü ve dalgalanıyor.', ['gaz-kelebegi'], ['gaz-kelebegi-kirli'], 25);
    }
  }

  function katFaults() {
    return ['atesleme-hatasi-tek-silindir', 'buji-bobin-arizasi', 'yanlis-yakit-benzinliye-dizel', 'enjektor-tikali', 'lpg-enjektor-kirli'].filter(active);
  }
  function hararetNedenleri() {
    return ['v-kayisi-koptu', 'termostat-kapali-kaldi', 'su-pompasi-kacak', 'radyator-fani-arizasi', 'silindir-kapak-contasi'].filter(active);
  }

  function smoke(eff, Y) {
    if (s.ic.kontrolsuzDevir) return 'mavi';
    if (diesel && s.saglik.turboYagKacagi && Y.L >= 0.1) return 'mavi';
    if (s.ic.contaYanik) return 'beyaz';
    if (s.yanlisYakit && s.yakitKirliligi > 0.3) return 'siyah';
    if (diesel && s.saglik.dizelEnjektorKacak.some((v) => v)) return 'siyah';
    if (diesel && s.saglik.egr === 'acik' && Y.L > 0.7) return 'siyah';
    if (diesel && s.saglik.havaFiltresi < 1 && Y.L > 0.6) return 'siyah';
    return null;
  }

  function dieselRun(h, eff, Y) {
    const b = s.ic.birikim;
    // DPF doluluğu
    const soot = (eff === 'sehir' ? 0.0003 : eff === 'rolanti' ? 0.00015 : 0.00005) * (s.saglik.egr === 'acik' ? 2 : 1);
    let d = s.dpfDoluluk + soot * h;
    x.dur.regen = eff === 'otoyol' ? (x.dur.regen ?? 0) + h : 0;
    if (eff === 'otoyol' && x.dur.regen > 120) d -= 0.0004 * h;
    else if (eff === 'sehir' && d >= 0.65 && d < 0.75) d -= 0.0006 * h;
    s.dpfDoluluk = clamp(d, 0.1, 1.3);
    // turbo yağ kaçağı ve kontrolsüz devirlenme
    if (s.saglik.turboYagKacagi) {
      if (!s.ic.kontrolsuzDevir) {
        s.ic.turboYagBirikimi += h * (0.0005 + 0.0045 * Y.L);
        if (s.ic.turboYagBirikimi >= 1) {
          s.ic.kontrolsuzDevir = true;
          emit('tehlike', 'kontrolsuz-devir', 'Emmeye kaçan turbo yağı yakıt gibi yanıyor: motor kontrolsüz devirleniyor, yakıt kesilse bile durmuyor.', ['turbosarj', 'intercooler', 'emme-manifoldu', 'motor-blogu'], ['turbo-arizasi'], 100);
        }
      }
      if (s.ic.kontrolsuzDevir) {
        s.ic.kdDevir = Math.min(7500, (s.ic.kdDevir ?? ARAC.devir.dizel[eff]) + 400 * h);
        s.devir = s.ic.kdDevir;
        s.guc = 1;
        if (s.devir > ARAC.devir.dizel.kirmizi * 1.25) {
          x.dur.over = (x.dur.over ?? 0) + h;
          if (x.dur.over >= 15) {
            hasar('biyel', ['turbo-arizasi']);
            motorDur('motor-parcalandi', 'Aşırı devir motoru parçaladı ve motor durdu.', ['motor-blogu', 'turbosarj'], ['turbo-arizasi']);
            s.baglar.krankSerbest = false;
            return;
          }
        }
      }
    }
    // yakıtta su
    if (s.yakittaSu) {
      b.pompa += h * (0.5 + Y.L);
      if (b.pompa >= 1200) hasar('yuksek-basinc-pompasi', ['yakit-filtresinde-su']);
    }
    // yanlış yakıt (benzin) pompa aşınması
    if (s.yanlisYakit === 'benzin') {
      b.pompa += h * s.yakitKirliligi;
      if (b.pompa >= 60) hasar('yuksek-basinc-pompasi', ['yanlis-yakit-dizele-benzin']);
    }
  }

  function iceOff(h) {
    s.devir = 0;
    s.guc = 0;
    s.titresim = 0;
    s.duman = null;
    s.yagBasinci = 0;
    s.ic.fanAcik = false;
    s.motorSicakligi = Math.max(ARAC.ortamSicakligi, s.motorSicakligi - ((s.motorSicakligi - ARAC.ortamSicakligi) / 2400) * h);
    s.sogutmaSiviSeviyesi = Math.max(0, s.sogutmaSiviSeviyesi - s.ic.sogutmaKacak * 0.2 * h);
    if (x.crankEnd != null && x.crank === 'ok') s.devir = 200;
    speed(h, 0, false);
  }

  // ------------------------------------------------------------------ elektrikli
  function evRun(h, eff, Y) {
    const hv = s.hvHazir;
    // izolasyon
    if (hv && s.izolasyon < E.izolasyonEsigiKOhm && once('izo')) {
      emit('tehlike', 'izolasyon-hatasi', 'Yüksek gerilim yalıtım direnci eşiğin altında: sistem uyarıyor. Aracı kapattıktan sonra yüksek gerilim yeniden devreye alınmayabilir.', ['yuksek-gerilim-kablolari', 'batarya-paketi', 'bms'], ['yuksek-gerilim-izolasyon-hatasi'], 90);
    }
    // çekiş
    let lim = 1;
    const Tb = s.bataryaSicakligi;
    if (Tb >= E.sicaklikGucKisitlama) lim = clamp(1 - (Tb - E.sicaklikGucKisitlama) / 20, 0.3, 1);
    const tractionOK = hv && s.saglik.invertor > 0 && eff;
    const bmsNeden = active('batarya-asiri-isinma') ? ['batarya-asiri-isinma'] : ['batarya-sogutma-pompasi-arizasi'];
    if (hv && s.saglik.invertor <= 0 && eff && once('cekis')) {
      if (eff === 'rolanti') {
        emit('calismaz', 'cekis-yok', 'İnvertör arızalı: araç READY görünüyor ama motor tork üretemiyor, sürüşe geçilemez.', ['invertor', 'elektrik-motoru'], ['invertor-arizasi']);
      } else {
        emit('durma', 'cekis-kaybi', 'İnvertör arızası: motor tork üretemiyor, araç çekiş gücünü kaybetti ve yavaşlıyor. Direksiyon ve frenler çalışıyor.', ['invertor', 'elektrik-motoru'], ['invertor-arizasi']);
      }
    }
    s.guc = tractionOK ? lim * s.saglik.invertor : 0;
    const hedef = tractionOK ? ARAC.hiz[eff] : 0;
    const need = eff ? YUK[eff].gucIhtiyaci : 0;
    const ratio = need > 0 ? Math.min(1, s.guc / need) : 1;
    speed(h, hedef * Math.cbrt(ratio), !!tractionOK);
    s.devir = Math.round(s.hiz * 81);
    // tüketim
    const P = hv ? (tractionOK ? E.tuketimKW[eff] * (s.hiz > 0 || eff === 'rolanti' ? 1 : 0.5) : E.tuketimKW.rolanti) : 0;
    if (hv) s.soc = Math.max(0, s.soc - (P * h) / 3600 / E.paketKWh);
    // batarya ısısı
    const hucre = s.saglik.hucreKisaDevre;
    if (hucre) x.hucreQ = Math.min(60, x.hucreQ * (1 + 0.006 * h));
    const q = hucre ? x.hucreQ : 0;
    const pumpOn = s.saglik.bataryaSogutma > 0 && hv;
    const cool = pumpOn ? 0.5 * (Tb - E.sicaklikNormal) : 0.04 * (Tb - ARAC.ortamSicakligi);
    const C = hucre ? 60 : E.isilKapasite;
    s.bataryaSicakligi = clamp(Tb + ((EV_ISIL_KATSAYI * P + q - cool) / C) * h, 0, 400);
    const T = s.bataryaSicakligi;
    if (T >= E.sicaklikGucKisitlama && once('bms-kisma')) {
      emit('gosterge', 'bms-guc-kisma', `Batarya sıcaklığı yaklaşık ${Math.round(T)} °C: BMS gücü ve hızlı şarjı kısıyor.`, ['bms', 'batarya-paketi'], bmsNeden, 30);
    }
    if (T >= E.sicaklikUyari && once('bms-uyari')) {
      emit(hucre ? 'tehlike' : 'gosterge', 'batarya-asiri-isinma-uyarisi', hucre ? 'Batarya anormal şekilde ısınıyor: bir hücre soğutmadan bağımsız ısınıyor.' : 'Batarya sıcaklığı uyarı sınırında.', ['batarya-modulleri', 'batarya-paketi', 'bms'], bmsNeden, hucre ? 90 : 30);
    }
    if (T >= E.sicaklikKesme && hv) {
      s.hvHazir = false;
      x.hvKesildi = true;
      s.guc = 0;
      emit('durma', 'hv-kesildi', 'BMS yüksek gerilim kontaktörlerini açtı: çekiş gücü kesildi, araç yavaşlıyor.', ['bms', 'servis-ayirici', 'batarya-paketi'], bmsNeden);
    }
    if (T >= E.sicaklikKacakRiski && hucre && !x.kacak) {
      x.kacak = true;
      s.duman = 'beyaz';
      emit('tehlike', 'termal-kacak', 'Termal kaçak riski: komşu hücrelere ısı yayılabilir; duman, tıslama ve tatlımsı koku olabilir.', ['batarya-modulleri', 'batarya-paketi'], ['batarya-asiri-isinma'], 100);
      hasar('batarya-modulu', ['batarya-asiri-isinma']);
    }
    if (x.kacak) s.duman = 'beyaz';
  }

  // ------------------------------------------------------------------ yol dinamiği ve fren
  function road(h, Y) {
    const moving = s.hiz > 5;
    if (moving) {
      if (s.saglik.rot < 1 && once('rot')) {
        emit(x.eff === 'otoyol' ? 'tehlike' : 'gosterge', 'rot-boslugu', x.eff === 'otoyol' ? 'Direksiyonda boşluk ve yüksek hızda kararsızlık: rot başı boşluğu ilerlerse mafsal ayrılabilir.' : 'Direksiyonda boşluk ve tıkırtı hissediliyor.', ['rot', 'kremayer'], ['rot-basi-boslugu'], x.eff === 'otoyol' ? 60 : 30);
      }
      if (s.saglik.amortisor < 1 && once('amortisor')) {
        emit('gosterge', 'amortisor-salinim', 'Tümseklerden sonra araç salınıyor, virajda yalpalıyor.', ['on-amortisor'], ['amortisor-yag-kacirmasi']);
      }
      if (s.saglik.tekerRulmani < 1) {
        if (once('rulman')) emit('gosterge', 'rulman-ugultu', 'Hızla artan uğultu sesi geliyor.', ['teker-gobegi'], ['teker-rulmani-arizasi']);
        if (since('rulman', true, h) >= 600 && once('rulman-abs')) {
          emit('gosterge', 'rulman-abs', 'Rulman boşluğu ABS sensörü sinyalini bozdu.', ['teker-gobegi', 'abs-sensoru'], ['teker-rulmani-arizasi']);
          x.rulmanAbs = true;
        }
      }
      if (s.saglik.lastik < 1 && once('lastik')) {
        emit('tehlike', 'lastik-patladi', 'Sağ ön lastik hava kaybetti: araç patlak tarafa çekiyor, direksiyon hâkimiyeti zorlaşıyor.', ['lastik', 'teker-gobegi'], ['lastik-patlamasi'], x.eff === 'otoyol' ? 85 : 60);
      }
      // balata ve disk
      if (s.saglik.frenBalatasi < 0.2 && Y && Y.fren >= 0.3) {
        if (once('balata')) emit('gosterge', 'balata-bitti', 'Balata uyarı sacı diske sürtüyor: fren sırasında metalik ses geliyor.', ['fren-balatasi', 'on-fren-diski'], ['fren-balatasi-bitti']);
        s.ic.birikim.disk += h * Y.fren;
        if (s.ic.birikim.disk >= 600) hasar('fren-diski', ['fren-balatasi-bitti']);
      }
      // hidrolik kaybı
      if (s.frenHidroligi < 1 && Y) {
        s.frenHidroligi = Math.max(0, s.frenHidroligi - 0.0003 * Y.fren * h);
        if (s.frenHidroligi < 0.5 && once('pedal-derin')) {
          emit('tehlike', 'fren-pedal-derin', 'Fren hidroliği azaldı: pedal derine iniyor ve fren mesafesi belirgin uzuyor.', ['fren-hatlari', 'fren-ana-merkezi', 'on-kaliper'], ['fren-hidrolik-kacagi'], 80);
        }
      }
    }
  }

  // ------------------------------------------------------------------ lambalar
  function lamps() {
    const L = new Map();
    const on = (id, text, parts, faults, quiet = false) => {
      if (!L.has(id)) L.set(id, { text, parts, faults, quiet });
    };
    if (!s.kontak) {
      s.lambalar = new Set();
      x.lampEvented.clear();
      return;
    }
    if (s.t < s.ic.testBitis) {
      s.lambalar = new Set(LAMBALAR.filter((l) => l.turler.includes(variant) && l.id !== 'motor-ariza-yanip-sonen').map((l) => l.id));
      return;
    }
    const h = x.h;
    const running = s.motorCalisiyor;
    if (ice) {
      if (!running) {
        on('sarj', '', [], [], true);
        on('yag', '', [], [], true);
      } else if (x.supply === 0) {
        const kayis = !s.baglar.vKayisi;
        on('sarj', kayis ? 'Şarj lambası yandı: V kayışı koptuğu için alternatör dönmüyor, akü şarj olmuyor.' : 'Şarj lambası yandı: alternatör akım üretmiyor, akü şarj olmuyor.', kayis ? ['alternator', 'v-kayisi', 'aku'] : ['alternator', 'aku'], kayis ? ['v-kayisi-koptu'] : ['alternator-arizasi']);
      }
      if (running) {
        x.yagLit = s.yagBasinci < ARAC.yag.lambaEsigi || (x.yagLit && s.yagBasinci < 0.7);
        if (x.yagLit) on('yag', `Yağ basıncı lambası yandı (yaklaşık ${s.yagBasinci.toFixed(1)} bar): yağlama yetersiz.`, ['karter', 'yag-filtresi', 'motor-blogu'], active('yag-pompasi-arizasi') ? ['yag-pompasi-arizasi'] : ['yag-eksik']);
        x.hararetLit = s.motorSicakligi >= ARAC.sogutma.lamba || (x.hararetLit && s.motorSicakligi >= 112);
      } else x.hararetLit = x.hararetLit && s.motorSicakligi >= 112;
      if (x.hararetLit) on('hararet', 'Hararet lambası yandı: motor aşırı ısınıyor.', ['radyator', 'termostat', 'su-pompasi', 'radyator-fani', 'silindir-kapagi'], hararetNedenleri());
      // motor arıza lambası
      if (running) {
        const f = s.silindirler.map((c) => c.atesleme);
        const miss = f.some((v) => v < 0.5);
        if (petrol && miss) {
          on('motor-ariza-yanip-sonen', 'Motor arıza lambası yanıp sönüyor: tekleme katalizörü zarar verebilecek düzeyde.', ['buji', 'atesleme-bobini', 'katalitik-konvertor'], katFaults());
        } else {
          const need = (k, c, d) => since(k, c, h) >= d;
          const lg = [];
          if (diesel && miss) lg.push('Motor arıza lambası yandı: yanma düzensiz.');
          if (need('mil-enj', petrol && s.saglik.enjektor.some((v) => v < 0.8) && s.yakitModu !== 'lpg', 30) || need('mil-lpg', variant === 'lpg' && s.yakitModu === 'lpg' && s.saglik.lpgEnjektor.some((v) => v < 0.8), 30)) lg.push('Motor arıza lambası yandı: bir silindirde karışım fakir, yanma zayıf.');
          if (need('mil-lambda', petrol && s.saglik.lambda <= 0, 15)) lg.push('Motor arıza lambası yandı: lambda sondası sinyal vermiyor, karışım ayarı açık çevrimde.');
          if (need('mil-kat', petrol && s.saglik.katalizorAkis < 0.8, 60)) lg.push('Motor arıza lambası yandı: katalizör verimi/egzoz karşı basıncı hatalı.');
          if (need('mil-turbo', diesel && s.saglik.turbo < 0.8, 10)) lg.push('Motor arıza lambası yandı: turbo basıncı düşük, motor koruma modunda.');
          if (need('mil-egr', diesel && s.saglik.egr === 'acik', 30)) lg.push('Motor arıza lambası yandı: EGR valfi kapanmıyor.');
          if (need('mil-dpf', diesel && s.dpfDoluluk >= 1, 5)) lg.push('Motor arıza lambası yandı: DPF çok dolu, motor koruma modunda.');
          if (need('mil-enjk', diesel && s.saglik.dizelEnjektorKacak.some((v) => v), 20)) lg.push('Motor arıza lambası yandı: enjektör kaçağı algılandı.');
          if (need('mil-yakit', s.yanlisYakit && s.yakitKirliligi > 0.35, 1)) lg.push('Motor arıza lambası yandı: yanma hataları algılandı (yanlış yakıt).');
          if (need('mil-su', diesel && s.yakittaSu, 30)) lg.push('Motor arıza lambası yandı: yakıtta su, basınç dalgalanıyor.');
          if (lg.length) {
            const fl = ['hava-filtresi-tikali', 'enjektor-tikali', 'lpg-enjektor-kirli', 'lambda-sondasi-arizasi', 'katalizor-tikali', 'turbo-arizasi', 'egr-takili-kaldi', 'dpf-tikali', 'dizel-enjektor-kacagi', 'yanlis-yakit-benzinliye-dizel', 'yanlis-yakit-dizele-benzin', 'yakit-filtresinde-su'].filter(active);
            on('motor-ariza', lg[0], ['motor-kontrol-unitesi'], fl);
          }
        }
      }
      if (diesel && s.saglik.kizdirma <= 0) on('kizdirma', 'Kızdırma lambası arıza gösteriyor: kızdırma bujileri/rölesi çalışmıyor.', ['kizdirma-bujisi', 'motor-kontrol-unitesi'], ['kizdirma-bujisi-arizasi']);
      if (diesel) {
        x.dpfLit = s.dpfDoluluk >= 0.8 || (x.dpfLit && s.dpfDoluluk >= 0.6);
        if (x.dpfLit) on('dpf', `Partikül filtresi lambası yandı (doluluk yaklaşık %${Math.round(s.dpfDoluluk * 100)}).`, ['dpf', 'dizel-oksidasyon-katalizoru'], ['dpf-tikali', 'egr-takili-kaldi'].filter(active));
        if (s.adblueSeviyesi <= 0.05) on('adblue', 'AdBlue lambası yandı: AdBlue bitti, kapatıldıktan sonra motor yeniden çalışmayacak.', ['adblue-deposu', 'adblue-dozaj-unitesi', 'scr-katalizoru'], ['adblue-bitti']);
      }
    } else {
      const evNeden = [];
      if (s.izolasyon < E.izolasyonEsigiKOhm) evNeden.push(['Elektrikli sistem lambası yandı: yüksek gerilim yalıtım hatası.', ['yuksek-gerilim-kablolari', 'batarya-paketi', 'bms'], ['yuksek-gerilim-izolasyon-hatasi']]);
      if (s.bataryaSicakligi >= E.sicaklikUyari) evNeden.push(['Elektrikli sistem lambası yandı: batarya anormal ısınıyor.', ['batarya-modulleri', 'batarya-paketi', 'bms'], active('batarya-asiri-isinma') ? ['batarya-asiri-isinma'] : ['batarya-sogutma-pompasi-arizasi']]);
      if (s.saglik.invertor <= 0) evNeden.push(['Elektrikli sistem lambası yandı: invertör arızası.', ['invertor', 'elektrik-motoru'], ['invertor-arizasi']]);
      if (s.saglik.bataryaSogutma <= 0) evNeden.push(['Elektrikli sistem lambası yandı: batarya soğutma sistemi arızalı.', ['elektrikli-su-pompasi', 'batarya-sogutma-plakasi'], ['batarya-sogutma-pompasi-arizasi']]);
      if (x.hvKesildi) evNeden.push(['Elektrikli sistem lambası yandı: BMS yüksek gerilimi kesti.', ['bms', 'servis-ayirici'], ['batarya-asiri-isinma', 'batarya-sogutma-pompasi-arizasi'].filter(active)]);
      if (evNeden.length) on('ev-sistem', evNeden[0][0], evNeden[0][1], evNeden[0][2]);
    }
    if (s.frenHidroligi < 0.75) on('fren', 'Fren lambası yandı: hidrolik seviyesi düştü.', ['fren-hatlari', 'fren-ana-merkezi', 'on-kaliper'], ['fren-hidrolik-kacagi']);
    if (s.saglik.absSensoru < 1 || x.rulmanAbs) on('abs', 'ABS lambası yandı: sol ön teker hız sinyali yok, ABS/ESP devre dışı.', ['abs-sensoru', 'abs-unitesi'], s.saglik.absSensoru < 1 ? ['abs-sensoru-arizasi'] : ['teker-rulmani-arizasi']);
    if (s.saglik.lastik < 1) on('lastik-basinci', 'Lastik basıncı lambası yandı: sağ ön lastik hava kaybetti.', ['lastik', 'teker-gobegi'], ['lastik-patlamasi']);
    if ((running || s.hvHazir) && s.akuGerilimi < ARAC.aku.epsEsigi) on('direksiyon', 'Direksiyon lambası yandı: akü gerilimi düşük, elektrikli direksiyon desteği azaldı.', ['kremayer', 'aku'], ['alternator-arizasi', 'v-kayisi-koptu'].filter(active));

    // ---- uygula
    const next = new Set(L.keys());
    for (const [id, info] of L) {
      if (info.quiet || x.lampEvented.has(id)) continue;
      const renk = LAMP[id]?.renk ?? (id === 'motor-ariza-yanip-sonen' ? 'sari' : 'sari');
      x.lampEvented.add(id);
      emit('lamba', id, info.text, info.parts, info.faults, renk === 'kirmizi' ? KIND_RANK.lambaK : KIND_RANK.lambaS);
    }
    for (const id of s.lambalar) {
      if (!next.has(id) && x.lampEvented.has(id)) {
        x.lampEvented.delete(id);
        const ad = LAMP[id]?.ad ?? 'Motor arıza lambası (yanıp sönen)';
        emit('lamba', id, `${ad} söndü.`, []);
      }
    }
    s.lambalar = next;
  }

  // ------------------------------------------------------------------ sürücü tavsiyesi
  function advice() {
    let best = null;
    for (const [id, v] of x.visible) {
      if (!best || v.r > best.v.r || (v.r === best.v.r && v.n > best.v.n)) best = { id, v };
    }
    const f = best && getFault(best.id);
    if (f) s.surucuUyarisi = f.surucu;
    else if (faults.length) s.surucuUyarisi = 'Şimdilik belirgin bir belirti yok; arızanın etkileri zamanla ortaya çıkabilir.';
  }

  function isDone() {
    if (s.t >= HORIZON) return true;
    if (faults.some((a) => !a.done)) return false;
    if (condition === 'kapali' && !x.crankDone) return false;
    if (s.motorCalisiyor || s.hvHazir) return false;
    if (ev && s.saglik.hucreKisaDevre && !x.kacak) return false;
    return s.t - x.lastEventT >= 60 && s.t >= 10;
  }

  // ------------------------------------------------------------------ alt adım
  function sub(h) {
    x.h = h;
    for (const a of faults) {
      if (!a.done && a.at <= s.t + 1e-9) {
        a.done = true;
        a.f.apply(s);
        emit('bilgi', a.f.id, `${a.f.ad}.`, a.f.parts, [], null, s.t);
        if (a.f.id === 'lpg-gaz-kacagi') {
          emit('tehlike', 'gaz-kacagi', 'LPG kokusu: hat bağlantısından gaz kaçıyor. Gaz havadan ağırdır, alçak yerlerde birikir ve bir kıvılcımla tutuşabilir.', ['lpg-hatti', 'multivalf', 'lpg-tanki'], ['lpg-gaz-kacagi'], 100, s.t);
        }
      }
    }
    s.t += h;
    if (s.yanlisYakit && s.kontak && !x.primed) {
      x.primed = true;
      if (ice && !(variant === 'lpg' && s.yakitModu === 'lpg')) s.yakitKirliligi = Math.max(s.yakitKirliligi, 0.1);
      emit('bilgi', 'yakit-pompasi-kontak', 'Kontak açılınca yakıt pompası çalışıp kirli yakıtı hatlara çekti.', ['yakit-pompasi', 'yakit-hatti'], ['yanlis-yakit-benzinliye-dizel', 'yanlis-yakit-dizele-benzin'].filter(active), 30);
    }
    sequence();
    electrics(h);
    const eff = x.eff;
    const Y = eff ? YUK[eff] : null;
    if (ice) {
      if (s.motorCalisiyor && eff) iceRun(h, eff, Y);
      else iceOff(h);
    } else {
      evRun(h, eff, Y);
    }
    road(h, Y);
    lamps();
    advice();
    for (const k of ['motorSicakligi', 'akuSoC', 'akuGerilimi', 'yagBasinci', 'hiz', 'devir', 'guc', 'titresim', 'soc', 'bataryaSicakligi', 'dpfDoluluk', 'sogutmaSiviSeviyesi']) {
      if (!Number.isFinite(s[k])) s[k] = 0;
    }
    s.guc = clamp(s.guc, 0, 1);
  }

  const sim = {
    state: s,
    done: false,
    step(dt) {
      if (sim.done || !(dt > 0)) return [];
      out = [];
      let rem = dt;
      while (rem > 1e-9 && !sim.done) {
        const h = Math.min(rem, MAX_SUB);
        sub(h);
        rem -= h;
        if (isDone()) sim.done = true;
      }
      const r = out;
      out = [];
      return r;
    },
  };
  // t = 0 durumunda isDone'u erken çağırma
  return sim;
}

/** Senaryoyu baştan sona çalıştırır. */
export function runScenario(opts, { maxT = 3600, dt = 0.5 } = {}) {
  const sim = createSim(opts);
  const events = [];
  while (!sim.done && sim.state.t < maxT) {
    for (const e of sim.step(dt)) events.push(e);
  }
  return { events, state: sim.state };
}
