import { describe, expect, it } from 'vitest';
import {
  DEFAULT_THEME,
  THEMES,
  THEME_IDS,
  contrast,
  isThemeId,
  isThemeMode,
  mix,
  neutralRamp,
  paletteColor,
  themeColors,
  themeVars,
} from './theme';

describe('temas (esquemas de cores)', () => {
  it('mistura e contraste seguem as fórmulas', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBe(1);
  });

  it('reconhece só temas e modos que existem', () => {
    expect(isThemeId(DEFAULT_THEME)).toBe(true);
    expect(isThemeId('inexistente')).toBe(false);
    expect(isThemeId(null)).toBe(false);
    expect(isThemeMode('auto')).toBe(true);
    expect(isThemeMode('sepia')).toBe(false);
  });

  it('a escala de neutros escurece a cada degrau', () => {
    for (const id of THEME_IDS) {
      const ramp = Object.values(neutralRamp(id));
      for (let i = 1; i < ramp.length; i++) {
        expect(contrast(ramp[i]!, '#ffffff')).toBeGreaterThan(contrast(ramp[i - 1]!, '#ffffff'));
      }
    }
  });

  it('todas as variáveis de cor do CSS são preenchidas', () => {
    for (const id of THEME_IDS) {
      for (const dark of [false, true]) {
        const vars = themeVars(id, dark);
        expect(Object.keys(vars)).toHaveLength(12 + 5 + 11);
        for (const v of Object.values(vars)) expect(v).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    }
  });

  // Legibilidade (WCAG): texto normal pede 4,5; números grandes e ícones, 3.
  describe.each(THEME_IDS.flatMap((id) => [[id, false] as const, [id, true] as const]))(
    '%s (escuro: %s)',
    (id, dark) => {
      const c = themeColors(id, dark);
      const text = dark ? c.neutral[100] : c.neutral[900];
      const muted = dark ? c.neutral[400] : c.neutral[500];

      it('texto e texto secundário são legíveis na página e no cartão', () => {
        for (const bg of [c.canvas, c.surface, c.raised]) {
          expect(contrast(text, bg)).toBeGreaterThanOrEqual(7);
          expect(contrast(muted, bg)).toBeGreaterThanOrEqual(4.5);
        }
      });

      it('destaque é legível como link e como botão', () => {
        expect(contrast(c.accent, c.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.accent, c.canvas)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
      });

      it('cores de significado são legíveis', () => {
        for (const color of [c.positive, c.negative, c.attention]) {
          expect(contrast(color, c.surface)).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(c.onPositive, c.positive)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.onNegative, c.negative)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.onAttention, c.attention)).toBeGreaterThanOrEqual(4.5);
      });

      it('séries dos gráficos aparecem sobre o cartão', () => {
        expect(c.series).toHaveLength(5);
        expect(new Set(c.series).size).toBe(5);
        for (const color of c.series) {
          expect(contrast(color, c.surface)).toBeGreaterThanOrEqual(1.5);
        }
      });
    },
  );

  it('há temas monocromáticos e em degradê, com paleta coerente', () => {
    for (const id of THEME_IDS) {
      const def = THEMES[id];
      expect(def.palette.length).toBeGreaterThanOrEqual(1);
      if (def.kind === 'mono') expect(def.palette).toHaveLength(1);
      if (def.kind === 'gradient') expect(def.palette.length).toBeGreaterThanOrEqual(2);
    }
    expect(THEME_IDS.some((id) => THEMES[id].kind === 'mono')).toBe(true);
    expect(THEME_IDS.some((id) => THEMES[id].kind === 'gradient')).toBe(true);
  });
});

/** Matiz (0 a 360) e saturação de uma cor. */
function hueSat(hex: string): { h: number; s: number } {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return { h: 0, s: 0 };
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (((h * 60) % 360) + 360) % 360, s: d / (1 - Math.abs(max + min - 1)) };
}
/** Distância entre duas cores no RGB (0 a ~441): abaixo de ~38 parecem a mesma cor. */
function rgbDistance(a: string, b: string): number {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const d = (s: number) => ((x >> s) & 255) - ((y >> s) & 255);
  return Math.hypot(d(16), d(8), d(0));
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe('toda cor do tema sai da paleta escolhida', () => {
  // Gradação (mais clara/escura) preserva o matiz da cor de origem; mistura fica entre as duas.
  it.each(THEME_IDS)('%s: papéis e séries mantêm o matiz de uma cor da paleta', (id) => {
    const def = THEMES[id];
    for (const dark of [false, true]) {
      const col = themeColors(id, dark);
      const roles = [
        [def.accent, col.accent],
        [def.positive, col.positive],
        [def.negative, col.negative],
        [def.attention, col.attention],
        ...def.series.map((r, i) => [r, col.series[i]!] as const),
      ] as const;
      for (const [role, out] of roles) {
        if (typeof role.src !== 'number') continue; // mistura de duas cores: o matiz fica entre elas
        const srcs = [role.src];
        const o = hueSat(out);
        if (o.s < 0.08) continue; // quase cinza: sem matiz para comparar
        const ok = srcs.some((i) => {
          const p = hueSat(def.palette[i]!);
          return p.s < 0.08 || hueGap(p.h, o.h) <= 12;
        });
        expect(ok, `${id} ${dark ? 'escuro' : 'claro'} ${out}`).toBe(true);
      }
    }
  });

  it.each(THEME_IDS)('%s: neutros herdam o matiz da cor-base da paleta', (id) => {
    const b = hueSat(paletteColor(id, THEMES[id].neutral));
    if (b.s < 0.08) return;
    const n = neutralRamp(id);
    for (const step of [200, 500, 800] as const) {
      const o = hueSat(n[step]);
      if (o.s < 0.04) continue;
      expect(hueGap(b.h, o.h)).toBeLessThanOrEqual(25);
    }
  });
});

describe('cores de significado e séries se distinguem', () => {
  it.each(THEME_IDS.flatMap((id) => [[id, false] as const, [id, true] as const]))(
    '%s (escuro: %s)',
    (id, dark) => {
      const c = themeColors(id, dark);
      // Positivo e negativo: matiz distinto OU luminosidade distinta (nos temas sem cores
      // diferentes valem as gradações; o sinal +/− do <Money> completa).
      const [p, n] = [hueSat(c.positive), hueSat(c.negative)];
      const differ =
        (p.s > 0.1 && n.s > 0.1 && hueGap(p.h, n.h) >= 40) ||
        contrast(c.positive, c.negative) >= 1.3;
      expect(differ, `${c.positive} x ${c.negative}`).toBe(true);
      // As séries nunca são quase iguais entre si.
      for (let i = 0; i < c.series.length; i++) {
        for (let j = i + 1; j < c.series.length; j++) {
          const [a, b] = [c.series[i]!, c.series[j]!];
          expect(
            rgbDistance(a, b),
            `${id} série ${i} ${a} x série ${j} ${b}`,
          ).toBeGreaterThanOrEqual(38);
        }
      }
    },
  );
});
