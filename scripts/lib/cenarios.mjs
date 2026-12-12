/**
 * Cenários fixos das evidências (CLAUDE.md, ciclo executor × BOSS). Mesmos nomes e mesma ordem a
 * cada rodada; tela ou estado novo ENTRA aqui (só acrescente, não mude os que existem).
 * Só dados sintéticos: o projeto de exemplo do app e samples/projeto-sintetico.fassad.json.
 */
import { join } from 'node:path';
import { runSurveyScenarios } from './cenarios-levantamento.mjs';
import { runAreasScenarios } from './cenarios-areas.mjs';
import { runScenariosFlow } from './cenarios-cenarios.mjs';
import { runDxfScenarios } from './cenarios-dxf.mjs';
import { runMapScenarios } from './cenarios-mapa.mjs';

/** Telas sem dados (navegador novo, IndexedDB vazio). */
const EMPTY_ROUTES = [
  ['projetos', '/'],
  ['novo-projeto', '/projetos/novo'],
  ['importar-sem-arquivo', '/importar'],
  ['projeto-inexistente', '/projetos/nao-existe'],
  ['espessura', '/espessura'],
  ['aparencia', '/aparencia'],
  ['endereco-inexistente', '/nao-existe'],
];

/**
 * Pontos da ferramenta de espessura (valor de partida de exemplo 150 mm; limites 20/50/80 mm).
 * Cobrem cada classe e os limites exatos. `tela` = o ponto também é capturado em imagem.
 */
const POINTS = [
  { medida: '160', nome: 'corte', tela: true },
  { medida: '170', nome: 'limite-minimo' },
  { medida: '182,5', nome: 'camada-unica', tela: true },
  { medida: '200', nome: 'limite-camada' },
  { medida: '215', nome: 'camadas-com-tela', tela: true },
  { medida: '230', nome: 'limite-total' },
  { medida: '240', nome: 'fora-do-admissivel', tela: true },
  { medida: '140', nome: 'medida-abaixo-da-partida' },
];

const INVALID_LIMITS = [
  { nome: 'limite-nao-numerico', valor: 'abc' },
  { nome: 'limites-fora-de-ordem', valor: '60' },
];

/** Arquivos inválidos para a importação (conteúdo sintético, em memória). */
const BAD_FILES = [
  { nome: 'importar-json-invalido', conteudo: '{ isto não é json' },
  {
    nome: 'importar-versao-futura',
    conteudo: JSON.stringify({ formato: 'fassad-projeto', versao: 99, projeto: {} }),
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Resultado da ferramenta de espessura numa linha (texto depois do último campo). */
const resultText = async (page) =>
  (await page.locator('main').innerText())
    .split('Máximo total (mm)')[1]
    ?.trim()
    .replace(/\s+/g, ' ') ?? '';

async function thickness(page, base, rec, tag, table) {
  const measure = () => page.getByLabel(/^Medida em campo/);
  for (const p of POINTS) {
    await page.goto(`${base}/espessura`);
    await measure().fill(p.medida);
    if (p.tela) await rec.shot(page, 'cheio', `espessura-${p.nome}`, tag);
    if (table) table.push(`| ${p.nome} | ${p.medida} | ${await resultText(page)} |`);
  }
  for (const e of INVALID_LIMITS) {
    await page.goto(`${base}/espessura`);
    await measure().fill('200');
    await page.getByLabel(/^Mínimo da camada/).fill(e.valor);
    await rec.shot(page, 'erro', `espessura-${e.nome}`, tag);
    if (table) table.push(`| ${e.nome} | 200 (mínimo = ${e.valor}) | ${await resultText(page)} |`);
  }
}

async function errors(page, base, rec, tag) {
  await page.goto(`${base}/projetos/novo`);
  await page.getByRole('button', { name: 'Criar projeto' }).click();
  await rec.shot(page, 'erro', 'novo-projeto-sem-nome', tag);
  for (const f of BAD_FILES) {
    await page.goto(`${base}/`);
    await page.locator('input[type=file]').setInputFiles({
      name: 'arquivo.fassad.json',
      mimeType: 'application/json',
      buffer: Buffer.from(f.conteudo),
    });
    await sleep(300);
    await rec.shot(page, 'erro', f.nome, tag);
  }
}

/** Projeto de exemplo criado pelo app, suas telas, e a importação do arquivo de samples/. */
async function full(page, base, root, rec, tag) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  await rec.shot(page, 'cheio', 'projeto', tag);
  const projectUrl = page.url();
  await page
    .getByRole('link', { name: /^Norte/ })
    .first()
    .click();
  await page.waitForURL(/\/fachadas\//);
  await rec.shot(page, 'cheio', 'fachada', tag);
  await page.goto(`${projectUrl}/perfil`);
  await rec.shot(page, 'cheio', 'perfil', tag);
  await page.getByLabel(/^Espessura mínima de uma camada/).fill('60');
  await rec.shot(page, 'erro', 'perfil-limites-fora-de-ordem', tag);
  await page.goto(`${base}/`);
  await page
    .locator('input[type=file]')
    .setInputFiles(join(root, 'samples', 'projeto-sintetico.fassad.json'));
  await page.waitForURL(/\/importar$/);
  await rec.shot(page, 'cheio', 'importar-conferencia', tag);
  await page.getByRole('button', { name: 'Importar projeto' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  await page.goto(`${base}/`);
  await rec.shot(page, 'cheio', 'projetos', tag);
}

/** Roda todos os cenários num contexto novo do navegador. `table` só na primeira vez. */
export async function runScenarios({ page, base, root, rec, tag, table }) {
  for (const [name, route] of EMPTY_ROUTES) {
    await page.goto(base + route);
    await sleep(200);
    await rec.shot(page, 'vazio', name, tag);
  }
  await thickness(page, base, rec, tag, table);
  await errors(page, base, rec, tag);
  await full(page, base, root, rec, tag);
  await runSurveyScenarios({ page, base, root, rec, tag });
  await runMapScenarios({ page, base, rec, tag });
  await runDxfScenarios({ page, base, root, rec, tag });
  await runAreasScenarios({ page, base, rec, tag });
  await runScenariosFlow({ page, base, rec, tag });
}
