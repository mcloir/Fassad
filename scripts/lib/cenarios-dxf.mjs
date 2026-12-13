/**
 * Cenários da Fase 4 (ADR 0007): importação de DXF e proposta de arames. Só dados sintéticos: o DXF
 * de samples/ é gerado por código e os arquivos inválidos são texto fabricado aqui.
 */
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function exampleFacade(page, base) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  return `${page.url()}/fachadas/f1`;
}

async function pick(page, file) {
  await page.locator('input[type=file]').setInputFiles(file);
  await sleep(500);
}

/** DXF mínimo (contorno em quatro linhas), sem unidade declarada. */
function tinyDxf() {
  const line = (x1, y1, x2, y2) =>
    `0\nLINE\n8\nCONTORNO\n10\n${x1}\n20\n${y1}\n11\n${x2}\n21\n${y2}`;
  const body = [
    line(0, 0, 8000, 0),
    line(8000, 0, 8000, 6000),
    line(8000, 6000, 0, 6000),
    line(0, 6000, 0, 0),
  ];
  return Buffer.from(`0\nSECTION\n2\nENTITIES\n${body.join('\n')}\n0\nENDSEC\n0\nEOF\n`);
}

async function proposal(page, rec, tag) {
  await rec.shot(page, 'cheio', 'fachada-esboco', tag);
  await page.getByRole('button', { name: 'Propor arames' }).click();
  await sleep(300);
  await rec.shot(page, 'cheio', 'arames-proposta', tag);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Aplicar proposta' }).click();
  await sleep(500);
  await rec.shot(page, 'cheio', 'arames-aplicados', tag);
}

async function dxfFlow(page, rec, tag, root, facadeUrl) {
  await page.goto(`${facadeUrl}/dxf`);
  await rec.shot(page, 'vazio', 'dxf-sem-arquivo', tag);
  await pick(page, join(root, 'samples', 'fachada-sintetica.dxf'));
  await rec.shot(page, 'cheio', 'dxf-conferencia', tag);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Aplicar à fachada' }).click();
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await sleep(500);
  await rec.shot(page, 'cheio', 'dxf-aplicado', tag);
}

/** Fachada nova criada direto do desenho, sem cadastro prévio. */
async function dxfNewFacade(page, rec, tag, root, facadeUrl) {
  const projectUrl = facadeUrl.replace(/\/fachadas\/f1$/, '');
  await page.goto(`${projectUrl}/importar`);
  await rec.shot(page, 'vazio', 'importar-dxf-opcoes', tag);
  await page.goto(`${projectUrl}/importar/dxf/nova`);
  await pick(page, join(root, 'samples', 'fachada-sintetica.dxf'));
  await rec.shot(page, 'cheio', 'dxf-nova-conferencia', tag);
  await page.getByRole('button', { name: 'Criar fachada' }).click();
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await sleep(500);
  await rec.shot(page, 'cheio', 'dxf-nova-criada', tag);
}

async function dxfErrors(page, rec, tag, facadeUrl) {
  const bad = [
    ['dxf-dwg', 'desenho.dwg', 'AC1032\u0000\u0000\u0000dados'],
    ['dxf-mal-formado', 'desenho.dxf', 'isto não é um dxf'],
    ['dxf-binario', 'desenho.dxf', 'AutoCAD Binary DXF\r\n\u001a\u0000'],
  ];
  for (const [name, file, content] of bad) {
    await page.goto(`${facadeUrl}/dxf`);
    await pick(page, {
      name: file,
      mimeType: 'application/octet-stream',
      buffer: Buffer.from(content, 'latin1'),
    });
    await rec.shot(page, 'erro', name, tag);
  }
  await page.goto(`${facadeUrl}/dxf`);
  await pick(page, { name: 'desenho.dxf', mimeType: 'text/plain', buffer: tinyDxf() });
  await rec.shot(page, 'erro', 'dxf-sem-unidade', tag);
}

export async function runDxfScenarios({ page, base, root, rec, tag }) {
  const facadeUrl = await exampleFacade(page, base);
  await page.goto(facadeUrl);
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await proposal(page, rec, tag);
  await dxfErrors(page, rec, tag, facadeUrl);
  await dxfFlow(page, rec, tag, root, facadeUrl);
  await dxfNewFacade(page, rec, tag, root, facadeUrl);
}
