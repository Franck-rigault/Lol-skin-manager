import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/', // GitHub Pages : /nom-du-dépôt/
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true, // nécessaire dans un Codespace (accès via le lien de redirection de port)
    allowedHosts: ['.app.github.dev'],
    fs: { allow: ['..'] }, // autorise l'import de ../shared
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
});
