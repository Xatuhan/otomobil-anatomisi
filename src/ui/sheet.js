import { el, clear, svgIcon, ICONS } from './dom.js';
import { VARIANT_LABELS } from '../core/variants.js';

const GROUP_LABELS = {
  'motor-takimi': 'Motoru komple sök',
  'sanziman-takimi': 'Şanzımanı komple sök',
  'egzoz-hatti-takimi': 'Egzoz hattını komple sök',
  'dizel-enjeksiyon-takimi': 'Enjeksiyon sistemini komple sök',
  'blok-takimi': 'Blok takımını sök',
  'kapak-takimi': 'Kapak takımını sök',
  'krank-takimi': 'Krank takımını sök',
  'supap-takimi': 'Supap takımını sök',
  'manifold-takimi': 'Manifold takımını sök',
  'atesleme-takimi': 'Ateşleme takımını sök',
  'yakit-takimi': 'Yakıt takımını sök',
  'govde-takimi': 'Gövde takımını sök',
  'stator-takimi': 'Stator takımını sök',
  'rotor-takimi': 'Rotor takımını sök',
  'sensor-takimi': 'Sensör takımını sök',
};

function section(title, ...body) {
  return el('section', { class: 'section' }, el('h3', { text: title }), ...body);
}

/** Sağdaki parça bilgi sayfası. */
export function createSheet(container, handlers) {
  const inner = el('div', { class: 'sheet-inner' });
  clear(container).append(inner);

  function showIntro(variant) {
    clear(inner).append(
      el(
        'div',
        { class: 'intro' },
        el('p', { class: 'kicker', text: `Servis el kitabı · ${VARIANT_LABELS[variant]}` }),
        el('h2', { text: 'Bir parça seçin' }),
        el('p', {
          class: 'lead',
          text: 'Aracın üzerindeki herhangi bir parçaya tıklayın ya da soldaki katalogdan seçin. Parçanın ne işe yaradığını, nasıl çalıştığını ve arızalandığında neler olduğunu burada okursunuz.',
        }),
        section(
          'NASIL KULLANILIR',
          el(
            'ol',
            {},
            el('li', { text: 'Sürükleyerek döndürün, tekerlekle ya da iki parmakla yakınlaştırın, sağ tuşla kaydırın.' }),
            el('li', { text: 'Seçtiğiniz parçayı “Sök” ile yerinden çıkarın; “Tak” ile geri takın.' }),
            el('li', { text: 'Alt banttaki “Parçala” kaydırıcısı bütün aracı katman katman açar.' }),
            el('li', { text: 'Katalogdaki göz simgesiyle bir sistemi gizleyip içini görün.' }),
            el('li', { text: 'Üstten güç aktarma türünü değiştirin: benzinli, dizel, LPG, elektrikli.' }),
          ),
        ),
        section(
          'RENKLER',
          el(
            'div',
            { class: 'legend' },
            el('span', { class: 'swatch vurgu' }),
            el('span', { text: 'Seçili parça' }),
            el('span', { class: 'swatch hv' }),
            el('span', { text: 'Yüksek gerilim (elektrikli araçta, gerçekte de turuncudur)' }),
            el('span', { class: 'swatch ariza' }),
            el('span', { text: 'Arızalı parça (Arıza Laboratuvarı)' }),
            el('span', { class: 'swatch etkilenen' }),
            el('span', { text: 'Arızadan etkilenen parça' }),
          ),
        ),
        el('p', {
          class: 'note',
          text: 'Model jenerik bir C segmenti sedandır; belirli bir markayı temsil etmez. Sayısal değerler tipik aralıklardır, aracınız için üreticinin bakım kitapçığı esastır.',
        }),
      ),
    );
  }

  function showPart(p) {
    const c = p.content;
    const actions = el(
      'div',
      { class: 'actions' },
      el(
        'button',
        { class: 'btn primary', on: { click: () => handlers.onToggle(p.info) } },
        p.detached ? 'Yerine tak' : p.count > 1 ? `Sök (${p.count} adet)` : 'Sök',
      ),
      p.group && GROUP_LABELS[p.group]
        ? el('button', { class: 'btn', on: { click: () => handlers.onToggleGroup(p.group) } }, GROUP_LABELS[p.group])
        : null,
      el('button', { class: 'btn quiet', on: { click: () => handlers.onFrame(p.info) } }, svgIcon(ICONS.hedef, { size: 14 }), 'Yakınlaş'),
      el('button', { class: 'btn quiet', on: { click: () => handlers.onCopyLink(p.info) } }, svgIcon(ICONS.bag, { size: 14 }), 'Bağlantı'),
    );
    const variants = p.variants.length === 4 ? 'Bütün türlerde' : p.variants.map((v) => VARIANT_LABELS[v]).join(' · ');
    clear(inner).append(el('article', { 'aria-labelledby': 'parca-baslik' },
      el('p', { class: 'kicker', text: `${String(p.no).padStart(2, '0')} · ${p.systemName}` }),
      el('h2', { id: 'parca-baslik', text: c?.ad ?? p.info }),
      c?.kisa ? el('p', { class: 'lead', text: c.kisa }) : null,
      actions,
      c
        ? [
            section('GÖREVİ', el('p', { text: c.gorev })),
            section('NASIL ÇALIŞIR', el('p', { text: c.nasil })),
            section('ARIZA BELİRTİLERİ', el('ul', {}, (c.belirtiler ?? []).map((b) => el('li', { text: b })))),
            section('BAKIM', el('p', { text: c.bakim })),
            el('details', {}, el('summary', { text: 'TEKNİK AYRINTI' }), el('p', { text: c.teknik })),
          ]
        : el('p', {
            class: 'note',
            text: p.loadError
              ? 'Parça açıklaması yüklenemedi; bağlantınızı kontrol edip parçayı yeniden seçin.'
              : p.loading
                ? 'Parça açıklaması yükleniyor…'
                : 'Bu parçanın açıklaması henüz eklenmedi.',
          }),
      el('p', { class: 'meta' }, el('b', { text: 'Bulunduğu türler: ' }), variants, p.count > 1 ? ` · Araçta ${p.count} adet` : ''),
    ));
    container.scrollTop = 0;
  }

  return { showIntro, showPart, clear: () => clear(inner) };
}
