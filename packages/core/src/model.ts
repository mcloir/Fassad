/**
 * Modelo de dados do projeto (ADR 0003): Projeto → Fachadas → Pavimentos, Arames, Pontos e Vãos,
 * mais o perfil de parâmetros e os cenários. Medidas em mm; x da esquerda para a direita e y de
 * baixo para cima, a partir do canto inferior esquerdo da fachada.
 *
 * Os esquemas são estritos e limitados: o mesmo esquema valida o arquivo importado (entrada não
 * confiável) e o registro lido do armazenamento local.
 */
import { z } from 'zod';
import { MAX_COORD_MM } from './units';
import { profileSchema, SINGLE_LINE } from './profile';
import { legacyPoints, MAX_MEASUREMENT_POINTS } from './measurement-points';

/** Limites de quantidade e de texto (ADR 0003). Sobem só por ADR. */
export const LIMITS = {
  fachadas: 50,
  pavimentos: 200,
  arames: 500,
  pontosPorFachada: 100_000,
  vaos: 5_000,
  juntas: 500,
  zonasTela: 5_000,
  areas: 5_000,
  vertices: 200,
  cenarios: 100,
  deltaMm: 1_000,
  nome: 120,
  rotuloArame: 12,
  nomePonto: 40,
  observacao: 500,
} as const;

/** Faixas de sanidade de entrada (barram lixo; não são parâmetro técnico). */
export const MAX_MEDIDA_MM = 10_000;

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const name = z.string().trim().min(1).max(LIMITS.nome).regex(SINGLE_LINE);
/** Texto livre de várias linhas: aceita quebra de linha e tabulação, nenhum outro controle. */
export const noteSchema = z
  .string()
  .max(LIMITS.observacao)
  .regex(/^(?:[^\p{Cc}\u202A-\u202E\u2066-\u2069]|[\n\t])*$/u);
const coord = z.number().gte(0).lte(MAX_COORD_MM);
const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });

/** Id de um ponto de medição da fachada (ADR 0021); em projeto antigo é `alvenaria` ou `estrutura`. */
export type Base = string;

/**
 * Ponto de medição (ADR 0021): nome e cota (mm) acima do piso do pavimento. `null` = modo legado
 * (centro do pavimento), só para projetos migrados.
 */
export const measurementPointSchema = z.strictObject({
  id,
  nome: z.string().trim().min(1).max(LIMITS.nomePonto).regex(SINGLE_LINE),
  alturaMm: z.number().gt(0).lte(MAX_COORD_MM).nullable(),
});

export const floorSchema = z.strictObject({
  id,
  nome: name,
  cotaMm: z.number().gte(-MAX_COORD_MM).lte(MAX_COORD_MM),
  alturaMm: z.number().gt(0).lte(MAX_COORD_MM),
});

export const wireSchema = z.strictObject({
  id,
  rotulo: z.string().trim().min(1).max(LIMITS.rotuloArame).regex(SINGLE_LINE),
  xMm: coord,
  travado: z.boolean(),
});

export const pointSchema = z.strictObject({
  arameId: id,
  pavimentoId: id,
  /** Id do ponto de medição da fachada (ADR 0021); o nome do campo é o da chave persistida (ADR 0003). */
  base: id,
  /** null = sem medida (lacuna no mapa), nunca zero. */
  medidaMm: z.number().gte(0).lte(MAX_MEDIDA_MM).nullable(),
  data: isoDate.nullable(),
  observacao: noteSchema,
});

export const openingSchema = z.strictObject({
  id,
  nome: name,
  poligono: z
    .array(z.strictObject({ xMm: coord, yMm: z.number().gte(-MAX_COORD_MM).lte(MAX_COORD_MM) }))
    .min(3)
    .max(LIMITS.vertices),
});

export const AREA_TYPES = ['corte', 'cheia', 'tela'] as const;
export type AreaType = (typeof AREA_TYPES)[number];

/** Área de decisão desenhada (ou aceita da classificação), ADR 0008. */
export const areaSchema = z.strictObject({
  id,
  nome: name,
  tipo: z.enum(AREA_TYPES),
  origem: z.enum(['manual', 'automatica']),
  travado: z.boolean(),
  poligono: openingSchema.shape.poligono,
});

const delta = z.number().min(-LIMITS.deltaMm).max(LIMITS.deltaMm);

/** Corte decidido num ponto medido, além do ponto crítico (ADR 0028): `m' = m + corte`. */
export const pointCutSchema = z.strictObject({
  arameId: id,
  pavimentoId: id,
  /** Id do ponto de medição. */
  base: id,
  cortesMm: z.number().gt(0).max(LIMITS.deltaMm),
});

/** Uma alteração registrada no trabalho de uma fachada (corte, espessura mínima, ajuste, troca do crítico). */
export const changeLogSchema = z.strictObject({
  /** Instante da alteração (ISO 8601). */
  em: z.string().max(40),
  texto: z.string().max(400),
});

/** Quantas alterações o registro de uma fachada guarda (as mais antigas saem primeiro). */
export const CHANGE_LOG_MAX = 200;

/** Decisões de um cenário sobre uma fachada (ADR 0009). */
/** Ponto crítico decidido num cenário (ADR 0017 e 0022): o ponto medido, o corte e a espessura mínima. */
export const criticalPointSchema = z.strictObject({
  arameId: id,
  pavimentoId: id,
  /** Id do ponto de medição. */
  base: id,
  cortesMm: z.number().min(0).max(LIMITS.deltaMm),
  espessuraMinimaMm: z.number().gt(0).max(LIMITS.deltaMm),
});

export const scenarioFacadeSchema = z.strictObject({
  fachadaId: id,
  /** Deslocamento do plano de acabamento da fachada: t' = t + Δ. */
  deltaMm: delta,
  /** Ajuste somado ao Δ da fachada, por pavimento. */
  deltasPavimento: z
    .array(z.strictObject({ pavimentoId: id, deltaMm: delta }))
    .max(LIMITS.pavimentos),
  areas: z.array(areaSchema).max(LIMITS.areas),
  /** Ponto crítico que originou o Δ; opcional. Referência a ponto removido é ignorada (ADR 0022). */
  pontoCritico: criticalPointSchema.optional(),
  /** Cortes por ponto nas protuberâncias (ADR 0028); opcional, arquivos antigos seguem válidos. */
  cortesPontos: z.array(pointCutSchema).max(LIMITS.pontosPorFachada).optional(),
  /** Registro das alterações feitas até salvar o cenário (ADR 0028); opcional. */
  registro: z.array(changeLogSchema).max(CHANGE_LOG_MAX).optional(),
});

export const SCENARIO_ORIGINS = ['levantamento', 'duplicado', 'sugestao'] as const;

export const scenarioSchema = z.strictObject({
  id,
  nome: name,
  observacao: noteSchema,
  origem: z.enum(SCENARIO_ORIGINS).default('levantamento'),
  fachadas: z.array(scenarioFacadeSchema).max(LIMITS.fachadas).default([]),
});

export const facadeSchema = z
  .strictObject({
    id,
    nome: name,
    larguraMm: z.number().gt(0).lte(MAX_COORD_MM),
    /** Valor de partida desta fachada; null = o padrão do perfil. */
    partidaMm: z.number().gt(0).lte(MAX_MEDIDA_MM).nullable(),
    pavimentos: z.array(floorSchema).max(LIMITS.pavimentos),
    arames: z.array(wireSchema).max(LIMITS.arames),
    /** Pontos de medição (ADR 0021); ausente = o ponto único legado `alvenaria`. */
    pontosMedicao: z
      .array(measurementPointSchema)
      .min(1)
      .max(MAX_MEASUREMENT_POINTS)
      .default(legacyPoints),
    pontos: z.array(pointSchema).max(LIMITS.pontosPorFachada),
    vaos: z.array(openingSchema).max(LIMITS.vaos),
    /** Posições x das juntas verticais (do DXF ou digitadas), ADR 0007. */
    juntasVerticaisMm: z.array(coord).max(LIMITS.juntas).default([]),
    /** Zonas de tela de projeto (polígonos, do DXF); a Fase 5 as quantifica. */
    zonasTela: z.array(openingSchema).max(LIMITS.zonasTela).default([]),
    /** Áreas de corte, cheia e tela desenhadas ou aceitas da classificação (ADR 0008). */
    areas: z.array(areaSchema).max(LIMITS.areas).default([]),
  })
  .superRefine(checkFacade);

export const projectSchema = z
  .strictObject({
    id,
    nome: name,
    criadoEm: isoDateTime,
    atualizadoEm: isoDateTime,
    perfil: profileSchema,
    fachadas: z.array(facadeSchema).max(LIMITS.fachadas),
    cenarios: z.array(scenarioSchema).max(LIMITS.cenarios),
  })
  .superRefine((p, ctx) => {
    duplicates(
      p.fachadas.map((f) => f.id),
      ctx,
      'fachadas',
    );
    duplicates(
      p.cenarios.map((c) => c.id),
      ctx,
      'cenarios',
    );
    p.cenarios.forEach((c, i) => checkScenario(p, c, i, ctx));
  });

export type Floor = z.infer<typeof floorSchema>;
export type Wire = z.infer<typeof wireSchema>;
export type Point = z.infer<typeof pointSchema>;
export type MeasurementPoint = z.infer<typeof measurementPointSchema>;
export type Opening = z.infer<typeof openingSchema>;
export type Area = z.infer<typeof areaSchema>;
export type Scenario = z.infer<typeof scenarioSchema>;
export type CriticalPointDecision = z.infer<typeof criticalPointSchema>;
export type ChangeLogEntry = z.infer<typeof changeLogSchema>;
export type ScenarioFacade = z.infer<typeof scenarioFacadeSchema>;
export type ScenarioOrigin = (typeof SCENARIO_ORIGINS)[number];
export type Facade = z.infer<typeof facadeSchema>;
export type Project = z.infer<typeof projectSchema>;

type Ctx = z.RefinementCtx;

function duplicates(ids: readonly string[], ctx: Ctx, path: string) {
  const seen = new Set<string>();
  ids.forEach((value, i) => {
    if (seen.has(value)) {
      ctx.addIssue({ code: 'custom', path: [path, i, 'id'], message: 'Identificador repetido.' });
    }
    seen.add(value);
  });
}

/** Altura total da fachada: topo do pavimento mais alto (0 sem pavimentos). */
export function facadeHeightMm(f: Pick<Facade, 'pavimentos'>): number {
  return f.pavimentos.reduce((top, p) => Math.max(top, p.cotaMm + p.alturaMm), 0);
}

/** Área de um polígono simples (fórmula do laço), em mm², sempre positiva. */
export function polygonAreaMm2(poly: ReadonlyArray<{ xMm: number; yMm: number }>): number {
  let twice = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    twice += a.xMm * b.yMm - b.xMm * a.yMm;
  }
  return Math.abs(twice) / 2;
}

/** Pavimentos não se sobrepõem (podem ter vão entre si). */
function checkFloors(f: Facade, ctx: Ctx) {
  const order = f.pavimentos.map((p, i) => ({ p, i })).sort((a, b) => a.p.cotaMm - b.p.cotaMm);
  for (let k = 1; k < order.length; k++) {
    const below = order[k - 1]!;
    const above = order[k]!;
    if (below.p.cotaMm + below.p.alturaMm > above.p.cotaMm) {
      ctx.addIssue({
        code: 'custom',
        path: ['pavimentos', above.i, 'cotaMm'],
        message: 'O pavimento se sobrepõe ao pavimento de baixo.',
      });
    }
  }
}

/** Ids e nomes únicos; todas as cotas nulas (legado) ou todas numéricas e distintas. */
function checkMeasurementPoints(f: Facade, ctx: Ctx) {
  const pts = f.pontosMedicao;
  duplicates(
    pts.map((p) => p.id),
    ctx,
    'pontosMedicao',
  );
  const names = new Set<string>();
  const heights = new Set<number>();
  const nulls = pts.filter((p) => p.alturaMm === null).length;
  if (nulls > 0 && nulls < pts.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['pontosMedicao'],
      message: 'Os pontos de medição misturam cota informada e cota antiga.',
    });
  }
  pts.forEach((p, i) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: ['pontosMedicao', i, path], message });
    if (names.has(p.nome)) issue('nome', 'Há dois pontos de medição com o mesmo nome.');
    if (p.alturaMm !== null && heights.has(p.alturaMm)) {
      issue('alturaMm', 'Há dois pontos de medição na mesma cota.');
    }
    names.add(p.nome);
    if (p.alturaMm !== null) heights.add(p.alturaMm);
  });
}

function checkPoints(f: Facade, ctx: Ctx) {
  const ids = new Set(f.pontosMedicao.map((p) => p.id));
  const wires = new Set(f.arames.map((a) => a.id));
  const floors = new Set(f.pavimentos.map((p) => p.id));
  const keys = new Set<string>();
  f.pontos.forEach((pt, i) => {
    if (!wires.has(pt.arameId) || !floors.has(pt.pavimentoId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pontos', i],
        message: 'O ponto aponta para um arame ou pavimento que não existe.',
      });
    }
    if (!ids.has(pt.base)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pontos', i, 'base'],
        message: 'O ponto aponta para um ponto de medição que não existe.',
      });
    }
    const key = `${pt.arameId}\u0000${pt.pavimentoId}\u0000${pt.base}`;
    if (keys.has(key)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pontos', i],
        message: 'Há dois pontos no mesmo arame, pavimento e base.',
      });
    }
    keys.add(key);
  });
}

/** Arames dentro da largura, com rótulo e posição únicos (a planilha confere por rótulo; ADR 0004). */
function checkWires(f: Facade, ctx: Ctx) {
  const labels = new Set<string>();
  const positions = new Set<number>();
  f.arames.forEach((a, i) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: ['arames', i, path], message });
    if (a.xMm > f.larguraMm) issue('xMm', 'O arame fica fora da largura da fachada.');
    if (labels.has(a.rotulo)) issue('rotulo', 'Há dois arames com o mesmo rótulo.');
    if (positions.has(a.xMm)) issue('xMm', 'Há dois arames na mesma posição.');
    labels.add(a.rotulo);
    positions.add(a.xMm);
  });
}

function checkShapes(
  shapes: ReadonlyArray<readonly [PropertyKey[], Opening['poligono']]>,
  f: Pick<Facade, 'larguraMm' | 'pavimentos'>,
  ctx: Ctx,
) {
  const height = facadeHeightMm(f);
  for (const [path, poly] of shapes) {
    const outside = poly.some((q) => q.xMm > f.larguraMm || q.yMm < 0 || q.yMm > height);
    const message = outside
      ? 'A forma sai dos limites da fachada.'
      : polygonAreaMm2(poly) <= 0
        ? 'A forma não tem área.'
        : null;
    if (message) ctx.addIssue({ code: 'custom', path, message });
  }
}

/**
 * Cada entrada de um cenário aponta uma fachada que existe, com áreas dentro dela. Ajuste de
 * pavimento que já não existe é ignorado (apagar pavimento não invalida o cenário).
 */
function checkScenario(p: { fachadas: Facade[] }, c: Scenario, ci: number, ctx: Ctx) {
  const seen = new Set<string>();
  c.fachadas.forEach((e, ei) => {
    const at = ['cenarios', ci, 'fachadas', ei];
    const f = p.fachadas.find((x) => x.id === e.fachadaId);
    if (!f || seen.has(e.fachadaId)) {
      const message = f
        ? 'Fachada repetida no cenário.'
        : 'O cenário aponta uma fachada que não existe.';
      return void ctx.addIssue({ code: 'custom', path: [...at, 'fachadaId'], message });
    }
    seen.add(e.fachadaId);
    duplicates(
      e.deltasPavimento.map((d) => d.pavimentoId),
      ctx,
      `cenarios.${ci}.fachadas.${ei}.deltasPavimento`,
    );
    duplicates(
      e.areas.map((a) => a.id),
      ctx,
      `cenarios.${ci}.fachadas.${ei}.areas`,
    );
    checkShapes(
      e.areas.map((a, ai) => [[...at, 'areas', ai], a.poligono] as const),
      f,
      ctx,
    );
  });
}

function checkFacade(f: Facade, ctx: Ctx) {
  duplicates(
    f.pavimentos.map((p) => p.id),
    ctx,
    'pavimentos',
  );
  duplicates(
    f.arames.map((a) => a.id),
    ctx,
    'arames',
  );
  duplicates(
    f.vaos.map((v) => v.id),
    ctx,
    'vaos',
  );
  duplicates(
    f.zonasTela.map((v) => v.id),
    ctx,
    'zonasTela',
  );
  duplicates(
    f.areas.map((v) => v.id),
    ctx,
    'areas',
  );
  checkFloors(f, ctx);
  checkWires(f, ctx);
  checkMeasurementPoints(f, ctx);
  // Arames × pavimentos × pontos de medição não passam do teto: planilha e grade têm tamanho limitado.
  if (f.arames.length * f.pavimentos.length * f.pontosMedicao.length > LIMITS.pontosPorFachada) {
    ctx.addIssue({
      code: 'custom',
      path: ['arames'],
      message: 'Arames × pavimentos × pontos de medição passam do limite de pontos por fachada.',
    });
  }
  const shapes = { vaos: f.vaos, zonasTela: f.zonasTela, areas: f.areas };
  checkShapes(
    Object.entries(shapes).flatMap(([key, list]) =>
      list.map((v, i) => [[key, i], v.poligono] as const),
    ),
    f,
    ctx,
  );
  checkPoints(f, ctx);
}
