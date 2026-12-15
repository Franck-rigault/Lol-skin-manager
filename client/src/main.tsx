import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource-variable/inter';
import App from './App';
import './index.css';
import { STATIC } from './static/staticApi';
import { handleRestoreHash, readViewCode, viewHash } from './transfer';
import { ViewerPage } from './pages/ViewerPage';
import { applyTheme, currentTheme } from './theme';

applyTheme(currentTheme());

const root = () => createRoot(document.getElementById('root')!);
const code = viewHash();

if (code) {
  // Lien de consultation : lecture seule, on n'ouvre pas l'application (donc rien n'est lu ni écrit dans la collection locale).
  readViewCode(code).then(
    (view) => root().render(<StrictMode><ViewerPage view={view} /></StrictMode>),
    (e: Error) => { document.getElementById('root')!.textContent = e.message; },
  );
} else {
  (STATIC ? handleRestoreHash() : Promise.resolve(false)).then((reloading) => {
    if (reloading) return;
    root().render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
}

if (STATIC && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => { /* hors-ligne indisponible : sans conséquence */ }); });
}
