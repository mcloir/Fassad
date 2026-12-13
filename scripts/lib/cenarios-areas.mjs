/**
 * Cenários da Fase 5 (ADR 0008): áreas desenhadas, regiões automáticas e quantitativo de tela.
 * Só o projeto de exemplo sintético.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function exampleFacadeUrl(page, base) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  return `${page.url()}/fachadas/f1`;
}

async function drawRect(page) {
  const box = await page.getByRole('application').boundingBox();
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
  for (const [fx, fy] of [
    [0.2, 0.25],
    [0.6, 0.25],
    [0.6, 0.6],
    [0.2, 0.6],
  ]) {
    const [x, y] = at(fx, fy);
    await page.mouse.click(x, y);
    await sleep(120);
  }
}

export async function runAreasScenarios({ page, base, rec, tag }) {
  const facadeUrl = await exampleFacadeUrl(page, base);
  // As áreas ficam em Mapa e ajuste, na visão "Áreas de corte e tela".
  await page.goto(`${facadeUrl}/mapa`);
  await page.getByRole('radio', { name: 'Áreas de corte e tela' }).click();
  await sleep(300);
  await rec.shot(page, 'vazio', 'areas-vazio', tag);
  await page.getByRole('button', { name: 'Mostrar regiões automáticas' }).click();
  await sleep(400);
  await rec.shot(page, 'cheio', 'areas-regioes-automaticas', tag);
  await page.getByRole('button', { name: 'Aceitar' }).first().click();
  await sleep(500);
  await rec.shot(page, 'cheio', 'areas-aceita', tag);
  await page.getByRole('button', { name: 'Desenhar área' }).click();
  await drawRect(page);
  await rec.shot(page, 'cheio', 'areas-desenhando', tag);
  await page.getByRole('button', { name: 'Concluir área' }).click();
  await sleep(500);
  await rec.shot(page, 'cheio', 'areas-desenhada', tag);
  await page.getByRole('button', { name: 'Travar' }).click();
  await sleep(400);
  await rec.shot(page, 'cheio', 'areas-travada', tag);
  await page.goto(`${facadeUrl.replace(/\/fachadas\/.*/, '')}/quantitativos`);
  await sleep(500);
  await rec.shot(page, 'cheio', 'quantitativo-tela', tag);
}
