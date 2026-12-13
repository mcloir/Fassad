/**
 * Perfil de parâmetros (PROMPT-APP §5, ADR 0003). Tudo que é normativo ou de projeto vive aqui,
 * nunca fixo no cálculo. Medidas em mm. `null` = "a definir pelo usuário".
 */
import { z } from 'zod';
import type { ThicknessParams } from './thickness';

/** Faixa de sanidade de entrada para distâncias do perfil (até 10 m): barra lixo, não é norma. */
const MAX_PROFILE_MM = 10_000;

const positiveMm = z.number().gt(0).lte(MAX_PROFILE_MM);
const optionalPositiveMm = positiveMm.nullable();
const optionalDelta = z.number().min(-1_000).max(1_000).nullable();
const optionalWeight = z.number().gte(0).lte(1_000).nullable();

/** Padrão de EXEMPLO dos pontos de medição (ADR 0021): alvenaria a 1400 mm e concreto a 2500 mm do piso. */
const defaultMeasurementPoints = () => [
  { nome: 'Alvenaria', alturaMm: 1400 },
  { nome: 'Concreto', alturaMm: 2500 },
];

/** Nome curto em uma linha: sem caracteres de controle nem de direção de texto. */
export const SINGLE_LINE = /^[^\p{Cc}\u202A-\u202E\u2066-\u2069]*$/u;

const layerName = z.string().trim().min(1).max(64).regex(SINGLE_LINE);
/** Camadas por elemento no perfil. */
export const MAX_LAYERS_PER_ELEMENT = 20;
const layerList = z.array(layerName).max(MAX_LAYERS_PER_ELEMENT).default([]);
/** Camadas do DXF por elemento da fachada (ADR 0007). */
const layerMapSchema = z.strictObject({
  contorno: layerList,
  pavimentos: layerList,
  vaos: layerList,
  juntas: layerList,
  tela: layerList,
});
const emptyLayerMap = () => ({ contorno: [], pavimentos: [], vaos: [], juntas: [], tela: [] });

export const profileSchema = z
  .strictObject({
    nome: z.string().trim().min(1).max(120).regex(SINGLE_LINE),
    partida: z.strictObject({ padraoMm: positiveMm }),
    camadas: z.strictObject({
      minimaMm: positiveMm,
      maximaMm: positiveMm,
      totalMaximaMm: positiveMm,
      finalAlvoMm: positiveMm,
    }),
    tela: z.strictObject({
      limiteMm: positiveMm,
      fioMm: positiveMm,
      malhaHMm: positiveMm,
      malhaVMm: positiveMm,
      larguraRoloMm: optionalPositiveMm,
      /** Comprimento do rolo (a definir): converte metros lineares de tela em rolos (ADR 0008). */
      comprimentoRoloMm: optionalPositiveMm.default(null),
      /** Rótulo neutro até o dono dizer se é transpasse ou espaçamento (PROMPT-APP §12, item 2). */
      afastamentoEntreTelasMm: optionalPositiveMm,
      perdaPct: z.number().gte(0).lte(100).nullable(),
      faixas: z.strictObject({
        fundoVigaMm: optionalPositiveMm,
        topoVigaMm: optionalPositiveMm,
        eixoLajeMm: optionalPositiveMm,
        pilarMm: optionalPositiveMm,
      }),
    }),
    // Piso de 1 mm: distância menor só gera arames demais (sanidade, não norma).
    referencias: z.strictObject({ taliscaHMm: positiveMm.gte(1), taliscaVMm: positiveMm.gte(1) }),
    juntas: z.strictObject({ horizontalMaxMm: positiveMm, verticalMaxMm: positiveMm }),
    calculo: z.strictObject({
      resolucaoMm: positiveMm.gte(1),
      tetoCelulas: z.number().int().gt(0).lte(4_000_000).nullable(),
    }),
    /**
     * Levantamento de campo. `medidaMaximaMm` (ADR 0005): `null` = sem teto, a importação não barra
     * medida alta. `faixaEstruturaMm` (ADR 0006): altura da faixa de estrutura (viga, laje) na base
     * de cada pavimento; `null` = sem faixa, o mapa usa só as medidas de alvenaria.
     */
    levantamento: z
      .strictObject({
        medidaMaximaMm: optionalPositiveMm,
        faixaEstruturaMm: optionalPositiveMm.default(null),
        /**
         * Pontos de medição de uma fachada nova (ADR 0021): nome e cota (mm) acima do piso. O
         * padrão (alvenaria e concreto) tem valores de EXEMPLO; ajuste à prática do projeto.
         */
        pontosMedicaoPadrao: z
          .array(
            z.strictObject({
              nome: z.string().trim().min(1).max(40).regex(SINGLE_LINE),
              alturaMm: positiveMm,
            }),
          )
          .min(1)
          .max(8)
          .default(defaultMeasurementPoints),
      })
      .default({
        medidaMaximaMm: null,
        faixaEstruturaMm: null,
        pontosMedicaoPadrao: defaultMeasurementPoints(),
      }),
    /** Mapeamento camada → elemento do DXF (ADR 0007): nomes de camada por elemento; vazio = sem mapa. */
    dxf: z.strictObject({ camadas: layerMapSchema }).default({ camadas: emptyLayerMap() }),
    otimizacao: z.strictObject({
      pesoVolume: optionalWeight,
      pesoCorte: optionalWeight,
      pesoTela: optionalWeight,
      /** Varredura do Δ do plano de acabamento ótimo (ADR 0009); `null` = não definido. */
      passoMm: positiveMm.gte(0.1).nullable().default(null),
      deltaMinMm: optionalDelta.default(null),
      deltaMaxMm: optionalDelta.default(null),
      /** Quanto cada pavimento pode se afastar do Δ da fachada; `null` = só por fachada. */
      toleranciaPrumoMm: positiveMm.max(1_000).nullable().default(null),
    }),
  })
  .superRefine((p, ctx) => {
    const { minimaMm, maximaMm, totalMaximaMm, finalAlvoMm } = p.camadas;
    if (minimaMm > maximaMm) {
      ctx.addIssue({
        code: 'custom',
        path: ['camadas', 'minimaMm'],
        message: 'O mínimo da camada precisa ser menor ou igual ao máximo.',
      });
      ctx.addIssue({
        code: 'custom',
        path: ['camadas', 'maximaMm'],
        message: 'O máximo da camada precisa ser maior ou igual ao mínimo.',
      });
    }
    if (maximaMm > totalMaximaMm) {
      ctx.addIssue({
        code: 'custom',
        path: ['camadas', 'totalMaximaMm'],
        message: 'O máximo total precisa ser maior ou igual ao máximo da camada.',
      });
    }
    if (finalAlvoMm < minimaMm || finalAlvoMm > maximaMm) {
      ctx.addIssue({
        code: 'custom',
        path: ['camadas', 'finalAlvoMm'],
        message: 'A camada final alvo precisa ficar entre o mínimo e o máximo da camada.',
      });
    }
  });

export type Profile = z.infer<typeof profileSchema>;

/**
 * Perfil de EXEMPLO (valores do PROMPT-APP §5, de um projeto típico). Não é norma: a interface
 * mostra "valores de exemplo: confira a norma e o projeto". O que o §5 deixa "a definir" é null.
 */
export function exampleProfile(): Profile {
  return {
    nome: 'Perfil de exemplo',
    partida: { padraoMm: 150 },
    camadas: { minimaMm: 20, maximaMm: 50, totalMaximaMm: 80, finalAlvoMm: 30 },
    tela: {
      limiteMm: 50,
      fioMm: 1.24,
      malhaHMm: 25,
      malhaVMm: 25,
      larguraRoloMm: null,
      comprimentoRoloMm: null,
      afastamentoEntreTelasMm: null,
      perdaPct: null,
      faixas: { fundoVigaMm: null, topoVigaMm: null, eixoLajeMm: null, pilarMm: null },
    },
    referencias: { taliscaHMm: 2000, taliscaVMm: 2000 },
    juntas: { horizontalMaxMm: 3000, verticalMaxMm: 6000 },
    calculo: { resolucaoMm: 100, tetoCelulas: null },
    // Valores de EXEMPLO (não são norma): confira o limite de medida do projeto.
    levantamento: {
      medidaMaximaMm: 500,
      faixaEstruturaMm: null,
      pontosMedicaoPadrao: defaultMeasurementPoints(),
    },
    dxf: { camadas: emptyLayerMap() },
    otimizacao: {
      pesoVolume: null,
      pesoCorte: null,
      pesoTela: null,
      passoMm: null,
      deltaMinMm: null,
      deltaMaxMm: null,
      toleranciaPrumoMm: null,
    },
  };
}

/** Limites de classificação de espessura tirados do perfil. */
export function thicknessParamsOf(profile: Profile): ThicknessParams {
  return {
    minLayerMm: profile.camadas.minimaMm,
    maxLayerMm: profile.camadas.maximaMm,
    maxTotalMm: profile.camadas.totalMaximaMm,
  };
}
