/**
 * Tuvalde çizilen dokular (dış dosya yok). DOM olmayan ortamda (testler) null döner; malzeme dokusuz çalışır.
 * Rastgelelik yok: her yüklemede aynı görüntü.
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

function canvasTexture(w, h, draw, { color = false, repeat = null } = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  if (color) t.colorSpace = SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(...repeat);
  }
  t.anisotropy = 4;
  return t;
}

/** Ön/arka cam: kenarda siyah seramik bant ve nokta geçişi; arka camda rezistans telleri. */
export function screenTexture({ heater = false } = {}) {
  return canvasTexture(1024, 512, (g, w, h) => {
    g.fillStyle = 'rgba(150,172,180,0.2)';
    g.fillRect(0, 0, w, h);
    if (heater) {
      g.strokeStyle = 'rgba(70,45,30,0.75)';
      g.lineWidth = 2;
      for (let i = 0; i < 13; i++) {
        const y = h * (0.14 + 0.06 * i);
        g.beginPath();
        g.moveTo(w * 0.06, y);
        g.lineTo(w * 0.94, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(70,45,30,0.85)';
      g.fillRect(w * 0.055, h * 0.13, 7, h * 0.75);
      g.fillRect(w * 0.94, h * 0.13, 7, h * 0.75);
    }
    g.fillStyle = 'rgba(9,10,11,1)';
    const bx = w * 0.036;
    const by = h * 0.07;
    g.fillRect(0, 0, w, by);
    g.fillRect(0, h - by, w, by);
    g.fillRect(0, 0, bx, h);
    g.fillRect(w - bx, 0, bx, h);
    for (let r = 0; r < 3; r++) {
      const s = 3.4 - r;
      const o = 5 + r * 8;
      for (let x = bx; x < w - bx; x += 10) for (const y of [by + o, h - by - o]) dot(g, x + (r % 2) * 5, y, s);
      for (let y = by; y < h - by; y += 10) for (const x of [bx + o, w - bx - o]) dot(g, x, y + (r % 2) * 5, s);
    }
  }, { color: true });
}
function dot(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** Örnek plaka (gerçek bir plaka numarası değildir). Kutu yüzünün tamamını kaplar. */
export function plateTexture() {
  return canvasTexture(1024, 220, (g, w, h) => {
    g.fillStyle = '#f3f3ee';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#15171a';
    g.lineWidth = 8;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#1d4a9c';
    g.fillRect(14, 14, 84, h - 28);
    g.fillStyle = '#15171a';
    g.font = '700 150px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('ANATOMİ', w / 2 + 44, h / 2 + 8, w - 200);
  }, { color: true });
}

/**
 * Lastik kabartması: u çevre (2 tekrar), v kesit boyunca (0 iç topuk → 1 dış topuk).
 * Sırtta eğik diş blokları, yanakta ölçü yazısı ve halkalar.
 */
export function tireBump() {
  return canvasTexture(2048, 512, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    const y = (v) => (1 - v) * h;
    // sırt: v 0,24–0,76
    const n = 34;
    const p = w / n;
    g.strokeStyle = '#101010';
    for (let i = -1; i <= n; i++) {
      const x = i * p;
      g.lineWidth = 7;
      line(g, x, y(0.245), x + p * 0.55, y(0.36));
      line(g, x + p * 0.55, y(0.76), x, y(0.645));
      g.lineWidth = 3;
      line(g, x + p * 0.5, y(0.255), x + p * 1.0, y(0.355));
      line(g, x + p * 1.05, y(0.745), x + p * 0.5, y(0.655));
      line(g, x + p * 0.2, y(0.41), x + p * 0.75, y(0.49));
      line(g, x + p * 0.2, y(0.59), x + p * 0.75, y(0.51));
    }
    // yanak halkaları
    for (const v of [0.045, 0.2, 0.8, 0.955]) {
      g.fillStyle = '#c8c8c8';
      g.fillRect(0, y(v) - 2, w, 4);
    }
    // yazılar: dış yanak (v ≈ 0,88)
    g.fillStyle = '#f2f2f2';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 46px Arial, sans-serif';
    g.fillText('205/55 R16  91V', w * 0.25, y(0.885));
    g.font = '700 38px Arial, sans-serif';
    g.fillText('TUBELESS  RADIAL', w * 0.75, y(0.885));
    g.fillStyle = '#a8a8a8';
    for (let x = 0; x < w; x += 12) g.fillRect(x, y(0.84), 5, 9);
  }, { repeat: [2, 1] });
}
function line(g, x0, y0, x1, y1) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}
