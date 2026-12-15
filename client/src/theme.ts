export type Theme = 'dark' | 'light';
const KEY = 'lsm-theme';

export function currentTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch { /* stockage indisponible */ }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f4efe4' : '#040a18');
  try { localStorage.setItem(KEY, t); } catch { /* sans conséquence */ }
}
