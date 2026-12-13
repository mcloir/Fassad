/**
 * Cenários da Fase 3 (ADR 0006): mapa de espessura e de classes, inspeção de ponto e quantitativos.
 * Só dados sintéticos (projeto de exemplo gerado pelo app).
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function exampleProject(page, base) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  return page.url();
}

async function populated(page, rec, tag, projectUrl) {
  await page.goto(projectUrl);
  await page.goto(`${page.url()}/geometria/f1`);
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await page.getByRole('link', { name: 'Ver mapa' }).click();
  await page.waitForURL(/\/decisao\/[^/]+$/);
  await sleep(500);
  await rec.shot(page, 'cheio', 'mapa-classes', tag);
  await page.getByRole('radio', { name: 'Espessura', exact: true }).click();
  await sleep(300);
  await rec.shot(page, 'cheio', 'mapa-espessura', tag);
  await page.getByRole('button', { name: 'Usar o mais saliente' }).click();
  await sleep(300);
  await rec.shot(page, 'cheio', 'decisao-ponto-critico', tag);
  // A aba já abre ancorada no ponto mais saliente; com corte de 10 mm o Δ muda e pode ser aplicado.
  await page.getByLabel('Corte no ponto (mm)').fill('10');
  await sleep(200);
  await page.getByRole('button', { name: 'Aplicar Δ à fachada' }).click();
  await sleep(500);
  await rec.shot(page, 'cheio', 'decisao-delta-aplicado', tag);
  await page.getByRole('button', { name: /^Remover$/ }).click();
  await page.getByRole('button', { name: 'Zerar' }).click();
  await page.getByRole('radio', { name: 'Classes' }).click();
  await page.getByRole('application').click({ position: { x: 200, y: 260 } });
  await sleep(300);
  await rec.shot(page, 'cheio', 'mapa-inspecao', tag);
  await page.goto(`${projectUrl}/relatorios`);
  await page.waitForURL(/\/relatorios$/);
  await sleep(300);
  await rec.shot(page, 'cheio', 'quantitativos-todas', tag);
  await page.getByLabel('Fachada').selectOption({ label: 'Norte' });
  await sleep(300);
  await rec.shot(page, 'cheio', 'quantitativos-fachada', tag);
}

/** Projeto novo: fachada sem pavimentos nem arames, e projeto sem fachadas. */
async function empty(page, base, rec, tag) {
  await page.goto(`${base}/projetos/novo`);
  await page.getByLabel('Nome do projeto').fill('Projeto para o mapa vazio (sintético)');
  await page.getByRole('button', { name: 'Criar projeto' }).click();
  await page.waitForURL(/\/projetos\/(?!novo)[^/]+$/);
  const url = page.url();
  await page.goto(`${url}/relatorios`);
  await sleep(300);
  await rec.shot(page, 'vazio', 'quantitativos-sem-fachadas', tag);
  await page.goto(`${url}/geometria`);
  await page.getByLabel('Nome da nova fachada').fill('Fachada B');
  await page.getByLabel('Largura (m)').fill('8');
  await page.getByRole('button', { name: 'Adicionar fachada' }).click();
  await sleep(400);
  await page.getByRole('link', { name: /^Fachada B/ }).click();
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await page.getByRole('link', { name: 'Ver mapa' }).click();
  await page.waitForURL(/\/decisao\/[^/]+$/);
  await sleep(300);
  await rec.shot(page, 'vazio', 'mapa-sem-medidas', tag);
}

export async function runMapScenarios({ page, base, rec, tag }) {
  const projectUrl = await exampleProject(page, base);
  await populated(page, rec, tag, projectUrl);
  await empty(page, base, rec, tag);
}
