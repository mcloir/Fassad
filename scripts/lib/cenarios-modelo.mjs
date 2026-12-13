/**
 * Cenários da importação de modelo 3D (ADR 0026). Só dados sintéticos: o OBJ é texto fabricado aqui
 * (duas paredes em profundidades diferentes e uma janela), em metros, com Z para cima.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Quadrilátero no plano y = `y`, de x0..x1 e z0..z1 (índices a partir de `base`, base 1). */
function quad(base, x0, x1, z0, z1, y) {
  return {
    v: [`v ${x0} ${y} ${z0}`, `v ${x1} ${y} ${z0}`, `v ${x1} ${y} ${z1}`, `v ${x0} ${y} ${z1}`],
    f: `f ${base} ${base + 1} ${base + 2} ${base + 3}`,
  };
}

function sampleObj() {
  const wall1 = quad(1, 0, 10, 0, 9, 0);
  const wall2 = quad(5, 10, 16, 0, 9, 0.3);
  const win = quad(9, 2, 3, 1, 2.2, -0.05);
  return Buffer.from(
    [
      '# modelo sintético',
      ...wall1.v,
      ...wall2.v,
      ...win.v,
      'g Parede A',
      wall1.f,
      'g Parede B recuada',
      wall2.f,
      'g Janela',
      win.f,
      '',
    ].join('\n'),
  );
}

async function pick(page, file) {
  await page.locator('input[type=file]').setInputFiles(file);
  await sleep(600);
}

async function chooseUnit(page) {
  await page.getByRole('radio', { name: 'm', exact: true }).click();
  await page.getByRole('radio', { name: 'Z para cima' }).click();
  await sleep(800);
}

export async function runModeloScenarios({ page, base, rec, tag }) {
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Criar projeto de exemplo' }).click();
  await page.waitForURL(/\/projetos\/[^/]+$/);
  const projectUrl = page.url();
  await page.goto(`${projectUrl}/importar`);
  await rec.shot(page, 'vazio', 'importar-modelo-opcoes', tag);
  await page.goto(`${projectUrl}/importar/modelo/nova`);
  await rec.shot(page, 'vazio', 'modelo-sem-arquivo', tag);
  await pick(page, { name: 'modelo.obj', mimeType: 'text/plain', buffer: sampleObj() });
  await rec.shot(page, 'cheio', 'modelo-sem-unidade', tag);
  await chooseUnit(page);
  await rec.shot(page, 'cheio', 'modelo-superficies', tag);
  await page.getByLabel('Papel da superfície 1').selectOption('contorno');
  await page.getByLabel('Papel da superfície 2').selectOption('contorno');
  await page.getByLabel('Papel da superfície 3').selectOption('vao');
  await page.getByLabel(/Cotas dos pisos/).fill('3000; 6000');
  await sleep(500);
  await rec.shot(page, 'cheio', 'modelo-conferencia', tag);
  await page.getByRole('button', { name: 'Criar fachada' }).click();
  await page.waitForURL(/\/geometria\/[^/]+$/);
  await sleep(500);
  await rec.shot(page, 'cheio', 'modelo-criada', tag);
  await page.goto(`${projectUrl}/importar/modelo/nova`);
  await pick(page, { name: 'ruim.obj', mimeType: 'text/plain', buffer: Buffer.from('v 1 2\n') });
  await chooseUnit(page);
  await rec.shot(page, 'erro', 'modelo-mal-formado', tag);
  await page.goto(`${projectUrl}/importar/modelo/nova`);
  await pick(page, {
    name: 'bin.obj',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from([0x76, 0, 0x20]),
  });
  await chooseUnit(page);
  await rec.shot(page, 'erro', 'modelo-binario', tag);
}
