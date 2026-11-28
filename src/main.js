import './styles/main.css';
import { startApp } from './app.js';

startApp().catch((err) => {
  const loader = document.getElementById('loader');
  if (loader) loader.textContent = 'Model yüklenemedi. Sayfayı yenileyin.';
  console.error(err);
});
