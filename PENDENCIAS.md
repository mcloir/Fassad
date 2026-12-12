# Pendências para o usuário arbitrar

Execução autônoma das Fases 4 a 9 (usuário ausente). Aqui entram só as demandas que dependem de
decisão do usuário: travas do ciclo, achados que sobraram nas rodadas máximas, subagentes sem limite
e perguntas em aberto do PROMPT-APP §12. Nada foi enviado ao remoto (o push só acontece a pedido).

## Estado da execução autônoma (para retomar se o contexto reiniciar)

- Missão: Fases 4 a 9 do `docs/PROMPT-APP.md`, uma por vez, sem push. Cada fase: ADR, núcleo + testes,
  telas, `pnpm exec eslint .`, `pnpm lint:unused`, `pnpm format:check`, `npx vitest run`, `pnpm build`,
  evidências, triagem, BOSS, arquiteto, Defender (até SEGURO), Eren, commit com o trailer do CLAUDE.md.
- Fase 4: implementada e testada, sem commit; BOSS rodada 4 em andamento. Falta Defender, Eren,
  registro em `DEFEITOS.md` e commit.
- Notas: `jscpd` é bloqueado pelo Windows (rodar os outros gates em separado). Início de fase nova
  usa `--nova-tarefa --liberado-pelo-usuario --porte=grande` (o usuário mandou seguir todas as fases).
- **TRAVA DO CICLO (Fase 4):** "2 rodadas seguidas sem reduzir críticas e altas". O BOSS reprovou a
  rodada 4 (1 alta, 3 médias); todos foram corrigidos, mas a rodada 5 não pôde rodar. Para liberar:
  `node scripts/gerar-evidencias.mjs --nova-tarefa --liberado-pelo-usuario --porte=grande ...`.
  Não editei `boss.config.json`. Enquanto isso a Fase 4 segue só com Defender, arquiteto e Eren.
- Pedido novo do usuário (Fase 7): o formulário PDF leva a distância entre arames; a equipe preenche e, no envio, o sistema atualiza as posições após conferência. Registrado em `docs/PROMPT-APP.md` (Fase 7) e vale para o ADR da fase.
