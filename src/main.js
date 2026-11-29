import './styles/main.css';
import { startApp } from './app.js';

startApp()
  .then((app) => {
    // Yalnızca geliştirme sürümünde: performans ölçümü için erişim (üretim derlemesinden atılır).
    if (import.meta.env.DEV) window.__otomobil = app;
  })
  .catch((err) => {
    const loader = document.getElementById('loader');
    if (loader) loader.textContent = 'Model yüklenemedi. Sayfayı yenileyin.';
    console.error(err);
  });
