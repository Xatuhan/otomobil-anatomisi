/**
 * Gösterge paneli uyarı lambaları — ISO 2575 sembollerinin sadeleştirilmiş çizimleri (24×24).
 * renk: 'kirmizi' acil (dur), 'amber' uyarı (servise git), 'yesil' bilgi.
 */
export const LAMPS = [
  {
    id: 'sarj',
    ad: 'Şarj uyarısı',
    renk: 'kirmizi',
    d: ['M3 8h18v11H3z', 'M6 8V5.5h3V8', 'M15 8V5.5h3V8', 'M6 13.5h4', 'M14 13.5h4', 'M16 11.5v4'],
  },
  {
    id: 'yag',
    ad: 'Yağ basıncı',
    renk: 'kirmizi',
    d: [
      'M2.5 12.5l3-1.5h4l2-2h6l4.5-2.5-1 2.5-3.5 3v4.5H7.5l-2-2.5h-3z',
      'M11 9V7h3',
      'M21 16.5c0 1-.6 1.6-1.2 1.6s-1.2-.6-1.2-1.6.6-1.8 1.2-2.6c.6.8 1.2 1.6 1.2 2.6z',
    ],
  },
  {
    id: 'hararet',
    ad: 'Motor hararet',
    renk: 'kirmizi',
    d: ['M12 3v11', 'M12 3h3', 'M12 6.5h3', 'M12 10h3', 'M10 15.5a2 2 0 1 0 4 0 2 2 0 0 0-4 0z', 'M3 19c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0'],
  },
  {
    id: 'fren',
    ad: 'Fren sistemi',
    renk: 'kirmizi',
    d: ['M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M5 5.5a9.5 9.5 0 0 0 0 13', 'M19 5.5a9.5 9.5 0 0 1 0 13', 'M12 8.8v4.2', 'M12 15.2v.1'],
  },
  {
    id: 'motor-ariza',
    ad: 'Motor arıza lambası',
    renk: 'amber',
    d: ['M4 10v6', 'M4 13h2', 'M6 9.5h3l1.5-2h5l1 2h2v2h2v-1.5h1.5v6H20V15h-2v2.5h-2.5l-1.5 1.5H9l-3-3z', 'M10.5 7.5V5.5h4', 'M12.5 5.5v2'],
  },
  {
    id: 'abs',
    ad: 'ABS',
    renk: 'amber',
    d: ['M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M5 5.5a9.5 9.5 0 0 0 0 13', 'M19 5.5a9.5 9.5 0 0 1 0 13', 'M8.6 14.2l1.3-4.4 1.3 4.4', 'M9 13h1.8', 'M12 9.8v4.4h1.2a1.1 1.1 0 0 0 0-2.2H12h1a1.1 1.1 0 0 0 0-2.2z', 'M16.4 10.2a1 1 0 0 0-1.8.4c0 1.4 1.9.8 1.9 2.3a1 1 0 0 1-1.9.4'],
  },
  {
    id: 'kizdirma',
    ad: 'Kızdırma bujisi',
    renk: 'amber',
    d: ['M4 9c2-3 4 3 6 0s4 3 6 0 4 3 4 0', 'M4 15c2-3 4 3 6 0s4 3 6 0 4 3 4 0', 'M3 9v6', 'M21 9v6'],
  },
  {
    id: 'dpf',
    ad: 'Partikül filtresi',
    renk: 'amber',
    d: ['M3 8c3-1 6 1 9 0s6-1 9 0v8c-3-1-6 1-9 0s-6-1-9 0z', 'M7 11h.1', 'M10 13h.1', 'M13 11h.1', 'M16 13h.1', 'M8.5 14.5h.1', 'M14.5 9.5h.1'],
  },
  {
    id: 'adblue',
    ad: 'AdBlue',
    renk: 'amber',
    d: ['M9 4.5c-2 3-4 5.3-4 7.5a4 4 0 0 0 8 0c0-2.2-2-4.5-4-7.5z', 'M15 13h6', 'M15 16h6', 'M15 19h6', 'M3 20.5h9'],
  },
  {
    id: 'ev-sistem',
    ad: 'Elektrikli sistem arızası',
    renk: 'kirmizi',
    d: ['M3 15.5l1.5-4.5h15l1.5 4.5v3H3z', 'M6.5 11l1.5-4h8l1.5 4', 'M6 18.5v1.5', 'M18 18.5v1.5', 'M12.5 12l-1.5 2.5h2l-1.5 2.5'],
  },
  {
    id: 'lastik-basinci',
    ad: 'Lastik basıncı',
    renk: 'amber',
    d: ['M5 6.5c-2 3-2 8 0 11', 'M19 6.5c2 3 2 8 0 11', 'M5 17.5h14', 'M7.5 20.5h.1', 'M12 20.5h.1', 'M16.5 20.5h.1', 'M12 7.5v5', 'M12 14.6v.1'],
  },
  {
    id: 'direksiyon',
    ad: 'Direksiyon sistemi',
    renk: 'amber',
    d: ['M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z', 'M4.7 11h14.6', 'M12 11v8.5', 'M10 11a2 2 0 0 0 4 0'],
  },
];

export const LAMP_BY_ID = new Map(LAMPS.map((l) => [l.id, l]));
