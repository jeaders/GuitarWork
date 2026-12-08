import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * I social accettano l'anteprima solo con URL assoluto. Netlify espone l'indirizzo
 * del deploy in `URL` (produzione) e `DEPLOY_PRIME_URL` (deploy preview), quindi
 * `index.html` può contenere `__SITE_URL__` e ricevere quello giusto a ogni build.
 * In locale resta il dev server.
 */
const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const siteUrl = (env.URL ?? env.DEPLOY_PRIME_URL ?? 'http://127.0.0.1:5173').replace(/\/+$/, '');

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
