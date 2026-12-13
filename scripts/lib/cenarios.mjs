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
import { runModeloScenarios } from './cenarios-modelo.mjs';
import { runMapScenarios } from './cenarios-mapa.mjs';

/** Telas sem dados (navegador novo, IndexedDB vazio). */
const EMPTY_ROUTES = [
  ['projetos', '/'],
  ['novo-projeto', '/projetos/novo'],
  ['importar-sem-arquivo', '/importar'],
  ['projeto-inexistente', '/projetos/nao-existe'],
  ['aparencia', '/aparencia'],
  ['endereco-inexistente', '/nao-existe'],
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
  await page.goto(`${projectUrl}/geometria/f1`);
  await page.waitForURL(/\/geometria\//);
  await rec.shot(page, 'cheio', 'fachada', tag);
  for (const tab of ['importar', 'geometria', 'formularios', 'decisao', 'relatorios', 'projeto']) {
    await page.goto(`${projectUrl}/${tab}`);
    await sleep(300);
    await rec.shot(page, 'cheio', `aba-${tab}`, tag);
  }
  await page.goto(`${projectUrl}/parametros`);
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

/** Roda todos os cenários num contexto novo do navegador. */
export async function runScenarios({ page, base, root, rec, tag }) {
  for (const [name, route] of EMPTY_ROUTES) {
    await page.goto(base + route);
    await sleep(200);
    await rec.shot(page, 'vazio', name, tag);
  }
  await errors(page, base, rec, tag);
  await full(page, base, root, rec, tag);
  await runSurveyScenarios({ page, base, root, rec, tag });
  await runMapScenarios({ page, base, rec, tag });
  await runDxfScenarios({ page, base, root, rec, tag });
  await runModeloScenarios({ page, base, rec, tag });
  await runAreasScenarios({ page, base, rec, tag });
  await runScenariosFlow({ page, base, rec, tag });
}
