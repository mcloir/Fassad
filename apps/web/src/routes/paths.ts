/**
 * Endereços das telas do projeto (ADR 0020): uma aba por natureza da função. `legacyTarget` traduz os
 * endereços antigos (antes das abas), para links salvos continuarem funcionando.
 */
const home = (id: string) => `/projetos/${id}`;
const opt = (fid: string | undefined) => (fid ? `/${fid}` : '');

/** Valor de `facadeId` na rota de DXF que cria a fachada a partir do desenho. */
export const NEW_FACADE = 'nova';

export const P = {
  painel: home,
  importar: (id: string) => `${home(id)}/importar`,
  importarDxf: (id: string, fid: string) => `${home(id)}/importar/dxf/${fid}`,
  importarModelo: (id: string, fid: string) => `${home(id)}/importar/modelo/${fid}`,
  geometria: (id: string, fid?: string) => `${home(id)}/geometria${opt(fid)}`,
  formularios: (id: string, fid?: string) => `${home(id)}/formularios${opt(fid)}`,
  grade: (id: string, fid: string) => `${home(id)}/formularios/${fid}/grade`,
  foto: (id: string, fid: string) => `${home(id)}/formularios/${fid}/foto`,
  conferir: (id: string) => `${home(id)}/formularios/conferir`,
  decisao: (id: string, fid?: string) => `${home(id)}/decisao${opt(fid)}`,
  cenarios: (id: string) => `${home(id)}/decisao/cenarios`,
  comparar: (id: string, query = '') => `${home(id)}/decisao/comparar${query}`,
  relatorios: (id: string) => `${home(id)}/relatorios`,
  parametros: (id: string) => `${home(id)}/parametros`,
  projeto: (id: string) => `${home(id)}/projeto`,
} as const;

const S = '([^/]+)';
const LEGACY: Array<[RegExp, (m: string[]) => string]> = [
  [new RegExp(`^/projetos/${S}/perfil$`), ([p]) => P.parametros(p!)],
  [new RegExp(`^/projetos/${S}/fachadas/${S}$`), ([p, f]) => P.geometria(p!, f!)],
  [new RegExp(`^/projetos/${S}/fachadas/${S}/levantamento$`), ([p, f]) => P.grade(p!, f!)],
  [new RegExp(`^/projetos/${S}/fachadas/${S}/mapa$`), ([p, f]) => P.decisao(p!, f!)],
  [new RegExp(`^/projetos/${S}/fachadas/${S}/dxf$`), ([p, f]) => P.importarDxf(p!, f!)],
  // As áreas passaram para Mapa e ajuste (ADR 0022, emenda): os endereços antigos abrem o mapa.
  [new RegExp(`^/projetos/${S}/fachadas/${S}/areas$`), ([p, f]) => P.decisao(p!, f!)],
  [new RegExp(`^/projetos/${S}/decisao/areas/${S}$`), ([p, f]) => P.decisao(p!, f!)],
  [
    new RegExp(`^/projetos/${S}/decisao/cenarios/${S}/areas/${S}$`),
    ([p, , f]) => P.decisao(p!, f!),
  ],
  [new RegExp(`^/projetos/${S}/fachadas/${S}/formulario$`), ([p, f]) => P.foto(p!, f!)],
  [
    new RegExp(`^/projetos/${S}/cenarios/${S}/fachadas/${S}/areas$`),
    ([p, , f]) => P.decisao(p!, f!),
  ],
  [new RegExp(`^/projetos/${S}/cenarios$`), ([p]) => P.cenarios(p!)],
  [new RegExp(`^/projetos/${S}/comparar$`), ([p]) => P.comparar(p!)],
  [new RegExp(`^/projetos/${S}/quantitativos$`), ([p]) => P.relatorios(p!)],
  [new RegExp(`^/projetos/${S}/levantamento/conferir$`), ([p]) => P.conferir(p!)],
];

/** Endereço novo de um endereço antigo (sem a consulta), ou `null` se não for um endereço antigo. */
export function legacyTarget(pathname: string): string | null {
  for (const [re, build] of LEGACY) {
    const m = re.exec(pathname);
    if (m) return build(m.slice(1));
  }
  return null;
}
