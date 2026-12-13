import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cspPlugin } from './csp-plugin';
import { precachePlugin } from './precache-plugin';

// O app roda só no navegador, sem backend: nada de rede para fora. A CSP rígida vale para
// `vite preview` e para o build; o dev usa `devCsp`, que só abre o necessário para o HMR.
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

// No dev, o Vite injeta o preâmbulo do React e os estilos inline e usa WebSocket para o HMR:
// a política é a mesma, só com essas três aberturas, e continua sem rede para fora nem molduras.
const devCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "connect-src 'self' ws://localhost:*",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
].join('; ');

const securityHeaders = {
  'Content-Security-Policy': csp,
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  // Só a câmera (foto do formulário de campo) será usada; o resto fica desligado.
  'Permissions-Policy':
    'geolocation=(), microphone=(), camera=(self), payment=(), usb=(), serial=(), bluetooth=(), hid=()',
};

export default defineConfig({
  plugins: [react(), tailwindcss(), cspPlugin(csp), precachePlugin()],
  server: {
    port: 5173,
    strictPort: true,
    headers: { ...securityHeaders, 'Content-Security-Policy': devCsp },
  },
  preview: { port: 5173, strictPort: true, headers: securityHeaders },
});
