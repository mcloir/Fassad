import { useState } from 'react';
import { clampSlice, sliceRange } from '@fassad/core';
import { Button, Card, CardTitle, ErrorText, Field, Input } from '../ui/kit';
import { decimalToField, formatMm, parseDecimal } from '../ui/format';

/**
 * Ajuste de espessura em tempo real: soma um Δ a todas as medidas e mostra o efeito no mapa, nas
 * classes (corte, camada única, tela) e na argamassa, sem criar cenário. O intervalo vem do perfil.
 */
export function SlicerCard({
  deltaMm,
  maxTotalMm,
  onChange,
}: {
  deltaMm: number;
  maxTotalMm: number;
  onChange: (mm: number) => void;
}) {
  const [lo, hi] = sliceRange(maxTotalMm);
  const [text, setText] = useState(decimalToField(deltaMm));
  const parsed = parseDecimal(text);
  const invalid = text.trim() !== '' && parsed === null;
  const set = (mm: number) => {
    const v = clampSlice(mm, maxTotalMm);
    setText(decimalToField(v));
    onChange(v);
  };
  return (
    <Card className="space-y-2 p-3">
      <CardTitle
        help={
          <>
            <p>
              Some ou tire revestimento de toda a fachada e veja o efeito agora. O mapa e o quadro
              de valores refletem o ajuste; nada é gravado no projeto.
            </p>
            <p>
              De {formatMm(lo).replace('-', '−')} a {formatMm(hi)} (o total máximo do perfil). Valor
              acima disso é limitado.
            </p>
          </>
        }
      >
        Ajuste de espessura
      </CardTitle>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1">
          <Field label="Ajuste (mm)">
            <input
              type="range"
              className="w-full accent-accent"
              min={lo}
              max={hi}
              step={0.5}
              value={deltaMm}
              aria-label="Ajuste de espessura em milímetros"
              onChange={(e) => set(Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="w-32">
          <Field label="Valor (mm)">
            <Input
              inputMode="decimal"
              value={text}
              aria-invalid={invalid}
              onChange={(e) => {
                setText(e.target.value);
                const v = parseDecimal(e.target.value);
                if (v !== null) onChange(clampSlice(v, maxTotalMm));
              }}
              onBlur={() => setText(decimalToField(deltaMm))}
            />
          </Field>
        </div>
        <Button variant="secondary" disabled={deltaMm === 0} onClick={() => set(0)}>
          Zerar
        </Button>
      </div>
      <ErrorText>{invalid ? 'Digite um número, por exemplo 2,5.' : ''}</ErrorText>
    </Card>
  );
}
