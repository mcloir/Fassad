#!/usr/bin/env node
/**
 * Gera as evidências para o ciclo executor × BOSS (CLAUDE.md e ADR 0001).
 *
 * Sempre faz a mesma coisa, na mesma ordem:
 *   1. Gates objetivos: lint, formato, tipos, testes, build. Se algum falhar, PARA aqui (exit 1):
 *      o executor corrige sem chamar o BOSS.
 *   2. Sobe o app em modo de desenvolvimento e captura cenários fixos com dados SINTÉTICOS e
 *      relógio fixo: vazio, cheio e erro, em tela larga e de celular, no claro e no escuro.
 *   3. Gates de captura: nenhum erro de console, nenhuma rolagem horizontal no celular.
 *   4. Grava tudo em `evidencias/` (fora do git) com um INDEX.md para o BOSS.
 *
 * O BOSS só lê `evidencias/`: nunca o código. Nenhum dado de projeto real entra aqui.
 *
 * Uso: node scripts/gerar-evidencias.mjs --item="<nome neutro>" --palavras="a,b" [--so-gates]
 *      [--sem-gates] [--porte=pequeno|medio|grande] [--nao-contar] [--nova-tarefa --liberado-pelo-usuario]
 * Código de saída: 0 ok · 1 gate ou captura falhou · 3 trava do ciclo disparou.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createRecorder, launchBrowser, MODES, sleep, VIEWPORTS } from './lib/capturas.mjs';
import {
  lockReason,
  readState,
  resetState,
  ROOT,
  roundLimit,
  validPorte,
  writeState,
} from './lib/estado-boss.mjs';

const OUT = join(ROOT, 'evidencias');
const PORT = 5199;
const URL = `http://localhost:${PORT}`;
/** Relógio fixo: as capturas são comparáveis entre as rodadas. */
const FIXED_NOW = new Date('2026-11-22T12:00:00-03:00');
const args = new Set(process.argv.slice(2));
const opt = (name) =>
  process.argv
    .slice(2)
    .find((a) => a.startsWith(`--${name}=`))
    ?.split('=')
    .slice(1)
    .join('=');
const ITEM = opt('item') ?? '(não informado)';
const PALAVRAS = (opt('palavras') ?? '')
  .split(',')
  .map((w) => w.trim().toLowerCase())
  .filter(Boolean);

/** Telas fixas; a ordem e os nomes não mudam entre as rodadas. Tela nova entra aqui. */
const ROUTES = [['inicio', '/']];

/**
 * Pontos sintéticos (valor de partida de exemplo: 150 mm; limites de exemplo 20/50/80 mm).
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

/** Limites inválidos (cenário de erro): campo e valor digitado. */
const INVALID = [
  { nome: 'limite-nao-numerico', campo: /^Mínimo da camada/, valor: 'abc' },
  { nome: 'limites-fora-de-ordem', campo: /^Mínimo da camada/, valor: '60' },
];

const gates = [];
let browserName = '(não usado)';
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

function runGate(name, cmdArgs) {
  const started = Date.now();
  const r = spawnSync(pnpm, cmdArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 64 * 1024 * 1024,
  });
  const ok = r.status === 0;
  writeFileSync(join(OUT, 'gates', `${name}.log`), `${r.stdout ?? ''}\n${r.stderr ?? ''}`);
  gates.push({ name, ok, seconds: Math.round((Date.now() - started) / 1000) });
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name} (${gates.at(-1).seconds}s)`);
  return ok;
}

function dirSizeKb(dir) {
  let total = 0;
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, f.name);
    total += f.isDirectory() ? dirSizeKb(p) : statSync(p).size / 1024;
  }
  return total;
}

function writeSummary(extra = '') {
  const lines = [
    '# Resumo das evidências',
    '',
    `Relógio fixo: ${FIXED_NOW.toISOString()} · navegador: ${browserName}`,
    '',
    '## Gates objetivos',
    ...gates.map((g) => `- ${g.ok ? 'PASSOU' : 'FALHOU'} — ${g.name}`),
    '',
    extra,
  ];
  writeFileSync(join(OUT, 'RESUMO.md'), lines.join('\n'));
}

/** Trava do ciclo; devolve o estado e o número desta rodada. */
function startRound(counting) {
  if (opt('porte') !== undefined && !validPorte(opt('porte'))) {
    console.error('--porte inválido: use pequeno, medio ou grande.');
    process.exit(2);
  }
  if (args.has('--nova-tarefa')) {
    // Só o usuário libera mais rodadas ou uma nova tarefa (CLAUDE.md, "Travas").
    if (!args.has('--liberado-pelo-usuario')) {
      console.error('--nova-tarefa exige --liberado-pelo-usuario: só o usuário reinicia o ciclo.');
      process.exit(2);
    }
    resetState();
    console.log('Ciclo reiniciado: nova tarefa, rodada 0 (histórico anterior preservado).');
  }
  const state = readState();
  const locked = counting ? lockReason(state, opt('porte')) : null;
  if (locked) {
    console.error(`\nTRAVA DO CICLO: ${locked}.`);
    console.error(
      'Pare e informe ao usuário o que sobrou (ver DEFEITOS.md). Só o usuário libera: node scripts/gerar-evidencias.mjs --nova-tarefa --liberado-pelo-usuario',
    );
    process.exit(3);
  }
  if (counting && state.rodada === 0) {
    state.inicio = new Date().toISOString();
    state.porte = opt('porte') ?? undefined;
  }
  return { state, roundNumber: state.rodada + 1 };
}

function runGates() {
  const ok =
    runGate('lint', ['lint']) &&
    runGate('formato', ['format:check']) &&
    runGate('tipos', ['typecheck']) &&
    runGate('testes', ['test']) &&
    runGate('build', ['build']);
  if (ok) {
    const kb = Math.round(dirSizeKb(join(ROOT, 'apps', 'web', 'dist')));
    gates.at(-1).name += ` (pacote ${kb} KB)`;
    return;
  }
  writeSummary(
    'Um gate objetivo falhou: corrija antes de pedir a revisão do BOSS (logs em gates/).',
  );
  console.error('\nGate objetivo falhou. Veja evidencias/gates/*.log');
  process.exit(1);
}

function startServer() {
  const vite = spawn(
    process.execPath,
    [
      join(ROOT, 'apps/web/node_modules/vite/bin/vite.js'),
      'apps/web',
      '--port',
      String(PORT),
      '--strictPort',
      // Servidor próprio e temporário: não conflita com um `pnpm dev` aberto em outra porta.
      '--bypass-lock',
    ],
    {
      cwd: ROOT,
      env: { ...process.env, NODE_ENV: 'development' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const log = [];
  vite.stdout.on('data', (d) => log.push(String(d)));
  vite.stderr.on('data', (d) => log.push(String(d)));
  process.on('exit', () => writeFileSync(join(OUT, 'gates', 'servidor.log'), log.join('')));
  const stop = () => {
    if (vite.killed) return;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(vite.pid), '/T', '/F']);
    else vite.kill();
  };
  process.on('exit', stop);
  process.on('SIGINT', () => process.exit(130));
  return { stop, child: vite };
}

/** Espera o Vite deste script: o processo filho vivo e a página com a marca do app. */
async function waitServer(child) {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null)
      throw new Error('O servidor de desenvolvimento encerrou ao subir.');
    try {
      const r = await fetch(URL);
      if (r.ok && (await r.text()).includes('<title>Fassad</title>')) return;
    } catch {
      // ainda subindo
    }
    await sleep(500);
  }
  throw new Error('O servidor de desenvolvimento não subiu em 60 s.');
}

const measureField = (page) => page.getByLabel(/^Medida em campo/);

/** Resultado mostrado para a medida atual (ou o estado vazio/erro), numa linha. */
const resultText = async (page) =>
  (await page.locator('main').innerText())
    .split('Máximo total (mm)')[1]
    ?.split('Aparência')[0]
    .trim()
    .replace(/\s+/g, ' ') ?? '';

async function scenarios(page, rec, tag, table) {
  for (const [name, route] of ROUTES) {
    await page.goto(URL + route);
    await rec.shot(page, 'vazio', name, tag);
  }
  for (const p of POINTS) {
    await page.goto(URL + '/');
    await measureField(page).fill(p.medida);
    if (p.tela) await rec.shot(page, 'cheio', `ponto-${p.nome}`, tag);
    if (table) table.push(`| ${p.nome} | ${p.medida} | ${await resultText(page)} |`);
  }
  for (const e of INVALID) {
    await page.goto(URL + '/');
    await measureField(page).fill('200');
    await page.getByLabel(e.campo).fill(e.valor);
    await rec.shot(page, 'erro', e.nome, tag);
    if (table) table.push(`| ${e.nome} | 200 (mínimo = ${e.valor}) | ${await resultText(page)} |`);
  }
}

/** Nenhuma requisição sai de localhost:5199 durante as capturas; tentativa vira problema. */
async function blockExternal(context, rec) {
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(`${URL}/`) || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue();
    }
    rec.problems.push(`[rede] requisição bloqueada para fora do app: ${url.slice(0, 120)}`);
    return route.abort('blockedbyclient');
  });
}

async function capture(rec, server) {
  await waitServer(server);
  const launched = await launchBrowser(chromium);
  browserName = launched.name;
  const table = [];
  for (const [vp, size] of Object.entries(VIEWPORTS)) {
    for (const mode of MODES) {
      const context = await launched.browser.newContext({
        viewport: size,
        locale: 'pt-BR',
        timezoneId: 'America/Sao_Paulo',
        colorScheme: mode === 'escuro' ? 'dark' : 'light',
      });
      await blockExternal(context, rec);
      const page = await context.newPage();
      await page.clock.setFixedTime(FIXED_NOW);
      rec.track(page, `${vp}-${mode}`);
      // A tabela de números só uma vez: o resultado não depende do tamanho nem do modo.
      await scenarios(page, rec, `${vp}-${mode}`, table.length === 0 ? table : null);
      await context.close();
    }
  }
  await launched.browser.close();
  writeFileSync(
    join(OUT, 'respostas', 'espessuras.md'),
    [
      '# Resultado mostrado na tela para medidas fixas (dados sintéticos)',
      '',
      'Valor de partida e limites de exemplo do próprio app (sem alteração, salvo nas linhas de erro).',
      '',
      '| caso | medida digitada (mm) | texto do resultado na tela |',
      '| ---- | -------------------- | -------------------------- |',
      ...table,
    ].join('\n'),
  );
  rec.index.push('- respostas/espessuras.md — medidas fixas e o resultado que o app mostra');
}

function writeRelated() {
  const related = [];
  if (PALAVRAS.length > 0) {
    const files = [
      ...readdirSync(join(OUT, 'textos')).map((f) => `textos/${f}`),
      'respostas/espessuras.md',
    ].filter((f) => existsSync(join(OUT, f)));
    for (const f of files.sort()) {
      const text = readFileSync(join(OUT, f), 'utf8').toLowerCase();
      const hits = PALAVRAS.filter((w) => text.includes(w));
      if (hits.length > 0) related.push(`- ${f} — ${hits.join(', ')}`);
    }
  }
  writeFileSync(
    join(OUT, 'relacionados.md'),
    [
      '# Telas e textos relacionados ao item alterado',
      '',
      `Item alterado: ${ITEM}`,
      `Palavras buscadas: ${PALAVRAS.join(', ') || '(nenhuma informada)'}`,
      '',
      related.length > 0
        ? related.join('\n')
        : 'Nenhuma ocorrência encontrada nos textos capturados. Verifique também onde o item DEVERIA aparecer.',
      '',
      'Esta lista é só um ponto de partida: teste toda tela em que o item aparece ou deveria aparecer.',
    ].join('\n'),
  );
}

function writeIndex(rec, roundNumber) {
  writeFileSync(
    join(OUT, 'INDEX.md'),
    [
      '# Índice das evidências',
      '',
      `Rodada ${roundNumber}.`,
      `Item alterado: ${ITEM}`,
      '',
      'Todos os dados são sintéticos e o relógio está fixo em 22/11/2026. Os mesmos cenários e',
      'nomes se repetem a cada rodada, para comparar antes e depois.',
      '',
      'Cenários: `vazio` (sem medida), `cheio` (um ponto de cada classe), `erro` (limites inválidos).',
      'Tamanhos: `desktop` (1366×768) e `celular` (390×844). Modos: `claro` e `escuro`. Português do Brasil.',
      '',
      ...rec.index,
    ].join('\n'),
  );
}

async function main() {
  const counting = !args.has('--so-gates') && !args.has('--nao-contar');
  const { state, roundNumber } = startRound(counting);
  rmSync(OUT, { recursive: true, force: true });
  for (const d of ['gates', 'visual', 'textos', 'respostas'])
    mkdirSync(join(OUT, d), { recursive: true });
  if (!args.has('--sem-gates')) runGates();
  if (args.has('--so-gates')) {
    writeSummary('Só os gates objetivos foram executados (sem capturas).');
    process.exit(0);
  }
  const rec = createRecorder(OUT);
  const server = startServer();
  const stopServer = server.stop;
  try {
    await capture(rec, server.child);
  } catch (err) {
    rec.problems.push(`[script] ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    stopServer();
  }
  gates.push({
    name: 'sem erros de console nem rolagem horizontal no celular',
    ok: rec.problems.length === 0,
  });
  writeFileSync(join(OUT, 'gates', 'capturas.log'), rec.problems.join('\n') || 'sem problemas');
  writeRelated();
  writeIndex(rec, roundNumber);
  writeSummary(
    rec.problems.length
      ? `Problemas nas capturas:\n${rec.problems.map((p) => `- ${p}`).join('\n')}`
      : '',
  );
  if (counting) {
    state.rodada = roundNumber;
    state.historico.push({ rodada: roundNumber, item: ITEM });
    writeState(state);
    const { max, porte } = roundLimit(state);
    console.log(
      `Rodada ${roundNumber} de ${max} (porte ${porte}). Depois do BOSS, registre os defeitos: node scripts/boss-registrar.mjs --criticas=N --altas=N --medias=N --ids="tela-defeito,..."`,
    );
  }
  console.log(
    rec.problems.length ? `\n${rec.problems.length} problema(s) nas capturas.` : '\nCapturas OK.',
  );
  process.exit(rec.problems.length ? 1 : 0);
}

await main();
