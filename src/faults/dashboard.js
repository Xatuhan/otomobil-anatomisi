import { s, polar, arcPath } from './svg.js';
import { LAMPS } from './icons.js';

const FACE = '#141518';
const INK = '#e9e6de';
const DIM = '#5d6066';
const RED = '#e0362c';
const AMBER = '#f0a21b';
const NEEDLE = '#ff6a2a';
const FONT = 'system-ui, Segoe UI, Roboto, sans-serif';

/**
 * Yuvarlak gösterge: 270° tarama, çentikler, rakamlar, kırmızı bölge, ibre.
 * Açılar SVG düzleminde saat yönündedir: 135° (sol alt) → 405° (sağ alt).
 */
function dial(g, { cx, cy, r, min, max, major, minor, red = null, green = null, numbers, label, unit }) {
  const A0 = 135;
  const SWEEP = 270;
  const ang = (v) => A0 + (SWEEP * (Math.min(max, Math.max(min, v)) - min)) / (max - min);
  g.append(s('circle', { cx, cy, r: r + 6, fill: FACE, stroke: '#2b2d31', 'stroke-width': 2 }));
  if (red) g.append(s('path', { d: arcPath(cx, cy, r - 4, ang(red[0]), ang(red[1])), stroke: RED, 'stroke-width': 7, fill: 'none' }));
  if (green) g.append(s('path', { d: arcPath(cx, cy, r - 4, ang(green[0]), ang(green[1])), stroke: '#3aa35b', 'stroke-width': 7, fill: 'none' }));
  for (let v = min; v <= max + 1e-9; v += minor) {
    const isMajor = Math.abs(((v - min) / major) % 1) < 1e-6 || Math.abs(((v - min) / major) % 1 - 1) < 1e-6;
    const a = ang(v);
    const [x0, y0] = polar(cx, cy, r, a);
    const [x1, y1] = polar(cx, cy, r - (isMajor ? 11 : 6), a);
    const inRed = red && v >= red[0];
    g.append(s('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: inRed ? RED : INK, 'stroke-width': isMajor ? 2 : 1 }));
    if (isMajor) {
      const [tx, ty] = polar(cx, cy, r - 22, a);
      g.append(
        s('text', { x: tx, y: ty + 3.5, fill: inRed ? RED : INK, 'font-size': 10.5, 'font-family': FONT, 'text-anchor': 'middle', 'font-weight': 600 }, numbers(v)),
      );
    }
  }
  g.append(s('text', { x: cx, y: cy + r * 0.42, fill: DIM, 'font-size': 8.5, 'font-family': FONT, 'text-anchor': 'middle', 'letter-spacing': 0.8 }, label));
  const readout = s('text', { x: cx, y: cy + r * 0.62, fill: INK, 'font-size': 13, 'font-family': FONT, 'text-anchor': 'middle', 'font-weight': 600 }, '0');
  g.append(readout, s('text', { x: cx, y: cy + r * 0.62 + 11, fill: DIM, 'font-size': 8, 'font-family': FONT, 'text-anchor': 'middle' }, unit));
  const needle = s(
    'g',
    {},
    s('path', { d: `M${cx - 2.2} ${cy}L${cx} ${cy - r + 8}L${cx + 2.2} ${cy}Z`, fill: NEEDLE }),
    s('line', { x1: cx, y1: cy, x2: cx, y2: cy + 14, stroke: NEEDLE, 'stroke-width': 3 }),
  );
  g.append(needle, s('circle', { cx, cy, r: 7, fill: '#2b2d31', stroke: '#45484e' }));
  return {
    set(v, text) {
      needle.setAttribute('transform', `rotate(${(ang(v) + 90).toFixed(2)} ${cx} ${cy})`);
      readout.textContent = text;
    },
  };
}

/** Küçük yay göstergesi (hararet / yakıt). */
function mini(g, { cx, cy, r, from, to, red, lo, hi, label }) {
  const A0 = 200;
  const SW = 140;
  const ang = (k) => A0 + SW * Math.min(1, Math.max(0, k));
  g.append(s('path', { d: arcPath(cx, cy, r, ang(0), ang(1)), stroke: DIM, 'stroke-width': 1.5, fill: 'none' }));
  if (red) g.append(s('path', { d: arcPath(cx, cy, r, ang(red[0]), ang(red[1])), stroke: RED, 'stroke-width': 4, fill: 'none' }));
  for (let i = 0; i <= 4; i++) {
    const [x0, y0] = polar(cx, cy, r, ang(i / 4));
    const [x1, y1] = polar(cx, cy, r - (i % 2 ? 4 : 7), ang(i / 4));
    g.append(s('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: INK, 'stroke-width': 1.2 }));
  }
  const [lx, ly] = polar(cx, cy, r + 9, ang(0));
  const [hx, hy] = polar(cx, cy, r + 9, ang(1));
  g.append(
    s('text', { x: lx, y: ly + 3, fill: INK, 'font-size': 9, 'font-family': FONT, 'text-anchor': 'middle', 'font-weight': 600 }, lo),
    s('text', { x: hx, y: hy + 3, fill: red ? RED : INK, 'font-size': 9, 'font-family': FONT, 'text-anchor': 'middle', 'font-weight': 600 }, hi),
    s('text', { x: cx, y: cy + 6, fill: DIM, 'font-size': 7.5, 'font-family': FONT, 'text-anchor': 'middle', 'letter-spacing': 0.6 }, label),
  );
  const needle = s('line', { x1: cx, y1: cy, x2: cx, y2: cy - r + 3, stroke: NEEDLE, 'stroke-width': 2 });
  g.append(needle, s('circle', { cx, cy, r: 3, fill: '#2b2d31' }));
  return {
    set(k) {
      needle.setAttribute('transform', `rotate(${(ang(Math.min(1, Math.max(0, k))) + 90).toFixed(2)} ${cx} ${cy})`);
    },
  };
}

/**
 * Araç gösterge paneli. update(state) benzetim durumunu çizer.
 * Benzinli/LPG: devir 0–8 bin (kırmızı 6,5); dizel: 0–6 bin (kırmızı 4,5); elektrikli: güç/şarj göstergesi.
 */
export function createDashboard(container, variant) {
  const svg = s('svg', { viewBox: '0 0 360 214', class: 'dash', role: 'img', 'aria-label': 'Gösterge paneli' });
  container.append(svg);
  let parts;

  function build(v) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.append(s('rect', { x: 0, y: 0, width: 360, height: 214, fill: '#0d0e10' }));
    const g = s('g');
    svg.append(g);
    let left;
    if (v === 'ev') {
      left = dial(g, {
        cx: 92, cy: 92, r: 76, min: -40, max: 100, major: 20, minor: 10,
        green: [-40, 0], numbers: (x) => String(x), label: 'GÜÇ', unit: '% · eksi: geri kazanım',
      });
    } else {
      const max = v === 'dizel' ? 6 : 8;
      left = dial(g, {
        cx: 92, cy: 92, r: 76, min: 0, max, major: 1, minor: 0.5,
        red: v === 'dizel' ? [4.5, 6] : [6.5, 8], numbers: (x) => String(x), label: 'DEVİR', unit: 'x1000 d/dk',
      });
    }
    const speed = dial(g, {
      cx: 268, cy: 92, r: 76, min: 0, max: 240, major: 20, minor: 10,
      numbers: (x) => (x % 40 === 0 ? String(x) : ''), label: 'HIZ', unit: 'km/sa',
    });
    const temp = v === 'ev'
      ? mini(g, { cx: 180, cy: 64, r: 24, lo: 'S', hi: 'H', red: [0.85, 1], label: 'BATARYA' })
      : mini(g, { cx: 180, cy: 64, r: 24, lo: 'C', hi: 'H', red: [0.875, 1], label: 'SU' });
    const fuel = mini(g, { cx: 180, cy: 128, r: 24, lo: v === 'ev' ? '0' : 'E', hi: v === 'ev' ? '100' : 'F', label: v === 'ev' ? 'ŞARJ' : 'YAKIT' });
    // uyarı lambaları
    const lamps = new Map();
    const row = s('g', { transform: 'translate(12 180)' });
    LAMPS.forEach((l, i) => {
      const node = s('g', { transform: `translate(${i * 28} 0) scale(1)` });
      const title = s('title', {}, l.ad);
      const paths = l.d.map((d) => s('path', { d, fill: 'none', stroke: '#2a2c30', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      node.append(title, ...paths);
      row.append(node);
      lamps.set(l.id, { paths, color: l.renk === 'kirmizi' ? RED : l.renk === 'yesil' ? '#3aa35b' : AMBER, node });
    });
    g.append(row);
    parts = { left, speed, temp, fuel, lamps, variant: v };
    update({});
  }

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function update(st) {
    // Yanıp sönme saniyede 1,5 kez (WCAG 2.3.1 eşiği 3'ün altında); azaltılmış harekette sabit yanar.
    const blink = reduceMotion || Math.floor(performance.now() / 333) % 2 === 0;
    if (!parts) return;
    const v = parts.variant;
    if (v === 'ev') {
      const p = st.hvHazir ? Math.round((st.guc ?? 0) * 100 * (st.hiz > 0 ? 0.35 : 0.04)) : 0;
      parts.left.set(p, String(p));
      parts.temp.set(((st.bataryaSicakligi ?? 25) - 0) / 70);
      parts.fuel.set(st.soc ?? 0.8);
    } else {
      const rpm = st.devir ?? 0;
      parts.left.set(rpm / 1000, String(Math.round(rpm)));
      // Gerçek araçlarda hararet ibresi 75–105 °C arasında ortada sabit tutulur (tamponlanmış gösterge)
      const t = st.motorSicakligi ?? 20;
      const k = t < 75 ? ((t - 40) / 35) * 0.45 : t <= 105 ? 0.5 : 0.5 + ((t - 105) / 25) * 0.5;
      parts.temp.set(Math.max(0, k));
      parts.fuel.set(0.62);
    }
    parts.speed.set(st.hiz ?? 0, String(Math.round(st.hiz ?? 0)));
    const on = st.lambalar ?? new Set();
    for (const [id, l] of parts.lamps) {
      let lit = on.has(id);
      if (id === 'motor-ariza' && on.has('motor-ariza-yanip-sonen')) lit = blink;
      for (const p of l.paths) p.setAttribute('stroke', lit ? l.color : '#2a2c30');
    }
  }

  build(variant);
  return {
    update,
    setVariant: build,
    dispose: () => svg.remove(),
  };
}
