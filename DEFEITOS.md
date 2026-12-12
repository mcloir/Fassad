# Defeitos apontados pelo BOSS

Registro das rodadas do ciclo executor × BOSS (ver `CLAUDE.md` e
[ADR 0001](docs/adr/0001-processo-de-desenvolvimento.md)). Uma seção por tarefa; dentro dela, uma por rodada.
Riscos aceitos pelo usuário após o `Defender` ou o `Eren` também são registrados aqui.

**Este arquivo é público: nunca cite nome de cliente, obra ou dado de projeto real.**

Modelo:

```
## <tarefa> — AAAA-MM-DD

### Rodada 1
| id | severidade | onde | defeito | decisão |
| -- | ---------- | ---- | ------- | ------- |
| D1 | alta | Mapa de espessura · cheio · desktop | … | corrigido / adiado pelo usuário |

Resultado: REPROVADO | APROVADO
```

## Fase 1 — Projetos, fachadas, pavimentos e perfil — 2026-12-12

### Rodada 1

Triagem: textos "Vazio: a definir." e a nota do afastamento entre telas no perfil, ambos
intencionais (PROMPT-APP §5 e §12, item 2); mantidos.

| id  | severidade | onde                           | defeito                                              | decisão                                          |
| --- | ---------- | ------------------------------ | ---------------------------------------------------- | ------------------------------------------------ |
| D1  | media      | Fachada · celular · pavimentos | lixeira pequena, na linha de baixo, linhas altas     | corrigido                                        |
| D2  | media      | Projetos · cheio               | cópia importada com o mesmo nome do original         | corrigido (sufixo "(cópia)")                     |
| D3  | minor      | Projeto · celular              | nome cortado no campo ao lado de "Renomear"          | corrigido                                        |
| D4  | minor      | Projeto, Fachada, Perfil       | "Projetos" não destacado na barra nas telas internas | corrigido                                        |
| D5  | minor      | Perfil · Referências e juntas  | campos sem separador de milhar                       | mantido: num campo, "2.000" seria lido como 2 mm |

Resultado: REPROVADO (o BOSS escreveu APROVADO, mas havia 2 defeitos médios)

### Rodada 2

Triagem: "-10 mm" na espessura (medida abaixo da partida); repetido pelo BOSS como D1.

| id  | severidade | onde                                 | defeito                                              | decisão                                                                       |
| --- | ---------- | ------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| D1  | media      | Espessura · medida abaixo da partida | "-10 mm" sem explicar o sinal                        | corrigido: o resultado de corte diz quanto remover e explica o valor negativo |
| D2  | minor      | Perfil · Referências e juntas        | sem separador de milhar nos campos                   | mantido (ver rodada 1, D5)                                                    |
| D3  | minor      | Projetos · cheio                     | cópia e original com dados iguais; sem ação na linha | mantido: o sufixo "(cópia)" distingue; excluir fica na tela do projeto        |

Resultado: REPROVADO (o BOSS escreveu APROVADO, mas havia 1 defeito médio)

### Rodada 3

Triagem: título "Espessura em um ponto" repetido na tela (corrigido); "-10 mm" já explicado na tela.

| id  | severidade | onde                          | defeito                                                | decisão                                                 |
| --- | ---------- | ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------- |
| D1  | media      | Fachada · pavimentos          | cotas com casas decimais diferentes ("21 m", "32,6 m") | corrigido: cota e altura na lista sempre com duas casas |
| D2  | media      | Perfil · Cálculo e otimização | pesos e teto de células sem unidade nem explicação     | corrigido: "(relativo)", "(quantidade)" e dicas         |
| D3  | minor      | Perfil · Referências e juntas | sem separador de milhar                                | mantido (ver rodada 1, D5)                              |
| D4  | minor      | Projetos · cheio              | ordem dos projetos de mesma data muda entre telas      | corrigido: desempate pelo nome                          |
| D5  | minor      | Perfil · Salvar desabilitado  | sem explicar por que está desabilitado                 | corrigido: "Nenhuma alteração para salvar"              |

Resultado: REPROVADO (o BOSS escreveu APROVADO, mas havia 2 defeitos médios)

### Rodada 4

Triagem: nenhum achado objetivo.

| id  | severidade | onde                           | defeito                                     | decisão                          |
| --- | ---------- | ------------------------------ | ------------------------------------------- | -------------------------------- |
| D1  | minor      | Fachada · pavimentos           | altura escrita duas vezes (campo e legenda) | corrigido: legenda só com a cota |
| D2  | minor      | Espessura                      | não diz se acompanha o perfil do projeto    | corrigido: "calculadora avulsa"  |
| D3  | minor      | Perfil · limites fora de ordem | o campo mínimo não fica marcado             | corrigido                        |

Resultado: APROVADO

## Fase 1 — revisão de segurança — 2026-12-12

- Defender (código): SEGURO na rodada 1, sem achados.
- Eren rodada 1: 1 achado baixo (`cabecalhos-sem-csp-frame`: servidor de desenvolvimento sem CSP e
  sem proteção contra moldura). Corrigido: CSP própria do dev (só as aberturas do HMR),
  `frame-ancestors 'none'` e `X-Frame-Options: DENY` no dev e no preview, com teste.
- Eren rodada 2: RESISTIU. Fica registrado, como endurecimento futuro, o `'unsafe-inline'` em
  `script-src` só no servidor de desenvolvimento (exigência do HMR do Vite; o build não tem).
