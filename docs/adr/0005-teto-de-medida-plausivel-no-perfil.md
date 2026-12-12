# ADR 0005: Teto de medida plausível no perfil

Status: aceito. Complementa o [ADR 0004](0004-levantamento-por-planilha-e-digitacao.md).

## Contexto

A faixa fixa do levantamento (0 a 10.000 mm, ADR 0004) só barra lixo evidente. Uma medida de
5.000 mm ou digitada com vírgula a mais passa por válida e distorce espessuras, áreas e
quantitativos. O limite do que é plausível depende do projeto, então não pode ser fixo no código
(CLAUDE.md: parâmetros vêm do perfil; não inventar dado técnico).

## Decisão

- Novo campo do perfil: `levantamento.medidaMaximaMm` (mm), positivo até 10.000, ou `null` = sem teto.
- **Importação e grade recusam** medida acima do teto, com mensagem que cita o limite do perfil e
  nunca o valor digitado ("Se estiver certa, aumente o limite no perfil"). Na planilha a linha entra
  na lista de recusadas; na grade a célula fica marcada e o erro aparece acima da tabela. Igual ao teto é aceito.
- Zero continua aceito, com o aviso já existente na conferência (parede rente ao arame é possível).
- O perfil de exemplo traz **500 mm, rotulado como valor de exemplo, não norma**: o usuário confere
  no projeto. Perfis sem o campo (arquivos gravados antes) leem como `null`, sem teto, e nada migra.
- A faixa fixa de 0 a 10.000 mm continua valendo por baixo, como defesa de entrada.

## Consequências

- Tela de perfil ganha o grupo "Levantamento de campo" com o campo opcional.
- `parseMeasure(cell, tetoMm)` recebe o teto; `readSurveyTable` o lê de `projeto.perfil`.
- Mudar o teto não reavalia medidas já gravadas: vale para novas entradas.
- Testes cobrem o limite exato (500 aceito, 500,01 recusado), teto vazio e perfil antigo.
