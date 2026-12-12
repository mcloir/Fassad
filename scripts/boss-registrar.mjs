#!/usr/bin/env node
/**
 * Registra no estado do ciclo (.boss/estado.json) quantos defeitos o BOSS apontou na rodada atual.
 * A trava "sem progresso" usa esses números (ver boss.config.json).
 *
 * Uso: node scripts/boss-registrar.mjs --criticas=0 --altas=1 --medias=2 [--minor=3] [--ids="tela-defeito,outra-tela-defeito"]
 */
import { readState, writeState } from './lib/estado-boss.mjs';

/** Contagem de defeitos: inteiro >= 0; qualquer outro valor aborta (não simula progresso). */
const num = (name) => {
  const a = process.argv.slice(2).find((x) => x.startsWith(`--${name}=`));
  if (!a) return 0;
  const raw = a.slice(`--${name}=`.length).trim();
  const n = Number(raw);
  if (raw === '' || !Number.isInteger(n) || n < 0) {
    console.error(`--${name} precisa ser um inteiro maior ou igual a zero (recebido: "${raw}").`);
    process.exit(2);
  }
  return n;
};

const state = readState();
const last = state.historico.at(-1);
if (!last) {
  console.error('Nenhuma rodada em andamento: rode antes `pnpm evidencias`.');
  process.exit(1);
}
last.criticas = num('criticas');
last.altas = num('altas');
last.medias = num('medias');
last.minor = num('minor');
// Assinaturas curtas dos defeitos (ex.: "mapa-legenda-sem-unidade"): a trava de defeito repetido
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
writeState(state);
console.log(
  `Rodada ${last.rodada}: ${last.criticas} críticas, ${last.altas} altas, ${last.medias} médias, ${last.minor} minor.`,
);
