/**
 * Campos da tela de perfil, na ordem e nos grupos do PROMPT-APP §5. O rascunho da tela é um mapa
 * "caminho → texto digitado"; a conversão para o perfil passa pelo esquema do `core`.
 */
import type { Profile } from '@fassad/core';
import { decimalToField, parseDecimal } from '../ui/format';

/** Os pesos só valem uns em relação aos outros (ex.: 1, 2 e 1). */
const WEIGHT_HINT = 'Sem unidade, de 0 a 1.000: vale a proporção entre os três pesos.';

export interface ProfileField {
  path: string;
  label: string;
  unit: 'mm' | '%' | '';
  /** Campo "a definir": vazio vira null. */
  optional?: boolean;
  integer?: boolean;
  hint?: string;
}

export const PROFILE_GROUPS: ReadonlyArray<{ title: string; fields: ProfileField[] }> = [
  {
    title: 'Partida',
    fields: [
      {
        path: 'partida.padraoMm',
        label: 'Valor de partida padrão',
        unit: 'mm',
        hint: 'Distância do arame guia ao ponto conhecido da fachada (a referência, na cabeça ou na base). A fachada pode ter a sua.',
      },
    ],
  },
  {
    title: 'Camadas',
    fields: [
      { path: 'camadas.minimaMm', label: 'Espessura mínima de uma camada', unit: 'mm' },
      { path: 'camadas.maximaMm', label: 'Espessura máxima de uma camada', unit: 'mm' },
      { path: 'camadas.totalMaximaMm', label: 'Espessura total máxima', unit: 'mm' },
      { path: 'camadas.finalAlvoMm', label: 'Camada final alvo sobre a tela', unit: 'mm' },
    ],
  },
  {
    title: 'Tela de reforço',
    fields: [
      { path: 'tela.limiteMm', label: 'Espessura a partir da qual exige tela', unit: 'mm' },
      { path: 'tela.fioMm', label: 'Diâmetro do fio', unit: 'mm' },
      { path: 'tela.malhaHMm', label: 'Malha, horizontal', unit: 'mm' },
      { path: 'tela.malhaVMm', label: 'Malha, vertical', unit: 'mm' },
      {
        path: 'tela.larguraRoloMm',
        label: 'Largura do rolo ou painel',
        unit: 'mm',
        optional: true,
      },
      {
        path: 'tela.comprimentoRoloMm',
        label: 'Comprimento do rolo ou painel',
        unit: 'mm',
        optional: true,
        hint: 'Converte a tela em rolos. Vazio: o quantitativo mostra só metros lineares.',
      },
      {
        path: 'tela.afastamentoEntreTelasMm',
        label: 'Afastamento entre telas',
        unit: 'mm',
        optional: true,
        hint: 'Ainda não definido se é transpasse ou espaçamento: o app o lê como transpasse entre faixas. Confira no projeto.',
      },
      { path: 'tela.perdaPct', label: 'Perda', unit: '%', optional: true },
      {
        path: 'tela.faixas.fundoVigaMm',
        label: 'Faixa no fundo de viga',
        unit: 'mm',
        optional: true,
      },
      {
        path: 'tela.faixas.topoVigaMm',
        label: 'Faixa no topo de viga',
        unit: 'mm',
        optional: true,
      },
      {
        path: 'tela.faixas.eixoLajeMm',
        label: 'Faixa no eixo da laje',
        unit: 'mm',
        optional: true,
      },
      { path: 'tela.faixas.pilarMm', label: 'Faixa no pilar', unit: 'mm', optional: true },
    ],
  },
  {
    title: 'Referências e juntas',
    fields: [
      {
        path: 'referencias.taliscaHMm',
        label: 'Distância máxima entre taliscas, horizontal',
        unit: 'mm',
      },
      {
        path: 'referencias.taliscaVMm',
        label: 'Distância máxima entre taliscas, vertical',
        unit: 'mm',
      },
      {
        path: 'juntas.horizontalMaxMm',
        label: 'Junta horizontal: espaçamento máximo',
        unit: 'mm',
        hint: 'Além da junta em cada pavimento.',
      },
      { path: 'juntas.verticalMaxMm', label: 'Junta vertical: espaçamento máximo', unit: 'mm' },
    ],
  },
  {
    title: 'Levantamento de campo',
    fields: [
      {
        path: 'levantamento.medidaMaximaMm',
        label: 'Medida máxima plausível no levantamento',
        unit: 'mm',
        optional: true,
        hint: 'A importação e a digitação recusam medida acima deste valor. Vazio = sem limite. O valor de exemplo não é norma: confira no projeto.',
      },
    ],
  },
  {
    title: 'Cálculo e otimização',
    fields: [
      { path: 'calculo.resolucaoMm', label: 'Resolução da malha de cálculo', unit: 'mm' },
      {
        path: 'calculo.tetoCelulas',
        label: 'Teto de células da malha (quantidade)',
        unit: '',
        optional: true,
        integer: true,
        hint: 'Número inteiro: limite de células do cálculo, para não travar o navegador.',
      },
      {
        path: 'otimizacao.pesoVolume',
        label: 'Peso do volume de argamassa (relativo)',
        unit: '',
        optional: true,
        hint: WEIGHT_HINT,
      },
      {
        path: 'otimizacao.pesoCorte',
        label: 'Peso da área de corte (relativo)',
        unit: '',
        optional: true,
        hint: WEIGHT_HINT,
      },
      {
        path: 'otimizacao.pesoTela',
        label: 'Peso da área de tela (relativo)',
        unit: '',
        optional: true,
        hint: WEIGHT_HINT,
      },
      {
        path: 'otimizacao.passoMm',
        label: 'Passo da varredura do deslocamento do plano',
        unit: 'mm',
        optional: true,
        hint: 'Plano de acabamento ótimo: de quanto em quanto o deslocamento é testado.',
      },
      {
        path: 'otimizacao.deltaMinMm',
        label: 'Deslocamento mínimo do plano',
        unit: 'mm',
        optional: true,
        hint: 'Pode ser negativo (plano recuado). Vazio: a sugestão não roda.',
      },
      {
        path: 'otimizacao.deltaMaxMm',
        label: 'Deslocamento máximo do plano',
        unit: 'mm',
        optional: true,
        hint: 'Vazio: a sugestão não roda.',
      },
      {
        path: 'otimizacao.toleranciaPrumoMm',
        label: 'Tolerância de prumo entre pavimentos',
        unit: 'mm',
        optional: true,
        hint: 'Quanto um pavimento pode se afastar do deslocamento da fachada. Vazio: só por fachada.',
      },
    ],
  },
];

const ALL_FIELDS = PROFILE_GROUPS.flatMap((g) => g.fields);

export type ProfileDraft = Record<string, string>;

const getAt = (obj: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | null)?.[k], obj);

function setAt(obj: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) {
    o[k] ??= {};
    o = o[k] as Record<string, unknown>;
  }
  o[keys.at(-1)!] = value;
}

const toText = (v: unknown) => (typeof v === 'number' ? decimalToField(v) : '');

export function draftFromProfile(p: Profile): ProfileDraft {
  // O mapeamento de camadas do DXF não tem campo na tela: viaja no rascunho como texto JSON.
  const d: ProfileDraft = {
    nome: p.nome,
    dxf: JSON.stringify(p.dxf.camadas),
    pontos: JSON.stringify(p.levantamento.pontosMedicaoPadrao),
  };
  for (const f of ALL_FIELDS) d[f.path] = toText(getAt(p, f.path));
  return d;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function dxfFromDraft(d: ProfileDraft): unknown {
  const v = parseJson(d.dxf ?? '{}');
  return v ?? {};
}

/**
 * Perfil montado do rascunho para o esquema conferir. Texto vazio em campo "a definir" vira null;
 * texto que não é número vira NaN, que o esquema recusa no campo certo.
 */
export function profileFromDraft(d: ProfileDraft): unknown {
  const out: Record<string, unknown> = { nome: d.nome ?? '', dxf: { camadas: dxfFromDraft(d) } };
  for (const f of ALL_FIELDS) {
    const text = (d[f.path] ?? '').trim();
    const n = parseDecimal(text);
    setAt(out, f.path, text === '' && f.optional ? null : (n ?? Number.NaN));
  }
  // Sem faixa de estrutura: uma única medida por ponto (ADR 0016).
  setAt(out, 'levantamento.faixaEstruturaMm', null);
  // Pontos de medição de uma fachada nova (ADR 0021): lista guardada no rascunho; o esquema confere.
  if (d.pontos !== undefined) setAt(out, 'levantamento.pontosMedicaoPadrao', parseJson(d.pontos));
  return out;
}
