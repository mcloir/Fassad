# ADR 0019: Expansão de blocos (`INSERT`) no importador de DXF

Status: **proposto** (nada implementado). Revisa o [ADR 0007](0007-projeto-em-dxf-e-proposta-de-arames.md),
que ignorava blocos.

## Contexto

DXF exportados de Revit costumam guardar a geometria **dentro de blocos** (seção `BLOCKS`), com poucas
entidades soltas na seção `ENTITIES`. O leitor atual conta `INSERT` como ignorado e descarta `BLOCKS`:
um arquivo assim sai praticamente vazio ("nada reconhecido"). Esses arquivos também passam fácil dos
20 MB e 200.000 entidades do ADR 0007. Todos os DXF de exemplo do dono são 2D (Z = 0).

## Decisão

- Expandir `INSERT` e `MINSERT` **no adaptador** (`packages/dxf/src/blocks.ts`); `core` e as formas
  neutras de `Drawing` não mudam. Só `LINE`, `LWPOLYLINE` e `POLYLINE` dentro dos blocos; o resto segue
  ignorado e contado (arcos, círculos, hachuras, textos, cotas, `XREF`).
- Transformação: `p' = inserção + R·S·(p − ponto-base)`; escala negativa espelha; camada `0` dentro do
  bloco herda a do `INSERT`; normal de extrusão aceita só (0,0,±1).
- Resolução **no fim da leitura**, sem supor a ordem das seções (entrada hostil).
- **Limites de sanidade** (valores a fixar na implementação): profundidade de aninhamento, número de
  blocos, ciclo recusado por pilha de nomes. O total expandido conta contra `MAX_ENTITIES` e
  `MAX_VERTICES` já existentes, **calculado antes de copiar** (bomba de expansão recusada sem alocar).
  Escala e ângulo finitos; coordenada transformada dentro de `MAX_COORD`.
- Mensagens de recusa nunca repetem nome de bloco nem texto do arquivo. Sem dependência de terceiros.
- O limite de vértices vale o do código (`limits.ts`: 500.000); o ADR 0007 diz 1.000.000 e fica corrigido
  por esta nota.
- Se, mesmo com blocos, o arquivo passar dos limites, a saída é exportar do CAD um DXF só com as camadas
  necessárias; o app orienta isso na mensagem de recusa.

## Segurança

É a maior superfície nova do leitor: **Defender antes de implementar** (sobre esta proposta) e depois; **Eren** no
fim do bloco.

## Testes exigidos (hostis)

`INSERT` simples (translação, rotação 90° e 45°, escala 2, espelho); ponto-base não nulo; camada `0`
herdada; aninhamento no limite (aceito) e acima (recusado); ciclo A→B→A; bloco inexistente; `MINSERT`
1×1 e 2×3, e bomba de expansão recusada antes de alocar; escala 0 ou NaN, rotação infinita, coordenada
acima do teto; `BLOCKS` depois de `ENTITIES`; `ENDBLK` ausente; nada do arquivo nas mensagens; arquivo
sem `INSERT` lê como antes. DXF sintéticos gerados por `write.ts`/`samples.ts`.
