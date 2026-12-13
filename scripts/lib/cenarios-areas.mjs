/**
 * Cenários do mapa de calor e do corte por ponto (ADR 0028) e do quantitativo de tela.
 * Só o projeto de exemplo sintético.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function exampleFacadeUrl(page, base) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  return `${page.url()}/fachadas/f1`;
}

export async function runAreasScenarios({ page, base, rec, tag }) {
  const facadeUrl = await exampleFacadeUrl(page, base);
  await page.goto(`${facadeUrl}/mapa`);
  await sleep(400);
  await rec.shot(page, 'vazio', 'mapa-calor-elevacao', tag);
  await page.getByRole('radio', { name: 'Tabela' }).click();
  await sleep(300);
  await rec.shot(page, 'cheio', 'mapa-tabela', tag);
  await page.getByRole('radio', { name: 'Elevação' }).click();
  await sleep(300);
  const box = await page.getByRole('application').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await sleep(300);
  await page
    .getByRole('textbox')
    .first()
    .fill('20')
    .catch(() => {});
  await rec.shot(page, 'cheio', 'mapa-corte-ponto', tag);
  await page.goto(`${facadeUrl.replace(/\/fachadas\/.*/, '')}/quantitativos`);
  await sleep(500);
  await rec.shot(page, 'cheio', 'quantitativo-tela', tag);
}
