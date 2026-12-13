import { describe, expect, it } from 'vitest';
import { legacyTarget, P } from './paths';

describe('endereços antigos', () => {
  it.each([
    ['/projetos/p1/perfil', '/projetos/p1/parametros'],
    ['/projetos/p1/fachadas/f1', '/projetos/p1/geometria/f1'],
    ['/projetos/p1/fachadas/f1/levantamento', '/projetos/p1/formularios/f1/grade'],
    ['/projetos/p1/fachadas/f1/mapa', '/projetos/p1/decisao/f1'],
    ['/projetos/p1/fachadas/f1/dxf', '/projetos/p1/importar/dxf/f1'],
    ['/projetos/p1/fachadas/f1/areas', '/projetos/p1/decisao/f1'],
    ['/projetos/p1/fachadas/f1/formulario', '/projetos/p1/formularios/f1/foto'],
    ['/projetos/p1/cenarios/s1/fachadas/f1/areas', '/projetos/p1/decisao/f1'],
    ['/projetos/p1/decisao/areas/f1', '/projetos/p1/decisao/f1'],
    ['/projetos/p1/decisao/cenarios/s1/areas/f1', '/projetos/p1/decisao/f1'],
    ['/projetos/p1/cenarios', '/projetos/p1/decisao/cenarios'],
    ['/projetos/p1/comparar', '/projetos/p1/decisao/comparar'],
    ['/projetos/p1/quantitativos', '/projetos/p1/relatorios'],
    ['/projetos/p1/levantamento/conferir', '/projetos/p1/formularios/conferir'],
  ])('%s vai para %s', (old, next) => {
    expect(legacyTarget(old)).toBe(next);
  });

  it('endereço novo ou desconhecido não é traduzido', () => {
    expect(legacyTarget('/projetos/p1/geometria/f1')).toBeNull();
    expect(legacyTarget('/projetos/p1/qualquer')).toBeNull();
    expect(legacyTarget('/projetos/p1/fachadas/f1/outra')).toBeNull();
  });

  it('os construtores geram os endereços das abas', () => {
    expect(P.painel('p')).toBe('/projetos/p');
    expect(P.geometria('p')).toBe('/projetos/p/geometria');
    expect(P.decisao('p', 'f')).toBe('/projetos/p/decisao/f');
    expect(P.comparar('p', '?a=s')).toBe('/projetos/p/decisao/comparar?a=s');
  });
});
