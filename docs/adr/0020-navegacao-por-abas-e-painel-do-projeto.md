# ADR 0020: Navegação por abas e painel inicial do projeto

Status: **proposto** (recomendações do planejador aceitas pelo dono; nada implementado). Reposiciona
cartões decididos nos ADRs 0004, 0006, 0009 e 0010 sem mudar nenhuma regra de cálculo.

## Contexto

O projeto abre numa página única com cerca de 8 cartões, e as telas por fachada ficam soltas. O dono
pediu uma tela inicial com imagens das fachadas e dados resumidos (um painel de indicadores) e abas por
natureza da função.

## Decisão

- **Abas do projeto** (`ProjectLayout`, rotas aninhadas): Painel, Importar, Geometria, Formulários,
  Decisão, Relatórios, Parâmetros e Projeto.
  - Painel: indicadores, miniaturas, áreas por classe, progresso, alertas e cenários.
  - Importar: arquivo de projeto, perfil avulso e DXF.
  - Geometria: fachadas, pavimentos, arames, pontos de medição, vãos e juntas.
  - Formulários: planilha-modelo, planilha preenchida, PDF, foto, grade de digitação e conferência.
    Toda coleta e edição de medidas fica aqui; "Importar" só traz projeto, perfil e geometria.
  - Decisão: mapa, ponto crítico, ajuste livre, cenários, comparação e áreas ([ADR 0022](0022-aba-decisao-ponto-critico-elevacao-cenarios-e-ima.md)).
  - Relatórios: quantitativos e exportações. Parâmetros: perfil. Projeto: renomear, exportar, excluir.
- **`TabNav`** usa links com `aria-current="page"`, não `tablist` (são rotas). Cor nunca é a única pista;
  no celular a barra rola na horizontal.
- **Rotas antigas redirecionam** para as novas (`Navigate replace`), com teste que percorre todas.
- **Resultados calculados uma vez** no layout (`useProjectResults`) e compartilhados entre as abas.
- **Painel:** todo número vem das funções do `core` que já alimentam Quantitativos (`projectQuantities`,
  `thicknessStats`/`combineMeans`, `meshQuantity`, `summarize`, `missingPoints`, `compareQuantities`).
  Espessura média sem dado mostra "sem dado", nunca 0. Alertas são tipados no `core`
  (`dashboard.ts: projectAlerts`) e o texto em PT-BR fica na web.
- **Miniaturas** pelo `drawMap` (classes), com `role="img"` e rótulo textual; sem dado ou proporção
  extrema usam o esboço ou um espaço reservado com texto.
- **A lista de projetos continua leve** (nome, progresso, data) e traz um cartão "Continuar" com o último
  projeto aberto; só ele calcula superfície.
- `docs/design.md` ganha `TabNav`, a seção do painel e `ui/charts.tsx` (barras com texto equivalente).

## Consequências

- Nenhuma regra de cálculo muda. Quantitativos e Painel mostram os mesmos números.
- Cartões mudam de rota: ADRs 0004 (formulário), 0006 (mapa), 0009 (cenários) e 0010 (planilha) valem
  como estão; só mudam de lugar.

## Testes

Redirecionamento de cada rota antiga; números do Painel iguais aos de Quantitativos; alertas nos limites
exatos (`noDataM2 = 0` não dispara, `0,01` dispara); progresso `99,6%` exibe 99% e só `n = N` exibe 100%.

## Emenda: menu lateral recolhível

As abas horizontais (barra superior e abas do projeto) foram substituídas por um **menu lateral recolhível**, como no Cronian: grupo "App" (Projetos, Aparência) e, dentro de um projeto, o grupo "Projeto" com as mesmas seções, na mesma ordem. O botão recolhe e reabre o menu (fica uma faixa estreita com o botão) e a escolha é gravada no navegador (`fassad:menu-aberto`). Em telas estreitas o menu vem acima do conteúdo. Código: `routes/SideNav.tsx`.
