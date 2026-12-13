/**
 * Cenários do levantamento de campo (Fase 2, ADR 0004): grade de digitação, arames, importação da
 * planilha (XLSX e CSV de samples/) e os arquivos inválidos. Só dados sintéticos.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Escolhe um arquivo na tela do projeto e espera a conferência (ou a mensagem de erro). */
async function pick(page, file) {
  await page.locator('input[type=file]').setInputFiles(file);
  await sleep(500);
}

/** CSV de samples/ com a medida do primeiro ponto trocada (gera "medidas que vão mudar"). */
function csvWithChange(root) {
  const text = readFileSync(join(root, 'samples', 'levantamento-sintetico.csv'), 'utf8');
  const lines = text.split('\r\n');
  const i = lines.findIndex((l) => l.startsWith('f1:f1-p01:f1-a01:alvenaria;'));
  const fields = lines[i].split(';');
  fields[7] = '199,5';
  lines[i] = fields.join(';');
  return Buffer.from(lines.join('\r\n'));
}

async function grid(page, rec, tag, projectUrl) {
  await page.goto(projectUrl);
  await page.goto(`${projectUrl}/formularios/f1/grade`);
  await page.waitForURL(/\/grade$/);
  await rec.shot(page, 'cheio', 'levantamento-grade', tag);
  const cell = page.locator('[data-cell="2:1"]');
  await cell.fill('1.400');
  await cell.press('Tab');
  await sleep(300);
  await rec.shot(page, 'erro', 'levantamento-grade-medida-ambigua', tag);
  await cell.fill('141,5');
  await cell.press('Enter');
  await sleep(300);
  await rec.shot(page, 'cheio', 'levantamento-grade-medida-gravada', tag);
}

async function wires(page, rec, tag, projectUrl) {
  await page.goto(projectUrl);
  await page.goto(`${page.url()}/geometria/f1`);
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await page.getByLabel('Rótulo do novo arame').fill('N1');
  await page.getByLabel('Posição do novo arame (m)').fill('23');
  await page.getByRole('button', { name: 'Adicionar arame' }).click();
  await sleep(400);
  await rec.shot(page, 'erro', 'arame-rotulo-repetido', tag);
  await page.getByLabel('Rótulo do novo arame').fill('N14');
  await page.getByLabel('Posição do novo arame (m)').fill('23');
  await page.getByRole('button', { name: 'Adicionar arame' }).click();
  await sleep(400);
  await rec.shot(page, 'cheio', 'fachada-arame-novo', tag);
}

async function imports(page, rec, tag, root, projectUrl) {
  const samples = join(root, 'samples');
  await page.goto(`${projectUrl}/formularios/conferir`);
  await rec.shot(page, 'vazio', 'levantamento-conferencia-sem-arquivo', tag);
  await page.goto(`${projectUrl}/formularios`);
  await pick(page, join(samples, 'levantamento-com-erros.csv'));
  await rec.shot(page, 'cheio', 'levantamento-conferencia-com-erros', tag);
  await page.goto(`${projectUrl}/formularios`);
  await pick(page, { name: 'planilha.csv', mimeType: 'text/csv', buffer: csvWithChange(root) });
  await rec.shot(page, 'cheio', 'levantamento-conferencia-sobrescritas', tag);
  await page.goto(`${projectUrl}/formularios`);
  await pick(page, join(samples, 'levantamento-sintetico.xlsx'));
  await rec.shot(page, 'cheio', 'levantamento-conferencia-xlsx', tag);
  await page.getByRole('button', { name: 'Gravar medidas' }).click();
  await sleep(500);
  await rec.shot(page, 'cheio', 'levantamento-gravado', tag);
  const bad = [
    ['levantamento-arquivo-xlsx-invalido', 'planilha.xlsx', XLSX, 'isto não é um xlsx'],
    ['levantamento-csv-sem-cabecalho', 'planilha.csv', 'text/csv', 'a;b\n1;2'],
    ['levantamento-extensao-invalida', 'planilha.txt', 'text/plain', 'texto'],
  ];
  for (const [name, file, mimeType, content] of bad) {
    await page.goto(`${projectUrl}/formularios`);
    await pick(page, { name: file, mimeType, buffer: Buffer.from(content) });
    await rec.shot(page, 'erro', name, tag);
  }
}

/** Projeto novo, sem arames: cartão de levantamento desabilitado e a grade vazia. */
async function emptyProject(page, base, rec, tag) {
  await page.goto(`${base}/projetos/novo`);
  await page.getByLabel('Nome do projeto').fill('Projeto sem arames (sintético)');
  await page.getByRole('button', { name: 'Criar projeto' }).click();
  await page.waitForURL(/\/projetos\/(?!novo)[^/]+$/);
  const projectUrl = page.url();
  await page.goto(`${projectUrl}/geometria`);
  await page.getByLabel('Nome da nova fachada').fill('Fachada A');
  await page.getByLabel('Largura (m)').fill('10');
  await page.getByRole('button', { name: 'Adicionar fachada' }).click();
  await sleep(400);
  await page.goto(`${projectUrl}/formularios`);
  await rec.shot(page, 'vazio', 'projeto-sem-levantamento', tag);
  await page.goto(`${projectUrl}/geometria`);
  await page.getByRole('link', { name: /^Fachada A/ }).click();
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await page.getByRole('link', { name: 'Digitar medidas' }).click();
  await page.waitForURL(/\/grade$/);
  await rec.shot(page, 'vazio', 'levantamento-grade', tag);
}

/** Pontos de medição (ADR 0021): projeto antigo, cota definida, segundo ponto e grade por ponto. */
async function measurementPoints(page, base, rec, tag) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  await page.goto(`${page.url()}/geometria/f1`);
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await rec.shot(page, 'cheio', 'fachada-pontos-medicao-legado', tag);
  await page.getByLabel('Cota da alvenaria acima do piso (mm)').fill('1400');
  await page.getByRole('button', { name: 'Definir cota' }).click();
  await sleep(400);
  await page.getByLabel('Novo ponto').fill('Concreto');
  await page.getByLabel('Cota acima do piso (mm)').last().fill('1400');
  await page.getByRole('button', { name: 'Acrescentar' }).click();
  await sleep(400);
  await rec.shot(page, 'erro', 'fachada-pontos-medicao-cota-repetida', tag);
  await page.getByLabel('Cota acima do piso (mm)').last().fill('2500');
  await page.getByRole('button', { name: 'Acrescentar' }).click();
  await sleep(400);
  await rec.shot(page, 'cheio', 'fachada-pontos-medicao', tag);
  await page.getByRole('link', { name: 'Digitar medidas' }).click();
  await page.waitForURL(/\/grade$/);
  await page.getByRole('radio', { name: 'Concreto' }).click();
  await sleep(300);
  await rec.shot(page, 'vazio', 'levantamento-grade-ponto-sem-medidas', tag);
}

export async function runSurveyScenarios({ page, base, root, rec, tag }) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  const projectUrl = page.url();
  await grid(page, rec, tag, projectUrl);
  await wires(page, rec, tag, projectUrl);
  await imports(page, rec, tag, root, projectUrl);
  await emptyProject(page, base, rec, tag);
  await measurementPoints(page, base, rec, tag);
}
