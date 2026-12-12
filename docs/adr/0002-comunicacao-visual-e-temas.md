# ADR 0002 — Comunicação visual e temas (mesmos parâmetros do Staterly)

- Status: aceito
- Data: 2026-12-12

## Contexto

O dono do projeto mantém mais de um app (Staterly, Cronian, Fassad) e quer a mesma identidade
visual e a mesma disciplina de interface em todos. O Staterly já tem um guia visual, tokens de cor
e um motor de temas testado (contraste mínimo e paleta fechada).

## Decisão

- O Fassad adota os **mesmos parâmetros visuais do Staterly**: tokens de cor (`canvas`, `surface`,
  `raised`, `line`, `accent`, `positive`, `negative`, `attention`, escala `slate-*`), raios,
  altura única de controle (`h-control`), tipografia do sistema e as peças `ui-*`.
- O motor de temas (`apps/web/src/ui/theme.ts`) e seu teste (`theme.test.ts`, 221 casos de contraste
  e paleta) foram copiados do Staterly **sem o logotipo**, que é marca do Staterly. O tema padrão é o
  Oceano.
- Fica de fora do Fassad o que é do Staterly: a fonte de marca (Sora), o mascote, o letreiro, o
  componente de dinheiro e a navegação de meses.
- O guia obrigatório é [`docs/design.md`](../design.md). O Fassad acrescenta a regra de que
  **cor nunca é a única informação** (legenda, rótulo ou hachura), por causa do mapa de espessura.

## Origem

Valores e regras vêm do guia visual do Staterly (ADRs 0016 e 0023 dele). Mudança nos tokens ou no
motor de temas deve ser feita primeiro onde faz sentido e depois refletida nos dois projetos; a
divergência entre eles precisa ser decisão registrada, não acidente.

## Consequências

- Telas novas reutilizam `ui/kit.tsx` (a criar, com a mesma API do Staterly).
- Qualquer cor nova ou tema novo passa em `ui/theme.test.ts`.
- O `kit.tsx`, o estado do tema e o seletor de temas ainda não existem no Fassad; entram com a
  primeira tela.
