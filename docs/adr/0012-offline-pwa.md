# ADR 0012: Uso offline (PWA)

Status: aceito. Fase 9 do [PROMPT-APP](../PROMPT-APP.md).

## Decisão

- **Service worker próprio** (`apps/web/sw-template.js`), sem biblioteca: o plugin de build
  (`apps/web/precache-plugin.ts`) gera `dist/sw.js` com a lista exata dos arquivos do app (nomes com
  hash, `index.html`, `favicon.svg`, `manifest.webmanifest`) e uma versão derivada do conteúdo.
- **Só arquivos do app entram no cache**, e só na instalação. Depois dela nada novo é guardado: o que
  não está na lista (qualquer outra rota, outra origem, método diferente de GET) passa direto para a
  rede, sem interceptação. Dados de projeto ficam no IndexedDB, fora do alcance do cache.
- Navegação sem rede recebe `index.html` (o app é de página única). Versões antigas do cache são
  apagadas na ativação, só as que começam com `fassad-app-`.
- O registro roda **só no build de produção** (`import.meta.env.PROD`); o dev não registra worker. O
  gerador recusa caminho fora de `[\w./-]` na lista (nunca injeta texto livre no script).
- CSP inalterada (`worker-src 'self'`, `manifest-src 'self'`); sem rede para fora.
- **Manifesto** (`display: standalone`, pt-BR) para instalar no celular; o ícone é o `favicon.svg`.

## Núcleo sem plataforma

`tests/offline.test.ts` trava que `packages/core` não usa DOM, armazenamento, rede, `Blob`,
`TextEncoder` nem módulos do Node, e que só depende de `zod`. Adaptadores (arquivos, câmera,
armazenamento, PDF, foto) ficam fora do `core`, para o app Android futuro reaproveitá-lo.

## Limites

Atualizar o app exige uma visita com rede (o worker novo instala e assume na próxima abertura).
Ícones PNG para instalação em todos os sistemas ficam para depois (§12 item 8, identidade visual).

## Cabeçalhos e CSP

O build também grava a CSP como `<meta http-equiv>` no `index.html` (sem `frame-ancestors`, que meta não
suporta), para valer mesmo em host estático que não repita os cabeçalhos. O host de produção deve
enviar os cabeçalhos do `vite.config.ts` (incluindo `frame-ancestors` e `X-Frame-Options`).
