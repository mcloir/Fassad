# Pendências para o usuário arbitrar

Execução autônoma das Fases 4 a 9 (usuário ausente). Aqui entram só as demandas que dependem de
decisão do usuário: travas do ciclo, achados que sobraram nas rodadas máximas, subagentes sem limite
e perguntas em aberto do PROMPT-APP §12. Nada foi enviado ao remoto (o push só acontece a pedido).

## Estado da execução autônoma (para retomar se o contexto reiniciar)

- Missão: Fases 4 a 9 do `docs/PROMPT-APP.md`, uma por vez, sem push. Cada fase: ADR, núcleo + testes,
  telas, `pnpm exec eslint .`, `pnpm lint:unused`, `pnpm format:check`, `npx vitest run`, `pnpm build`,
  evidências, triagem, BOSS, arquiteto, Defender (até SEGURO), Eren, commit com o trailer do CLAUDE.md.
- Fase 4: commitada (b842358; BOSS rodada 5 barrada pela trava, ver abaixo). Faxina da Fase 4 (arquiteto A4, A6, A7, A9) pendente.
- Fase 5: commitada. Faxina pendente (arquiteto A1–A7 da Fase 5; A4, A6, A7, A9 da Fase 4).
- Notas: `jscpd` é bloqueado pelo Windows (rodar os outros gates em separado). Início de fase nova
  usa `--nova-tarefa --liberado-pelo-usuario --porte=grande` (o usuário mandou seguir todas as fases).
- **TRAVA DO CICLO (Fase 4):** "2 rodadas seguidas sem reduzir críticas e altas". O BOSS reprovou a
  rodada 4 (1 alta, 3 médias); todos foram corrigidos, mas a rodada 5 não pôde rodar. Para liberar:
  `node scripts/gerar-evidencias.mjs --nova-tarefa --liberado-pelo-usuario --porte=grande ...`.
  Não editei `boss.config.json`. Enquanto isso a Fase 4 segue só com Defender, arquiteto e Eren.
- Pedido novo do usuário (Fase 7): o formulário PDF leva a distância entre arames; a equipe preenche e, no envio, o sistema atualiza as posições após conferência. Registrado em `docs/PROMPT-APP.md` (Fase 7) e vale para o ADR da fase.
- Fase 5: o script de evidências também recusa rodar sob a trava do ciclo (saída 3), então o BOSS não revisou a Fase 5. A revisão de tela foi feita à mão no navegador de visualização e por Defender, arquiteto e Eren. Para liberar: o usuário roda `node scripts/gerar-evidencias.mjs --nova-tarefa --liberado-pelo-usuario`.
- Fase 6 commitada. Perguntas abertas ao dono (ADR 0009): Δ por pavimento e tolerância de prumo (§12 item 4); se área "cheia" deve ser exigida; faixa, passo e pesos do plano ótimo (perfil vem vazio); continuidade com esquadrias e juntas (não implementada). Faxina pendente: arquiteto A1–A4 da Fase 6.
- Fase 7 (ADR 0010): implementada (`packages/forms`, `form-reading.ts`, telas `FormCard`/`FormPhotoPage`/`FormReview`). **Pergunta ao dono:** o reconhecimento automático de manuscrito ficou de fora (nenhum modelo local honesto foi escolhido; qual biblioteca e licença?). Hoje o usuário digita cada valor olhando o recorte; linha com escrita e sem valor não é gravada. Também em aberto: pontos por arame e pavimento (§12 item 5) e como a equipe identifica os arames em campo (§12 item 6). O QR só é lido onde o navegador tem `BarcodeDetector`; sem ele, o usuário escolhe a folha. Faxina pendente após o arquiteto.
- Fase 8 (ADR 0011): implementada (`export.ts` no core, `report.ts`/`canvas.ts` em `packages/forms`, `write.ts` em `packages/dxf`, `tableXlsx/tableCsv` em `packages/planilha`, tela `ExportCard`). Perguntas ao dono: formato do relatório e camadas do DXF (§12 item 7); o relatório hoje é de uma folha por mapa e usa cores fixas de impressão (laranja, azul, verde, rosa) com hachuras.
- Fase 9 (ADR 0012): PWA offline implementada (service worker só com os arquivos do app, CSP também em meta, teste de pureza do core). Atualizar o app exige uma visita com rede; ícones PNG de instalação ficam para quando houver identidade visual (§12 item 8). Taliscas (ADR 0013): premissa de colunas por arame e passo vertical a confirmar com o dono.
- Faxina parcial (sem mudança de comportamento, commit separado): Fase 9 A3 (CSP em plugin próprio), Fase 8 A7 (tipo Box) e A10 (nome do relatório no core). **Ainda pendentes:** Fase 4 (A4, A6, A7, A9), Fase 5 (A1–A7), Fase 6 (A1–A4), Fase 7 (A2–A8), Fase 8 (A2–A6, A8, A9), Fase 9 (A2, A4). Todas são refatorações; os testes e o `pnpm exec eslint .` são a rede de segurança.
- Faxina 2 (sem mudança de comportamento): Fase 9 A2 parcial (arquivos de `public/` lidos do diretório, `.map` fora do cache; falta `base` do Vite) e A4 (`registerOffline` testável); Fase 7 A3 (payload do QR montado e lido num só módulo, ids com `:` recusados). Persiste a trava do BOSS: o usuário ainda não liberou (`--nova-tarefa --liberado-pelo-usuario`).
- Faxina 3 (sem mudança de comportamento; os números dos testes não mudaram): unidades e arredondamento do core num módulo (`units.ts`, arquiteto A1 do core) e capacidade de folha única no formulário (A1 de forms). **Ainda abertos do arquiteto:** core A2 (`cellArea`), A3 (dividir `export.ts`), A4 (`finish` por tabela), A5 (tolerância de 5 mm da planilha com nome), A6 (dividir `survey.ts`), A7, A8; forms/web A2 (formatador pt-BR único), A3 (elevação SVG compartilhada), A4 (hook de rota), A5 (constantes de layout e legenda), A6 (`thicknessBins`), A7 (validação do QR fora da tela), A8 (dividir `AreasPage`). Itens da web mexem na tela e pedem evidências e BOSS, hoje travados.
- Faxina 4 (sem mudança de comportamento): core A2 (`cellArea`), A4 (soma por `roundTo`), A5 (tolerância da planilha nomeada), A6 (`survey-apply.ts` separado); forms A6 (`thicknessBins` testada) e A7 (`matchSheet`, conferência da folha fora da tela). **Ainda abertos:** core A3 (dividir `export.ts`), A7, A8; forms/web A2, A3, A4, A5, A8 (telas: dependem das evidências e do BOSS).
- BOSS (tarefa nova liberada pelo usuário): rodada 1 REPROVADO (4 médias corrigidas), rodada 2 APROVADO; divergências no DEFEITOS.md. Faxina `AreasPage` (painel automático em `AutoPanel.tsx`) feita. **Ainda abertos, só refatoração de tela e sem defeito aberto:** elevação SVG compartilhada, hook de rota, formatador pt-BR único, constantes de layout e legenda do PDF. Cada um muda a tela e pede nova rodada de evidências e BOSS.

- **Cortes e saques (ADR 0014, proposto):** confirmar formato do corte (DXF ou só digitação), referência da profundidade, largura parcial e tolerância no saque.
- **Pano de ataque (ADR 0015, proposto):** pano é só seleção ou guarda estado de execução? Podem se sobrepor?
