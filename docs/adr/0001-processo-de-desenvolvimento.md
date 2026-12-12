# ADR 0001 — Processo de desenvolvimento (agentes, ciclo BOSS e revisão de segurança)

- Status: aceito
- Data: 2026-12-12

## Contexto

O dono do projeto desenvolve o Staterly e o Cronian com um processo próprio: divisão do trabalho
por modelo, um testador cego (BOSS) com travas, revisores de código e de segurança sem acesso à
justificativa de quem implementou, e limites automáticos de qualidade. O Fassad é um repositório
**público**, com colaboradores, e trata de projetos protegidos por propriedade intelectual.

## Decisão

Adotar o mesmo processo, adaptado ao Fassad:

- **Agentes** em `.claude/agents/`: `planejador` (decide), `executor` e `mecanico` (aplicam),
  `implementador` (codifica o que já está especificado), `triagem` e `BOSS` (testadores cegos),
  `arquiteto` (revisor de código cego), `Defender` (revisor de segurança) e `Eren` (atacante cego).
- **Modelos:** Sonnet, esforço médio, para pensar e planejar; Haiku para executar. O BOSS, o
  Defender e o Eren rodam em Sonnet com esforço baixo.
- **Ciclo executor × BOSS** com as travas de `boss.config.json` (rodadas por porte, sem progresso,
  defeito repetido, 90 minutos), registro em `DEFEITOS.md` e `scripts/boss-registrar.mjs`.
- **Limites de código:** 500 linhas por arquivo, 100 por função, complexidade 20, `jscpd`, `knip` e
  pisos de cobertura, com baseline que só encolhe.
- **Segurança em duas camadas:** `Defender` (código e propostas, 16 grupos, até 5 rodadas) e
  `Eren` (app em execução, até 5 rodadas), com arbitragem do usuário se sobrar achado.

### Diferenças em relação ao Staterly e ao Cronian

- **Push só a pedido.** O Staterly tem autorização permanente de commit e push. No Fassad, por ser
  público e lidar com projetos protegidos, o commit é automático ao fim da solicitação, mas o push
  não.
- **Dado de projeto real é achado crítico** para o `arquiteto` e para o `Defender`.
- O Fassad não tem backend, nuvem, dinheiro nem anúncios; os agentes foram ajustados a isso
  (importadores de DXF e planilha, fórmulas em exportações, metadados).
- O script `gerar-evidencias.mjs` ainda não existe: nasce com a primeira tela.

## Consequências

- Todo colaborador, humano ou agente, segue `CLAUDE.md`; mudanças nas regras são ADR novo.
- O que depende de código ainda inexistente (scripts, lint, testes de app) está marcado como
  pendente em `CLAUDE.md`, não como funcionando.
