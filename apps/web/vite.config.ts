import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// O app roda só no navegador, sem backend: nada de rede para fora. A CSP rígida vale para
// `vite preview` e para o build; no dev o Vite injeta scripts inline para o HMR, então lá ela fica de fora.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "connect-src 'self'",
  "img-src 'self' data: blob:",
  "style-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
].join('; ');

const securityHeaders = {
  'Content-Security-Policy': csp,
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  // Só a câmera (foto do formulário de campo) será usada; o resto fica desligado.
  'Permissions-Policy':
    'geolocation=(), microphone=(), camera=(self), payment=(), usb=(), serial=(), bluetooth=(), hid=()',
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    headers: Object.fromEntries(
      Object.entries(securityHeaders).filter(([k]) => k !== 'Content-Security-Policy'),
    ),
  },
  preview: { port: 5173, strictPort: true, headers: securityHeaders },
});
