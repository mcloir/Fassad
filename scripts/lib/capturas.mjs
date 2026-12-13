/**
 * Captura de telas para as evidências do BOSS: imagem inteira, recortes da janela (topo e fim da
 * rolagem), texto da tela e gates de captura (erros de console, rolagem horizontal no celular).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const VIEWPORTS = {
  desktop: { width: 1366, height: 768 },
  largo: { width: 1920, height: 1080 },
  celular: { width: 390, height: 844 },
};

export const MODES = ['claro', 'escuro'];

/** Coletor de problemas e do índice das evidências, de uma execução do script. */
export function createRecorder(outDir) {
  const problems = [];
  const index = [];

  function track(page, label) {
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`[console:${label}] ${m.text().slice(0, 300)}`);
    });
    page.on('pageerror', (e) =>
      problems.push(`[exceção:${label}] ${String(e.message).slice(0, 300)}`),
    );
  }

  /** `tag` = "<vp>-<modo>"; o nome do arquivo é "<cenário>-<tela>-<vp>-<modo>". */
  async function shot(page, scenario, name, tag) {
    await sleep(300);
    const base = `${scenario}-${name}-${tag}`;
    await page.screenshot({ path: join(outDir, 'visual', `${base}.png`), fullPage: true });
    for (const [suffix, y] of [
      ['topo', 0],
      ['fim', 1e7],
    ]) {
      await page.evaluate((to) => window.scrollTo(0, to), y);
      await sleep(150);
      await page.screenshot({ path: join(outDir, 'visual', `${base}-${suffix}.png`) });
      index.push(`- visual/${base}-${suffix}.png — janela (${tag}) no ${suffix} da rolagem`);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    const text = await page.locator('body').innerText();
    writeFileSync(join(outDir, 'textos', `${base}.txt`), text);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (tag.startsWith('celular') && overflow > 1) {
      problems.push(`[layout:${base}] rolagem horizontal de ${overflow}px no celular`);
    }
    index.push(`- visual/${base}.png · textos/${base}.txt — ${scenario}, tela "${name}", ${tag}`);
    return text;
  }

  return { problems, index, track, shot };
}

/** Prefere o navegador instalado (Edge ou Chrome); senão, o Chromium do Playwright. */
export async function launchBrowser(chromium) {
  for (const channel of ['msedge', 'chrome']) {
    try {
      return { browser: await chromium.launch({ channel }), name: channel };
    } catch {
      // tenta o próximo
    }
  }
  return { browser: await chromium.launch(), name: 'chromium' };
}
