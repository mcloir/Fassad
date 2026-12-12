#!/usr/bin/env node
/**
 * Registra no estado do ciclo (.boss/estado.json) quantos defeitos o BOSS apontou na rodada atual.
 * A trava "sem progresso" usa esses números (ver boss.config.json).
 *
 * Uso: node scripts/boss-registrar.mjs --criticas=0 --altas=1 --medias=2 [--minor=3] [--ids="tela-defeito,outra-tela-defeito"]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(ROOT, '.boss');
const file = join(dir, 'estado.json');
const num = (name) => {
  const a = process.argv.slice(2).find((x) => x.startsWith(`--${name}=`));
  return a ? Number(a.split('=')[1]) || 0 : 0;
};

let state;
try {
  state = JSON.parse(readFileSync(file, 'utf8'));
} catch {
  state = { rodada: 0, historico: [] };
}
const last = state.historico.at(-1);
if (!last) {
  console.error('Nenhuma rodada em andamento: rode antes `pnpm evidencias`.');
  process.exit(1);
}
last.criticas = num('criticas');
last.altas = num('altas');
last.medias = num('medias');
last.minor = num('minor');
// Assinaturas curtas dos defeitos (ex.: "dashboard-saldo-medio-eixo"): a trava de defeito repetido
// compara as rodadas por elas.
const idsArg = process.argv.slice(2).find((x) => x.startsWith('--ids='));
last.ids = idsArg
  ? idsArg
      .slice('--ids='.length)
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean)
  : [];
// Só o que bloqueia a aprovação entra na conta do progresso.
last.total = last.criticas + last.altas + last.medias;
mkdirSync(dir, { recursive: true });
writeFileSync(file, JSON.stringify(state, null, 2));
console.log(
  `Rodada ${last.rodada}: ${last.criticas} críticas, ${last.altas} altas, ${last.medias} médias, ${last.minor} minor.`,
);
