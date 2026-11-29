import { defineConfig } from 'vite';

// Üretim için İçerik Güvenliği Politikası. Geliştirme sunucusu stilleri satır içi enjekte ettiği
// için CSP yalnızca derlemede eklenir; barındırmada aynı değer public/_headers ile de gönderilir.
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'none'",
].join('; ');

// frame-ancestors <meta> içinde yok sayılır (tarayıcı uyarı verir); yalnızca HTTP başlığında gönderilir.
const META_CSP = CSP.split('; ').filter((d) => !d.startsWith('frame-ancestors')).join('; ');

const cspMeta = {
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: META_CSP }, injectTo: 'head-prepend' },
  ],
};

export default defineConfig({
  plugins: [cspMeta],
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 800,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    testTimeout: 20_000, // aracın tamamını kuran testler paralel koşuda 5 sn'yi aşabilir
  },
});
