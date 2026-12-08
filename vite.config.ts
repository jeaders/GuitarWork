import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * I social accettano l'anteprima solo con URL assoluto. Netlify espone l'indirizzo
 * di ogni deploy in `DEPLOY_PRIME_URL` (che in produzione coincide con `URL`),
 * quindi `index.html` contiene `__SITE_URL__` e riceve quello giusto a ogni build,
 * deploy preview comprese. In locale resta il dev server.
 */
const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const siteUrl = (env.DEPLOY_PRIME_URL ?? env.URL ?? 'http://127.0.0.1:5173').replace(/\/+$/, '');

function siteUrlPlugin(): Plugin {
  return {
    name: 'guitarwork-site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl),
  };
}

export default defineConfig({
  plugins: [react(), siteUrlPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
