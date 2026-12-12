import { describe, expect, it } from 'vitest';
import { projectSchema } from '../model';
import { thicknessParamsOf } from '../profile';
import { writeProjectFile } from '../project-file';
import { startOffsetMm } from '../project';
import { classifyThickness, thicknessMm, type ThicknessClass } from '../thickness';
import { seededRandom, syntheticProject } from './synthetic';

/** Data e id fixos do arquivo de exemplo em samples/. */
const NOW = new Date('2026-11-22T15:00:00Z');
const sample = () => syntheticProject({ id: 'exemplo-sintetico', now: NOW });

describe('dados sintéticos', () => {
  it('o gerador pseudoaleatório é determinístico e fica em [0, 1)', () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    const xs = Array.from({ length: 1_000 }, () => a());
    expect(xs).toEqual(Array.from({ length: 1_000 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('o projeto sintético passa no esquema e é igual a cada geração', () => {
    expect(projectSchema.safeParse(sample()).success).toBe(true);
    expect(sample()).toEqual(sample());
  });

  it('tem as quatro classes de espessura e lacunas (pontos sem medida)', () => {
    const p = sample();
    const params = thicknessParamsOf(p.perfil);
    const seen = new Set<ThicknessClass>();
    let gaps = 0;
    for (const f of p.fachadas) {
      for (const pt of f.pontos) {
        if (pt.medidaMm === null) gaps++;
        else
          seen.add(classifyThickness(thicknessMm(pt.medidaMm, startOffsetMm(f, p.perfil)), params));
      }
    }
    expect([...seen].sort()).toEqual(['cut', 'layers-with-mesh', 'out-of-range', 'single-layer']);
    expect(gaps).toBeGreaterThan(0);
  });

  it('arames a no máximo 2 m, com arame nas duas bordas, sem cair dentro de janela', () => {
    for (const f of sample().fachadas) {
      const xs = f.arames.map((a) => a.xMm);
      expect(xs[0]).toBe(0);
      expect(xs.at(-1)).toBe(f.larguraMm);
      xs.slice(1).forEach((x, i) => expect(x - xs[i]!).toBeLessThanOrEqual(2_000));
      for (const v of f.vaos) {
        const minX = Math.min(...v.poligono.map((q) => q.xMm));
        const maxX = Math.max(...v.poligono.map((q) => q.xMm));
        expect(xs.some((x) => x > minX && x < maxX)).toBe(false);
      }
    }
  });

  it('o arquivo de exemplo em samples/ é exatamente a saída do gerador', async () => {
    await expect(`${writeProjectFile(sample())}\n`).toMatchFileSnapshot(
      '../../../../samples/projeto-sintetico.fassad.json',
    );
  });
});
