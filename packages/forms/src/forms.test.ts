import { describe, expect, it } from 'vitest';
import { exampleProfile, syntheticProject, type Facade, type Profile } from '@fassad/core';
import { imageSize } from './header';
import { buildFormLayout, MARKER_CENTERS, PAGE_H, PAGE_W, type FormPage } from './layout';
import { formPdf, pdfText } from './pdf';
import { qrMatrix, QR_MAX_BYTES } from './qr';
import {
  apply,
  boxInk,
  crop,
  findMarkers,
  homography,
  otsu,
  rectify,
  union,
  type Gray,
  type Pt,
} from './vision';

const project = () => syntheticProject({ id: 'proj-1', now: new Date('2026-11-22T12:00:00Z') });
const facade = (over: Partial<Facade> = {}): Facade => ({ ...project().fachadas[0]!, ...over });
const profile = (band: number | null = 300): Profile => {
  const p = exampleProfile();
  return { ...p, levantamento: { ...p.levantamento, faixaEstruturaMm: band } };
};
const layout = (f: Facade, p = profile()) => {
  const r = buildFormLayout({ projectId: 'proj-1', facade: f, profile: p });
  if (!r.ok) throw new Error(r.error);
  return r.pages;
};

describe('layout do formulário', () => {
  it('folhas de distância primeiro, depois as de medidas; cada campo uma vez', () => {
    const f = facade();
    const pages = layout(f);
    const dist = pages.filter((p) => p.kind === 'dist');
    const med = pages.filter((p) => p.kind === 'med');
    expect(dist.length).toBeGreaterThan(0);
    expect(pages.map((p) => p.kind)).toEqual([...dist, ...med].map((p) => p.kind));
    const keys = pages.flatMap((p) => p.fields.map((x) => x.key));
    expect(new Set(keys).size).toBe(keys.length);
    // distância: um campo por arame depois do primeiro; medida: arame × pavimento
    expect(keys.filter((k) => k.startsWith('d:')).length).toBe(f.arames.length - 1);
    expect(keys.filter((k) => k.startsWith('m:')).length).toBe(
      f.arames.length * f.pavimentos.length,
    );
    expect(pages.every((p, i) => p.index === i + 1 && p.total === pages.length)).toBe(true);
  });

  it('sem faixa de estrutura no perfil, só a base de alvenaria', () => {
    const keys = layout(facade(), profile(null)).flatMap((p) => p.fields.map((x) => x.key));
    expect(keys.some((k) => k.endsWith(':estrutura'))).toBe(false);
  });

  it('previsto impresso = distância atual ao arame anterior; QR com ids e folha', () => {
    const f = facade();
    const first = layout(f)[0]!;
    const sorted = [...f.arames].sort((a, b) => a.xMm - b.xMm);
    expect(first.fields[0]!.expectedMm).toBe(Math.round(sorted[1]!.xMm - sorted[0]!.xMm));
    expect(first.qrPayload).toBe(`fassad:1:proj-1:${f.id}:1:${first.total}:${first.fingerprint}`);
  });

  it('todas as caixas ficam dentro da folha e fora dos marcadores e do QR', () => {
    const inside = (p: FormPage) =>
      p.fields
        .flatMap((f) => f.boxes)
        .every((b) => b.x >= 10 && b.x + b.w <= PAGE_W - 10 && b.y >= 40 && b.y + b.h <= 262);
    expect(layout(facade()).every(inside)).toBe(true);
  });

  it('pontos de medição: uma coluna por ponto aplicável ao pavimento, com o nome no cabeçalho', () => {
    const base = facade();
    const alto = base.pavimentos.map((p, i) => (i === 0 ? { ...p, alturaMm: 2000 } : p));
    const f = facade({
      pavimentos: alto,
      pontosMedicao: [
        { id: 'pa', nome: 'Alvenaria', alturaMm: 1400 },
        { id: 'pc', nome: 'Concreto', alturaMm: 2500 },
      ],
      pontos: [],
    });
    const keys = layout(f).flatMap((pg) => pg.fields.map((x) => x.key));
    const first = alto[0]!.id;
    const second = alto[1]!.id;
    const w = f.arames[0]!.id;
    expect(keys).toContain(`m:${w}:${first}:pa`);
    expect(keys).not.toContain(`m:${w}:${first}:pc`); // 2500 mm não cabe em 2000 mm
    expect(keys).toContain(`m:${w}:${second}:pa`);
    expect(keys).toContain(`m:${w}:${second}:pc`);
    const texts = layout(f).flatMap((pg) => pg.texts.map((t) => t.text));
    expect(texts).toContain('Alvenaria');
    expect(texts).toContain('Concreto');
  });

  it('recusa fachada sem arames ou pavimentos e mais de 200 folhas', () => {
    expect(
      buildFormLayout({ projectId: 'p', facade: facade({ arames: [] }), profile: profile() }).ok,
    ).toBe(false);
    const wires = Array.from({ length: 500 }, (_, i) => ({
      id: `w${i}`,
      rotulo: `A${i}`,
      xMm: i * 10,
      travado: false,
    }));
    const floors = Array.from({ length: 200 }, (_, i) => ({
      id: `p${i}`,
      nome: `P${i}`,
      cotaMm: i * 3000,
      alturaMm: 3000,
    }));
    const big = buildFormLayout({
      projectId: 'p',
      facade: facade({ arames: wires, pavimentos: floors, pontos: [] }),
      profile: profile(),
    });
    expect(big).toMatchObject({ ok: false });
  });
});

describe('PDF', () => {
  const text = (b: Uint8Array) => String.fromCharCode(...b);

  it('estrutura válida: xref aponta para cada objeto; sem metadados', () => {
    const pdf = text(formPdf(layout(facade()).slice(0, 2)));
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdf).not.toMatch(/\/(Author|Producer|Creator|CreationDate|Title|Info)/);
    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(pdf.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(pdf).toContain('/Count 2');
  });

  it('é determinístico', () => {
    const pages = layout(facade());
    expect(text(formPdf(pages))).toBe(text(formPdf(pages)));
  });

  it('texto: escapa ( ) \\, mantém acentos Latin-1 e troca o resto por ?', () => {
    expect(pdfText('a(b)c\\')).toBe('(a\\(b\\)c\\\\)');
    expect(pdfText('Fachada Ação')).toBe('(Fachada A\\347\\343o)');
    expect(pdfText('x\u202Ey\n€')).toBe('(x?y??)');
  });
});

describe('QR', () => {
  it('versões crescem com o texto, com os três localizadores e a linha de tempo', () => {
    const small = qrMatrix('abc')!;
    const long = qrMatrix('x'.repeat(100))!;
    expect(small.length).toBe(21);
    expect(long.length).toBeGreaterThan(small.length);
    for (const m of [small, long]) {
      const n = m.length;
      for (const [cx, cy] of [
        [3, 3],
        [n - 4, 3],
        [3, n - 4],
      ] as const) {
        expect(m[cy]![cx]).toBe(true);
        expect(m[cy]![cx + 2]).toBe(false);
        expect(m[cy - 3]![cx - 3]).toBe(true);
      }
      expect(m[6]![8]).toBe(true);
      expect(m[6]![9]).toBe(false);
    }
  });

  it('recusa o que não cabe e é determinístico', () => {
    expect(qrMatrix('x'.repeat(QR_MAX_BYTES))).not.toBeNull();
    expect(qrMatrix('x'.repeat(QR_MAX_BYTES + 1))).toBeNull();
    expect(qrMatrix('fassad:1:a:b:1:3')).toEqual(qrMatrix('fassad:1:a:b:1:3'));
  });
});

// ---------------------------------------------------------------- visão, com folha sintética

const PPM = 6;

/** Rasteriza a folha: marcadores cheios, caixas só com borda, e um traço grosso nos dígitos dados. */
function render(page: FormPage, ppm: number, written: Map<string, string>): Gray {
  const w = Math.round(PAGE_W * ppm);
  const h = Math.round(PAGE_H * ppm);
  const data = new Uint8Array(w * h).fill(255);
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = Math.round(y0 * ppm); y < Math.round(y1 * ppm); y++) {
      for (let x = Math.round(x0 * ppm); x < Math.round(x1 * ppm); x++) data[y * w + x] = 0;
    }
  };
  for (const m of page.markers) fill(m.x, m.y, m.x + m.w, m.y + m.h);
  for (const f of page.fields) {
    const text = written.get(f.key) ?? '';
    f.boxes.forEach((b, i) => {
      fill(b.x, b.y, b.x + b.w, b.y + 0.3);
      fill(b.x, b.y + b.h - 0.3, b.x + b.w, b.y + b.h);
      fill(b.x, b.y, b.x + 0.3, b.y + b.h);
      fill(b.x + b.w - 0.3, b.y, b.x + b.w, b.y + b.h);
      const ch = text.padStart(f.digits, ' ')[i];
      if (ch && ch !== ' ') fill(b.x + 1.8, b.y + 1.2, b.x + 3.4, b.y + b.h - 1.2);
    });
  }
  return { w, h, data };
}

/** Foto sintética: a folha vista por uma homografia (rotação leve e perspectiva) sobre fundo cinza. */
function photo(sheet: Gray, ppm: number, w: number, h: number): { img: Gray; corners: Pt[] } {
  const nominal = MARKER_CENTERS;
  const corners: Pt[] = [
    { x: 180, y: 120 },
    { x: w - 140, y: 90 },
    { x: w - 210, y: h - 100 },
    { x: 130, y: h - 150 },
  ];
  const toSheet = homography(corners, nominal)!;
  const data = new Uint8Array(w * h).fill(170);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = apply(toSheet, { x, y });
      const sx = Math.round(p.x * ppm);
      const sy = Math.round(p.y * ppm);
      if (sx >= 0 && sy >= 0 && sx < sheet.w && sy < sheet.h)
        data[y * w + x] = sheet.data[sy * sheet.w + sx]!;
    }
  }
  return { img: { w, h, data }, corners };
}

describe('foto do formulário (sintética)', () => {
  const page = layout(facade())[0]!;
  const written = new Map([
    [page.fields[0]!.key, '2950'],
    [page.fields[2]!.key, '3100'],
  ]);
  const sheet = render(page, 8, written);
  const { img, corners } = photo(sheet, 8, 1100, 1500);

  it('Otsu separa tinta de papel', () => {
    const t = otsu(img.data);
    expect(t).toBeGreaterThan(5);
    expect(t).toBeLessThanOrEqual(170);
  });

  it('acha os quatro marcadores nos cantos certos', () => {
    const r = findMarkers(img);
    expect(r.ok).toBe(true);
    if (r.ok) {
      r.corners.forEach((c, i) => {
        expect(Math.abs(c.x - corners[i]!.x)).toBeLessThan(4);
        expect(Math.abs(c.y - corners[i]!.y)).toBeLessThan(4);
      });
    }
  });

  it('corrige a perspectiva e mede a tinta: preenchidas × em branco', () => {
    const r = findMarkers(img);
    if (!r.ok) throw new Error(r.error);
    const flat = rectify(img, r.corners, PPM)!;
    const thr = otsu(flat.data);
    const state = (key: string) => {
      const f = page.fields.find((x) => x.key === key)!;
      return f.boxes.map((b) => boxInk(flat, b, PPM, thr).state);
    };
    // '2950' alinhado à direita em 5 caixas: a primeira fica em branco, as quatro seguintes têm traço
    expect(state(page.fields[0]!.key)).toEqual(['blank', 'filled', 'filled', 'filled', 'filled']);
    expect(state(page.fields[1]!.key)).toEqual(['blank', 'blank', 'blank', 'blank', 'blank']);
    expect(state(page.fields[2]!.key).filter((s) => s === 'filled')).toHaveLength(4);
  });

  it('o recorte de um campo tem o tamanho da união das caixas mais a margem', () => {
    const f = page.fields[0]!;
    const u = union(f.boxes);
    const c = crop(
      rectify(
        img,
        findMarkers(img).ok ? (findMarkers(img) as { corners: Pt[] }).corners : [],
        PPM,
      )!,
      u,
      PPM,
    );
    expect(c.w).toBeGreaterThan(u.w * PPM);
    expect(c.h).toBeGreaterThan(u.h * PPM);
  });

  it('foto sem marcadores, minúscula ou gigante é recusada com mensagem', () => {
    const blank: Gray = { w: 400, h: 400, data: new Uint8Array(160000).fill(255) };
    expect(findMarkers(blank)).toMatchObject({ ok: false });
    expect(findMarkers({ w: 10, h: 10, data: new Uint8Array(100) })).toMatchObject({ ok: false });
    expect(findMarkers({ w: 6000, h: 5000, data: new Uint8Array(0) })).toMatchObject({ ok: false });
  });

  it('homografia degenerada devolve null', () => {
    const same: Pt[] = [
      { x: 1, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 1 },
    ];
    expect(homography(same, same)).toBeNull();
  });
});

describe('integridade do layout e cabeçalho de imagem (Defender 1)', () => {
  it('a impressão digital muda quando arames ou pavimentos mudam; o QR a leva', () => {
    const f = facade();
    const a = layout(f)[0]!;
    const g = layout({
      ...f,
      arames: [...f.arames, { id: 'novo', rotulo: 'N99', xMm: f.larguraMm - 1, travado: false }],
    })[0]!;
    expect(a.fingerprint).toMatch(/^[0-9a-z]{8}$/);
    expect(a.qrPayload.endsWith(`:${a.fingerprint}`)).toBe(true);
    const sameAgain = layout(f)[0]!;
    expect(sameAgain.fingerprint).toBe(a.fingerprint);
    const all = (ps: FormPage[]) => ps.map((p) => p.fingerprint).join();
    expect(
      all(
        layout({
          ...f,
          arames: [
            ...f.arames,
            { id: 'novo', rotulo: 'N99', xMm: f.larguraMm - 1, travado: false },
          ],
        }),
      ),
    ).not.toBe(all(layout(f)));
    expect(g.index).toBe(1);
  });

  it('lê dimensões declaradas de PNG, JPEG e WebP sem decodificar', () => {
    const png = new Uint8Array(32);
    png.set([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(png.buffer).setUint32(16, 60000);
    new DataView(png.buffer).setUint32(20, 50000);
    expect(imageSize(png)).toEqual({ w: 60000, h: 50000 });
    const jpg = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x75, 0x30, 0xea, 0x60, 3, 0, 0, 0, 0, 0, 0, 0,
    ]);
    expect(imageSize(jpg)).toEqual({ w: 60000, h: 30000 });
    const webp = new Uint8Array(30);
    webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58]);
    webp.set([0x5f, 0xea, 0], 24);
    webp.set([0x1f, 0x4e, 0], 27);
    expect(imageSize(webp)).toEqual({ w: 60000, h: 20000 });
    expect(imageSize(new Uint8Array(40))).toBeNull();
    expect(imageSize(png.slice(0, 10))).toBeNull();
  });

  it('ruído de alta frequência é recusado sem acumular milhares de blobs', () => {
    const n = 1000;
    const data = new Uint8Array(n * n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) data[y * n + x] = (x + y) % 2 === 0 ? 0 : 255;
    const t0 = Date.now();
    expect(findMarkers({ w: n, h: n, data })).toMatchObject({ ok: false });
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

describe('payload do QR (um só lugar)', () => {
  it('monta e lê de volta; recusa texto fora do padrão e ids com ":"', async () => {
    const { parseQrPayload } = await import('./qr-payload');
    const id = { project: 'p-1', facade: 'f_2', index: 3, total: 12, code: 'abc123xy' };
    const { buildQrPayload } = await import('./qr-payload');
    expect(parseQrPayload(buildQrPayload(id))).toEqual(id);
    expect(parseQrPayload('fassad:1:a:b:1:1:ABCDEFGH')).toBeNull();
    expect(parseQrPayload('outro:1:a:b:1:1:abc123xy')).toBeNull();
    expect(parseQrPayload(null)).toBeNull();
  });
});

describe('paginação: o total impresso bate com as folhas geradas', () => {
  it('para várias combinações de arames, pavimentos e bases', () => {
    const base = facade();
    for (const nWires of [1, 2, 9, 17, 30]) {
      for (const nFloors of [1, 3, 8]) {
        for (const band of [null, 300]) {
          const wires = Array.from({ length: nWires }, (_, i) => ({
            ...base.arames[0]!,
            id: `w${i}`,
            rotulo: `A${i + 1}`,
            xMm: i * 1500,
          }));
          const floors = Array.from({ length: nFloors }, (_, i) => ({
            ...base.pavimentos[0]!,
            id: `p${i}`,
            nome: `P${i + 1}`,
            cotaMm: i * 3000,
          }));
          const pages = layout(
            facade({ arames: wires, pavimentos: floors, pontos: [] }),
            profile(band),
          );
          pages.forEach((p, i) => {
            expect(p.index).toBe(i + 1);
            expect(p.qrPayload).toContain(`:${i + 1}:${pages.length}:`);
          });
        }
      }
    }
  });
});

describe('conferência da folha pela foto', () => {
  it('QR de outro projeto, folha inexistente, código errado e certo', async () => {
    const { matchSheet, buildQrPayload } = await import('./qr-payload');
    const pages = [{ index: 1, fingerprint: 'abc123xy' }];
    const base = { projectId: 'p', facadeId: 'f', pages, manualSheet: 1, manualCode: '' };
    const qr = (o: object) =>
      buildQrPayload({ project: 'p', facade: 'f', index: 1, total: 1, code: 'abc123xy', ...o });
    expect(matchSheet({ ...base, qrText: qr({ project: 'outro' }) })).toMatchObject({ ok: false });
    expect(matchSheet({ ...base, qrText: qr({ index: 2 }) })).toMatchObject({ ok: false });
    expect(matchSheet({ ...base, qrText: qr({ code: 'zzzzzzzz' }) })).toMatchObject({ ok: false });
    expect(matchSheet({ ...base, qrText: qr({}) })).toMatchObject({ ok: true });
    expect(matchSheet({ ...base, qrText: null, manualCode: ' ABC123XY ' })).toMatchObject({
      ok: true,
    });
    expect(matchSheet({ ...base, qrText: null, manualCode: 'errado' })).toMatchObject({
      ok: false,
    });
    expect(matchSheet({ ...base, qrText: 'lixo' })).toMatchObject({ ok: false });
  });
});
