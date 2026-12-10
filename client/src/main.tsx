import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource-variable/inter';
import App from './App';
import './index.css';
import { STATIC } from './static/staticApi';
import { handleRestoreHash } from './transfer';

(STATIC ? handleRestoreHash() : Promise.resolve(false)).then((reloading) => {
  if (reloading) return;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

if (STATIC && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => { /* hors-ligne indisponible : sans conséquence */ }); });
}
