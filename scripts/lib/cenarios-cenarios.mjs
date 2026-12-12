/**
 * Cenários da Fase 6 (ADR 0009): cenários, plano de acabamento deslocado, sugestão e comparação.
 * Só o projeto de exemplo sintético.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function runScenariosFlow({ page, base, rec, tag }) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  const projectUrl = page.url();
  await page.goto(`${projectUrl}/cenarios`);
  await rec.shot(page, 'vazio', 'cenarios-vazio', tag);
  await page.getByRole('button', { name: 'Sugerir plano ótimo' }).click();
  await sleep(300);
  await rec.shot(page, 'erro', 'cenarios-sugestao-sem-perfil', tag);
  await page.getByRole('button', { name: 'Criar a partir do levantamento' }).click();
  await sleep(600);
  await rec.shot(page, 'cheio', 'cenarios-criado', tag);
  await page.getByLabel('Deslocamento do plano de acabamento (mm)').first().fill('10');
  await page.getByRole('button', { name: 'Aplicar deslocamento' }).first().click();
  await sleep(600);
  await rec.shot(page, 'cheio', 'cenarios-deslocado', tag);
  await page.goto(`${projectUrl}/comparar`);
  await sleep(600);
  await rec.shot(page, 'cheio', 'cenarios-comparacao', tag);
}
