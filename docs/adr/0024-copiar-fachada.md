# ADR 0024: Copiar fachada

Status: **aceito** (pedido do dono, para agilizar o cadastro de fachadas parecidas).

## Contexto

Torres costumam ter fachadas com a mesma estrutura (pavimentos, posição dos arames, pontos de
medição). Cadastrar cada uma do zero repete o trabalho.

## Decisão

- Cada fachada da lista (aba Geometria) tem o botão **Copiar**. A cópia entra no mesmo projeto, com o
  nome da original mais o sufixo `(cópia)`, `(cópia 2)`… (`uniqueName`).
- Função pura `copyFacade` (`packages/core/src/project.ts`): leva largura, valor de partida, pontos de
  medição, pavimentos, arames, vãos, juntas verticais e zonas de tela, tudo com **ids novos**; o
  original nunca é alterado nem compartilha objetos com a cópia.
- **Por padrão, sem medidas e sem áreas de decisão**: elas pertencem ao levantamento de cada fachada, e
  copiá-las em silêncio criaria números que ninguém mediu. Marcar "levar também as medidas e as áreas"
  copia os pontos medidos e as áreas, com as referências a pavimentos e arames refeitas.
- Cenários não são copiados: a cópia não entra em nenhum cenário existente.
- O limite de fachadas por projeto continua valendo (recusa com mensagem).

## Verificação

`project.test.ts`: estrutura copiada com ids novos e sem medidas, esquema válido; com medidas, as
referências são refeitas e o original fica intacto.
